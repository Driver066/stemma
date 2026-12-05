import { syntaxTree } from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import { EditorView, ViewPlugin } from '@codemirror/view'
import type { ViewUpdate } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { workspaceFileUrl } from '../../../shared/api'
import { findMarkdownLinks, findWikiLinks, isImage, isNote, resolveMarkdownAddress, resolveWikiTarget } from '../../../shared/links'
import { limitPreview, previewSection } from '../../../shared/notePreview'
import { baseName, splitExtension } from '../../../shared/paths'
import { t } from '../i18n'
import { fileVersion, workspaceFiles } from '../links/fileIndex'
import { openMarkdownLink, openWikiLink } from '../links/openLink'
import { renderNote } from '../print/renderNote'
import { getSettings } from '../settings'
import { calloutLook, defaultTitle } from './callouts'
import { notePath } from './notePath'
import { footnoteField, goToDefinition } from './obsidianMarkup'
import { documentText } from './registry'

/**
 * A preview of what a link leads to, shown in a small floating box while
 * the mouse is over the link: the note (or the section or block the link
 * names), a picture, or the text of a footnote. By default it shows while
 * Cmd (Ctrl on Windows and Linux) is held, as in Obsidian; the settings can
 * make it show on hover alone, or never. The box can be scrolled, and a
 * click on its title follows the link.
 */

const isMac = /Mac/.test(navigator.platform)

/** What the mouse can be over that has a preview. */
const ANCHORS =
  '.cm-wikilink, .cm-filelink, .cm-footnote-ref, .cm-footnote-widget-ref, .cm-footnote-widget-inline, .cm-inline-footnote'

/** How long the mouse rests on a link before its preview shows, and how long the preview lingers. */
const SHOW_DELAY = { hover: 450, key: 60 }
const HIDE_DELAY = 300

interface Preview {
  title: string
  /** The rendered body, as HTML that renderNote made, or plain text. */
  html: string
  open: (() => void) | null
}

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)

const message = (text: string): string => `<p class="link-preview-note">${escape(text)}</p>`

function render(text: string, path: string): string {
  return renderNote(text, { notePath: path, files: workspaceFiles(), calloutLook, calloutTitle: defaultTitle })
}

/** The text of a note, from its open editor if it has one. */
async function noteText(path: string): Promise<string | null> {
  return documentText(path) ?? window.stemma.fs.read(path).then((file) => file.content, () => null)
}

async function filePreview(path: string | null, target: string, subpath: string | null, open: () => void): Promise<Preview> {
  const shown = subpath ? `${target} › ${subpath.replace(/^#+/, '')}` : target
  if (path === null) return { title: shown || target, html: message(t('preview.missing')), open }
  const name = splitExtension(baseName(path)).stem
  const title = subpath ? `${name} › ${subpath.replace(/^#+/, '')}` : name
  if (isImage(path)) {
    return { title, html: `<img src="${escape(workspaceFileUrl(path, fileVersion(path)))}" alt="">`, open }
  }
  if (!isNote(path)) return { title: baseName(path), html: message(t('preview.file')), open }
  const text = await noteText(path)
  const section = text === null ? null : previewSection(text, subpath)
  if (section === null) return { title, html: message(t('preview.notFound')), open }
  if (section.trim() === '') return { title, html: message(t('preview.empty')), open }
  const { text: shownText, cut } = limitPreview(section)
  return { title, html: render(shownText, path) + (cut ? message(t('preview.cut')) : ''), open }
}

