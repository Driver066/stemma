import { Readability } from '@mozilla/readability'
import { clipToMarkdown } from './clipMarkdown'
import { freePath } from '../../../shared/links'
import { PAGE_SCRIPT, clipFileName, clipFrontMatter, mathMark, pictureName, restoreMath, tidyMarkdown } from '../../../shared/webClip'
import type { PagePicked } from '../../../shared/webClip'
import { describeError } from '../errors'
import { saveAttachments } from '../editor/attachments'
import { recordEvent } from '../exercises/facts'
import { diskChanges, notices, openPath, toasts } from '../fileOps'
import { t } from '../i18n'
import { refreshFiles, workspaceFiles } from '../links/fileIndex'
import { getSettings } from '../settings'

/**
 * Clipping the page of a browser tab into a note: its main text, found as
 * Firefox's reader view finds it (Readability), or what is selected in it,
 * as Markdown, with its pictures saved in the attachment folder and its
 * math typeset by MathJax or KaTeX written as `$…$` again.
 */

/** A browser that the menu's Clip Page may reach: a tab of the tab area, or the web panel of a side bar. */
export interface ClipTab {
  inFront(): boolean
  clip(): void
}

/** The browsers open, by when they were last used (clicked or given the keyboard). */
const tabs = new Map<ClipTab, number>()
let uses = 0

/** Lets the menu's Clip Page reach a browser, until the returned function is called. */
export function registerClipTab(tab: ClipTab): () => void {
  tabs.set(tab, 0)
  return () => tabs.delete(tab)
}

/** A browser was used: of those in front, Clip Page takes the one used last. */
export function usedClipTab(tab: ClipTab): void {
  if (tabs.has(tab)) tabs.set(tab, ++uses)
}

/**
 * Clips the page of the browser in front, the one used last if a web tab
 * and the web panel both show. False if no browser is in front.
 */
export function clipFrontTab(): boolean {
  let front: ClipTab | undefined
  let last = -1
  for (const [tab, used] of tabs) {
    if (tab.inFront() && used > last) {
      front = tab
      last = used
    }
  }
  front?.clip()
  return front !== undefined
}

/** The most pictures one page saves; the rest stay links to the web. */
const MAX_PICTURES = 60

/** The parts of a `<webview>` that clipping uses. */
export interface ClippedView {
  executeJavaScript(code: string): Promise<unknown>
}

function absolute(address: string, base: string): string | null {
  try {
    return new URL(address, base).href
  } catch {
    return null
  }
}

/**
 * In a document parsed from the page: the marked math becomes marks that
 * survive the turn into Markdown, display math in a paragraph of its own;
 * what the page script marked to drop goes.
 */
function markMath(root: ParentNode, document: Document): void {
  for (const element of root.querySelectorAll('[data-stemma-drop]')) element.remove()
  for (const element of root.querySelectorAll<HTMLElement>('[data-stemma-math]')) {
    const index = Number(element.dataset.stemmaMath)
    if (!Number.isInteger(index)) continue
    const text = document.createTextNode(mathMark(index))
    element.replaceWith(text)
  }
}

/** Puts display math in a paragraph of its own, so that it gets lines of its own. */
function separateDisplayMath(root: ParentNode, document: Document, maths: PagePicked['maths']): void {
  const walker = document.createTreeWalker(root as Node, NodeFilter.SHOW_TEXT)
  const marks: Text[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const match = /⟦stemma-math-(\d+)⟧/.exec(node.textContent ?? '')
    if (match && maths[Number(match[1])]?.display && (node.textContent ?? '').trim() === match[0]) marks.push(node as Text)
  }
  for (const mark of marks) {
    const parent = mark.parentElement
    // Alone in a block already: nothing to do.
    if (parent && /^(P|DIV|LI|BLOCKQUOTE|TD|TH|DD|FIGURE|SECTION)$/.test(parent.nodeName) && (parent.textContent ?? '').trim() === mark.textContent?.trim()) continue
    const paragraph = document.createElement('p')
    mark.replaceWith(paragraph)
    paragraph.append(mark)
  }
}

/** Makes the addresses of links and pictures absolute, from where the page is. */
function absoluteAddresses(root: ParentNode, base: string): void {
  for (const link of root.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const href = link.getAttribute('href') ?? ''
    if (href.startsWith('#') || /^javascript:/i.test(href)) {
      link.removeAttribute('href')
      continue
    }
    const full = absolute(href, base)
    if (full) link.setAttribute('href', full)
  }
  for (const image of root.querySelectorAll<HTMLImageElement>('img')) {
    // Pictures loaded late keep their address elsewhere until they are seen.
    const lazy = image.getAttribute('data-src') ?? image.getAttribute('data-original') ?? image.getAttribute('data-lazy-src')
    const source = image.getAttribute('src') ?? ''
    const chosen = lazy && (!source || source.startsWith('data:image/gif') || /placeholder|blank|spacer/i.test(source)) ? lazy : source
    const full = chosen ? (chosen.startsWith('data:') ? chosen : absolute(chosen, base)) : null
    if (full) image.setAttribute('src', full)
    else image.remove()
  }
}

/** Thrown when another folder was opened while a page was being clipped. */
class FolderChanged extends Error {}

