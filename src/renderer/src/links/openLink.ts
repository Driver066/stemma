import { codeRange, notebookCell, pdfPage, previewKind } from '../../../shared/filePreview'
import { lineOfSubpath, markdownPath, resolveMarkdownAddress, resolveWikiTarget } from '../../../shared/links'
import { parseNotebook } from '../../../shared/notebook'
import { baseName, parentDir } from '../../../shared/paths'
import { MARKDOWN_DRAFT_PATH } from '../../../shared/drafts'
import { documentText, editDocument } from '../editor/registry'
import type { RevealTarget } from '../editor/registry'
import { recordEvent, recordLink } from '../exercises/facts'
import { describeError } from '../errors'
import { diskChanges, notices, revealInTree } from '../fileOps'
import { navigate, navigationOrigin } from '../navigation/navigate'
import type { OpenIn, Origin } from '../navigation/navigate'
import { t } from '../i18n'
import { showPdfPage } from '../latex/sync'
import { refreshFiles, workspaceFiles } from './fileIndex'
import { vaultConfig } from './obsidianConfig'

/**
 * Following links: opening the note or file a link names, at the heading
 * or block it names. A wiki link to a note that does not exist yet creates
 * the note, as in Obsidian. As there, a link opens in the tab in front, in
 * place of its file, unless a new tab is asked for; going back returns.
 */

/** Where a link written in the note at `from` opens. */
function openInFor(from: string, newTab: boolean): OpenIn {
  // The scratchpad's draft is beside the tabs, not in one: its links open a tab of their own.
  return newTab || from === MARKDOWN_DRAFT_PATH ? 'tab' : 'here'
}

/**
 * Opens `path`, at the place `subpath` names if it is found: a heading or
 * block of a note, a page of a PDF, a function or lines of a code file, or
 * the cell of a notebook.
 */
async function openAt(path: string, subpath: string | null, openIn: OpenIn, origin: Origin | null): Promise<void> {
  // The scratchpad's Markdown draft is no file: a link to a place in it moves its cursor there.
  if (path === MARKDOWN_DRAFT_PATH) {
    const text = documentText(path)
    const line = text === null || !subpath ? null : lineOfSubpath(text, subpath)
    if (line !== null) {
      editDocument(path, (state) => {
        const at = state.doc.line(Math.min(line, state.doc.lines)).from
        return { selection: { anchor: at }, scrollIntoView: true }
      })
    }
    return
  }
  const kind = subpath ? previewKind(path) : 'other'
  if (subpath && kind === 'pdf') {
    showPdfPage(path, pdfPage(subpath), (pdf) => void navigate(pdf, undefined, openIn, origin))
    return
  }
  if (subpath && (kind === 'note' || kind === 'code' || kind === 'notebook')) {
    let text = documentText(path)
    if (text === null) text = await window.stemma.fs.read(path).then((file) => file.content, () => null)
    const target = text === null ? null : placeOf(kind, path, text.replace(/\r\n?/g, '\n'), subpath)
    if (target !== null) {
      await navigate(path, target, openIn, origin)
      return
    }
  }
  await navigate(path, undefined, openIn, origin)
}

/** Where in a note, code file or notebook `subpath` points, or null. */
function placeOf(kind: 'note' | 'code' | 'notebook', path: string, text: string, subpath: string): RevealTarget | null {
  if (kind === 'note') {
    const line = lineOfSubpath(text, subpath)
    return line === null ? null : { line }
  }
  if (kind === 'code') {
    const range = codeRange(path, text, subpath)
    return range === null ? null : { line: text.slice(0, range.from).split('\n').length }
  }
  try {
    const { cells } = parseNotebook(text)
    const cell = notebookCell(text, subpath, cells.length)
    if (cell !== null && cell !== undefined) return { line: 1, cell }
    for (const [index, item] of cells.entries()) {
      if (item.cell_type !== 'markdown') continue
      const line = lineOfSubpath(item.source, subpath)
      if (line !== null) return { line, cell: index }
    }
    return null
  } catch {
    return null
  }
}