function decoded(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/** The link or footnote node at `pos`. */
function nodeAt(view: EditorView, pos: number): SyntaxNode | null {
  const names = new Set(['WikiLink', 'Embed', 'Link', 'Image', 'FootnoteRef', 'InlineFootnote'])
  for (const side of [1, -1] as const) {
    for (let node: SyntaxNode | null = syntaxTree(view.state).resolveInner(pos, side); node; node = node.parent) {
      if (names.has(node.name)) return node
    }
  }
  return null
}

/** What the link at `element` leads to, or null if it leads nowhere that can be shown. */
async function previewOf(view: EditorView, element: HTMLElement): Promise<Preview | null> {
  const node = nodeAt(view, view.posAtDOM(element))
  if (!node) return null
  const { state } = view
  const from = state.facet(notePath)()
  const text = state.sliceDoc(node.from, node.to)
  switch (node.name) {
    case 'WikiLink':
    case 'Embed': {
      const [link] = findWikiLinks(text)
      if (!link) return null
      const path = resolveWikiTarget(link.target, from, workspaceFiles())
      // `[[#heading]]` previews a heading of this note.
      const target = link.target === '' ? from : link.target
      return filePreview(path, target, link.heading, () => void openWikiLink(link.target, link.heading, from))
    }
    case 'Link':
    case 'Image': {
      const [link] = findMarkdownLinks(text)
      if (!link) return null
      const path = resolveMarkdownAddress(link.address, from, workspaceFiles())
      if (path === null) return null
      const hash = link.address.indexOf('#')
      const subpath = hash === -1 ? null : decoded(link.address.slice(hash + 1))
      return filePreview(path, path, subpath, () => void openMarkdownLink(link.address, from))
    }
    case 'FootnoteRef': {
      const notes = state.field(footnoteField, false)
      const label = text.slice(2, -1)
      const definition = notes?.definitions.get(label)
      const number = notes?.numbers.get(label)
      const title = t('preview.footnote', { number: number === undefined ? label : String(number) })
      if (!definition) return { title, html: message(t('preview.noDefinition', { label })), open: null }
      return { title, html: render(definition.text, from), open: () => void goToDefinition(view, label) }
    }
    case 'InlineFootnote': {
      const number = state.field(footnoteField, false)?.inlineNumbers.get(node.from)
      return { title: t('preview.footnote', { number: String(number ?? '*') }), html: render(text.slice(2, -1), from), open: null }
    }
  }
  return null
}

// ------------------------------------------------------------------- Box

/** The one preview box of the window. */
class PreviewBox {
  private element: HTMLElement | null = null
  private hideTimer: ReturnType<typeof setTimeout> | undefined
  /** The element of the link the box belongs to. The editor may draw it anew. */
  anchor: HTMLElement | null = null
  /** The editor and the place in it of the link the box belongs to. */
  view: EditorView | null = null
  from = -1

  get shown(): boolean {
    return this.element !== null
  }

  /** True if the box shows the link at `from` in `view`. */
  isFor(view: EditorView, from: number): boolean {
    return this.shown && this.view === view && this.from === from
  }

  show(anchor: HTMLElement, view: EditorView, from: number, preview: Preview): void {
    this.cancelHide()
    this.element?.remove()
    this.anchor = anchor
    this.view = view
    this.from = from
    const box = document.createElement('div')
    box.className = 'link-preview'
    box.setAttribute('role', 'tooltip')
    const title = document.createElement(preview.open ? 'button' : 'div')
    title.className = 'link-preview-title'
    title.textContent = preview.title
    if (preview.open) {
      const open = preview.open
      title.addEventListener('click', () => {
        this.hide()
        open()
      })
    }
    const body = document.createElement('div')
    body.className = 'link-preview-body'
    body.innerHTML = preview.html
    box.append(title, body)
    box.addEventListener('mouseenter', () => this.cancelHide())
    box.addEventListener('mouseleave', () => this.hideSoon())
    document.body.append(box)
    this.element = box
    this.place()
    // Pictures change the box's size once they load.
    for (const image of body.querySelectorAll('img')) image.addEventListener('load', () => this.place())
  }

  /** Below the link, or above it if there is more room there. */
  private place(): void {
    const box = this.element
    const anchor = this.anchor
    if (!box || !anchor?.isConnected) return
    const rect = anchor.getBoundingClientRect()
    const margin = 8
    const width = box.offsetWidth
    const height = box.offsetHeight
    const below = window.innerHeight - rect.bottom
    const top = below >= height + margin || below >= rect.top ? rect.bottom + 4 : rect.top - height - 4
    const left = Math.min(Math.max(margin, rect.left), window.innerWidth - width - margin)
    box.style.top = `${Math.max(margin, top)}px`
    box.style.left = `${Math.max(margin, left)}px`
  }

  contains(target: EventTarget | null): boolean {
    return target instanceof Node && this.element !== null && this.element.contains(target)
  }

  hideSoon(): void {
    this.cancelHide()
    this.hideTimer = setTimeout(() => this.hide(), HIDE_DELAY)
  }

  cancelHide(): void {
    clearTimeout(this.hideTimer)
  }

  hide(): void {
    this.cancelHide()
    this.element?.remove()
    this.element = null
    this.anchor = null
    this.view = null
    this.from = -1
  }
}

const box = new PreviewBox()

// ----------------------------------------------------------------- Plugin

const modifierHeld = (event: { metaKey: boolean; ctrlKey: boolean }): boolean => (isMac ? event.metaKey : event.ctrlKey)

export const linkPreview: Extension = ViewPlugin.fromClass(
  class {
    /**
     * Where the mouse is, and the start of the link under it, or -1. The
     * link is known by its place in the text rather than by its element,
     * which the editor may draw anew at any time, as when the list of
     * files arrives.
     */
    mouse: { x: number; y: number } | null = null
    hovered = -1
    showTimer: ReturnType<typeof setTimeout> | undefined
    /** Counts requests, so that a preview that is ready late is dropped. */
    request = 0

    constructor(readonly view: EditorView) {
      view.dom.addEventListener('mousemove', this.onMove)
      view.dom.addEventListener('mouseleave', this.onLeave)
      view.scrollDOM.addEventListener('scroll', this.onScroll)
      window.addEventListener('keydown', this.onKey, true)
    }

    /** The element of the link under the mouse now. */
    anchorAtMouse(): HTMLElement | null {
      if (!this.mouse) return null
      const element = document.elementFromPoint(this.mouse.x, this.mouse.y)?.closest<HTMLElement>(ANCHORS) ?? null
      return element && this.view.dom.contains(element) ? element : null
    }

    /** Where the link drawn as `anchor` starts, or -1. */
    linkFrom(anchor: HTMLElement | null): number {
      if (!anchor?.isConnected) return -1
      return nodeAt(this.view, this.view.posAtDOM(anchor))?.from ?? -1
    }

    onMove = (event: MouseEvent): void => {
      this.mouse = { x: event.clientX, y: event.clientY }
      const anchor = (event.target as HTMLElement | null)?.closest<HTMLElement>(ANCHORS) ?? null
      const from = this.linkFrom(anchor)
      if (from !== this.hovered) {
        this.hovered = from
        clearTimeout(this.showTimer)
        this.showTimer = undefined
        if (box.shown && !box.isFor(this.view, from)) box.hideSoon()
      }
      if (from === -1 || !anchor) return
      if (box.isFor(this.view, from)) {
        box.anchor = anchor
        box.cancelHide()
        return
      }
      const mode = getSettings().linkPreview
      if (mode === 'off' || (mode === 'modifier' && !modifierHeld(event))) return
      if (this.showTimer === undefined) {
        this.showTimer = setTimeout(() => this.show(), mode === 'modifier' ? SHOW_DELAY.key : SHOW_DELAY.hover)
      }
    }

    onLeave = (event: MouseEvent): void => {
      this.mouse = null
      this.hovered = -1
      clearTimeout(this.showTimer)
      this.showTimer = undefined
      if (!box.contains(event.relatedTarget)) box.hideSoon()
    }

    onScroll = (): void => {
      if (box.shown) box.hide()
    }

    onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && box.shown) {
        box.hide()
        return
      }
      // Pressing the key while the mouse rests on a link shows its preview.
      const key = isMac ? 'Meta' : 'Control'
      if (event.key !== key || this.hovered === -1 || getSettings().linkPreview !== 'modifier') return
      if (!box.isFor(this.view, this.hovered)) this.show()
    }

    /** Shows the preview of the link under the mouse. */
    show(): void {
      clearTimeout(this.showTimer)
      this.showTimer = undefined
      const anchor = this.anchorAtMouse()
      const from = this.linkFrom(anchor)
      if (!anchor || from === -1) return
      const request = ++this.request
      void previewOf(this.view, anchor).then(
        (preview) => {
          if (request !== this.request || !preview) return
          // Still over the same link, perhaps drawn anew meanwhile.
          const now = this.anchorAtMouse()
          if (!now || this.linkFrom(now) !== from) return
          box.show(now, this.view, from, preview)
        },
        () => undefined
      )
    }

    update(update: ViewUpdate): void {
      if (update.docChanged && box.view === this.view) box.hide()
    }

    destroy(): void {
      clearTimeout(this.showTimer)
      this.view.dom.removeEventListener('mousemove', this.onMove)
      this.view.dom.removeEventListener('mouseleave', this.onLeave)
      this.view.scrollDOM.removeEventListener('scroll', this.onScroll)
      window.removeEventListener('keydown', this.onKey, true)
      if (box.view === this.view) box.hide()
    }
  }
)