/** Saves the pictures of the clipped part with the note at `notePath`; gives the link for each address. */
async function savePictures(root: ParentNode, notePath: string, referrer: string, stillThere: () => Promise<boolean>): Promise<Map<string, string>> {
  const sources = [
    ...new Set(
      [...root.querySelectorAll('img')]
        .map((image) => image.getAttribute('src') ?? '')
        .filter((source) => /^https?:\/\//i.test(source) || source.startsWith('data:image/'))
    )
  ].slice(0, MAX_PICTURES)
  const links = new Map<string, string>()
  if (sources.length === 0) return links
  const fetched = await window.stemma.browser.fetchResources(sources, referrer)
  for (const [index, resource] of fetched.entries()) {
    if (!resource || !/^image\//i.test(resource.type) || resource.data.length === 0) continue
    if (!(await stillThere())) throw new FolderChanged()
    // One at a time, so that each address gets the link of its own file.
    const [saved] = await saveAttachments([{ name: pictureName(resource.url, resource.type, index), data: resource.data }], notePath)
    if (saved) links.set(sources[index], saved.link)
  }
  return links
}

/** A description of at most a few sentences, cut at a word. */
function shortDescription(text: string): string {
  const trimmed = text.trim()
  if (trimmed.length <= 240) return trimmed
  const cut = trimmed.slice(0, 240)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 160)).trimEnd()}…`
}

/** The page's main text, as Readability finds it, or the whole body when it finds none. */
function article(document: Document): { content: string; title: string | null; byline: string | null; excerpt: string | null; published: string | null } {
  const copy = document.cloneNode(true) as Document
  try {
    const found = new Readability(copy, { keepClasses: true, charThreshold: 200 }).parse()
    if (found?.content) {
      return {
        content: found.content,
        title: found.title ?? null,
        byline: found.byline ?? null,
        excerpt: found.excerpt ?? null,
        published: found.publishedTime ?? null
      }
    }
  } catch (error) {
    console.error('Readability could not read the page:', error)
  }
  return { content: document.body?.innerHTML ?? '', title: null, byline: null, excerpt: null, published: null }
}

/**
 * Clips the page in `view` into a new note in the clipping folder of the
 * settings, and opens it. What is selected in the page is clipped instead
 * of the whole of it.
 */
export async function clipPage(view: ClippedView): Promise<string | null> {
  const workspace = await window.stemma.workspace.current()
  if (!workspace) {
    notices.publish(t('clip.noFolder'))
    return null
  }
  // Pictures can take a while to download: what was clipped goes into the folder it was clipped in, or nowhere.
  const stillThere = async (): Promise<boolean> => (await window.stemma.workspace.current())?.root === workspace.root
  let picked: PagePicked
  try {
    picked = (await view.executeJavaScript(PAGE_SCRIPT)) as PagePicked
  } catch (error) {
    notices.publish(t('clip.failed', { error: describeError(error) }))
    return null
  }
  if (!picked || typeof picked.html !== 'string') {
    notices.publish(t('clip.failed', { error: '?' }))
    return null
  }
  const settings = getSettings()
  const parser = new DOMParser()
  const page = parser.parseFromString(picked.html, 'text/html')
  // Readability makes addresses absolute from the document's own address: the page's, as its <base> has it.
  const from = picked.base && /^https?:/i.test(picked.base) ? picked.base : picked.url
  const base = page.createElement('base')
  base.href = from
  page.head?.prepend(base)

  const selected = picked.selected !== null
  let content: string
  let title = picked.title
  let author: string | null = null
  let published: string | null = null
  let description: string | null = null
  if (selected) {
    content = picked.selected ?? ''
  } else {
    markMath(page, page)
    const found = article(page)
    content = found.content
    title = found.title || title
    author = found.byline
    published = found.published
    description = found.excerpt ? shortDescription(restoreMath(found.excerpt.replace(/\s+/g, ' '), picked.maths)) : null
  }
  const body = parser.parseFromString(`<!doctype html><html><head><base href="${from.replace(/"/g, '&quot;')}"></head><body></body></html>`, 'text/html')
  body.body.innerHTML = content
  if (selected) markMath(body.body, body)
  separateDisplayMath(body.body, body, picked.maths)
  absoluteAddresses(body.body, from)

  await refreshFiles()
  const folder = settings.browserClipFolder.trim().replace(/^\/+|\/+$/g, '')
  const notePath = freePath(folder, clipFileName(title, picked.url), workspaceFiles())

  let pictures = new Map<string, string>()
  if (settings.browserClipImages) {
    try {
      pictures = await savePictures(body.body, notePath, picked.url, stillThere)
    } catch (error) {
      if (error instanceof FolderChanged) {
        notices.publish(t('clip.folderChanged'))
        return null
      }
      notices.publish(t('clip.picturesFailed', { error: describeError(error) }))
    }
  }

  const markdown = tidyMarkdown(restoreMath(clipToMarkdown(body.body, pictures), picked.maths))
  if (!(await stillThere())) {
    notices.publish(t('clip.folderChanged'))
    return null
  }
  const note = `${clipFrontMatter({ title: title || picked.url, url: picked.url, author, published, description, created: new Date() })}\n${markdown}\n`
  try {
    await window.stemma.fs.createBinary(notePath, new TextEncoder().encode(note))
  } catch (error) {
    notices.publish(t('links.cannotCreate', { file: notePath, reason: describeError(error) }))
    return null
  }
  diskChanges.publish([notePath])
  await refreshFiles()
  recordEvent(selected ? 'web-clip-selection' : 'web-clip')
  toasts.publish(t(selected ? 'clip.doneSelection' : 'clip.done', { file: notePath }))
  openPath(notePath)
  return notePath
}