/** Where a new note for an unresolved link goes. */
async function newNotePath(target: string, from: string): Promise<string> {
  const name = /\.[A-Za-z0-9]+$/.test(baseName(target)) ? target : `${target}.md`
  // A link with a folder in it names the note's place from the root.
  if (name.includes('/')) return name.replace(/^\/+/, '')
  const config = await vaultConfig()
  const folder =
    config.newFileLocation === 'current'
      ? parentDir(from)
      : config.newFileLocation === 'folder'
        ? config.newFileFolderPath
        : ''
  return folder === '' ? name : `${folder}/${name}`
}

/** Creates an empty note, with the folders it needs. Resolves to an error message, or null. */
async function createNote(path: string): Promise<string | null> {
  const folders = parentDir(path).split('/').filter(Boolean)
  for (let depth = 1; depth <= folders.length; depth++) {
    // Folders that are already there are fine.
    await window.stemma.fs.create(folders.slice(0, depth).join('/'), 'dir').catch(() => undefined)
  }
  try {
    await window.stemma.fs.create(path, 'file')
  } catch (error) {
    return describeError(error)
  }
  diskChanges.publish([path])
  return null
}

/** A newly created note may not have reached the index when previewed or opened. */
export async function findWikiTarget(target: string, from: string): Promise<string | null> {
  const path = resolveWikiTarget(target, from, workspaceFiles())
  if (path !== null) return path
  await refreshFiles()
  return resolveWikiTarget(target, from, workspaceFiles())
}

/** Follows `[[target#subpath]]` written in the note at `from`, in a new tab if `newTab`. */
export async function openWikiLink(target: string, subpath: string | null, from: string, newTab = false): Promise<void> {
  // Where the link was followed from, before looking up its file takes a moment.
  const origin = navigationOrigin()
  let path = await findWikiTarget(target, from)
  if (path === null) {
    // A notebook can come from elsewhere. Following a link must not create a file.
    if (/\.ipynb$/i.test(from)) {
      notices.publish(t('links.targetMissing', { target }))
      return
    }
    const wanted = target.trim().replace(/\\/g, '/')
    if (wanted === '' || wanted.startsWith('.')) return
    path = await newNotePath(wanted, from)
    const error = await createNote(path)
    if (error !== null) {
      notices.publish(t('links.cannotCreate', { file: path, reason: error }))
      return
    }
    await refreshFiles()
  }
  const where = openInFor(from, newTab)
  await openAt(path, subpath, where, origin)
  recordLink(where === 'tab' ? 'link:tab' : 'link:here', path)
}

export function openWebLink(address: string): void {
  // The app's window sends it to a tab of the browser, or to the system's browser.
  window.open(address)
  recordEvent('link:web')
}

/** Opens a workspace file or reveals a folder in the file tree. */
export async function openMarkdownLink(address: string, from: string, newTab = false): Promise<boolean> {
  const origin = navigationOrigin()
  let path = address.startsWith('#') ? from : resolveMarkdownAddress(address, from, workspaceFiles())
  if (path === null) {
    // The file index omits directories, including empty ones. Check just the parent.
    const wanted = markdownPath(address, from)
    if (wanted) {
      const entries = await window.stemma.fs.list(parentDir(wanted)).catch(() => [])
      if (entries.some((entry) => entry.kind === 'dir' && entry.path === wanted)) {
        revealInTree(wanted, 'dir')
        return true
      }
    }
    await refreshFiles()
    path = resolveMarkdownAddress(address, from, workspaceFiles())
  }
  if (path === null) {
    notices.publish(t('links.targetMissing', { target: decodeURIComponentSafe(address) }))
    return false
  }
  const hash = address.indexOf('#')
  await openAt(path, hash === -1 ? null : decodeURIComponentSafe(address.slice(hash + 1)), openInFor(from, newTab), origin)
  return true
}

function decodeURIComponentSafe(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
