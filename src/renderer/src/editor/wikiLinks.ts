import { afterImage, fillMasks } from './imageMasks'
import { pictureMenu } from './pictures'
import { syntaxTree } from '@codemirror/language'
import { StateEffect } from '@codemirror/state'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { FILE_SCHEME, workspaceFileUrl } from '../../../shared/api'
import { isDrawing } from '../../../shared/drawing'
import { attachmentFileName } from '../../../shared/notebook'
import {
  findMarkdownLinks,
  findWikiLinks,
  imageSize,
  isImage,
  isStructureFile,
  resolveMarkdownAddress,
  resolveWikiTarget,
  webImageAddress
} from '../../../shared/links'
import { fileListChanges, fileVersion, workspaceFiles } from '../links/fileIndex'
import { openMarkdownLink, openWebLink, openWikiLink } from '../links/openLink'
import { StructureEmbedWidget } from './structurePreview'
import { DrawingEmbedWidget } from './drawingPreview'
import { noteCell, notePath, resolveAttachment } from './notePath'
import { selectionTouches } from './reading'
import { mouseLinkClick } from './linkClick'
import { addResizeHandle, onResizeHandle } from './imageResize'

/**
 * Links between notes in the editor. Wiki links are shown as links, dimmer
 * when the note they name does not exist. In live preview their brackets
 * are hidden while the cursor is elsewhere, and a click follows them; in
 * every mode Cmd-click (Ctrl-click on Windows and Linux) does: see
 * `linkClick` for which opens a new tab. Markdown
 * links to files of the workspace are followed the same way, and so are
 * links to web pages (`[text](https://…)`, `<https://…>` and bare
 * addresses), which open in the browser.
 *
 * In the live modes, embedded pictures (`![[a.png]]`, `![](a.png)`) are
 * shown: in place of their source in live preview while the cursor is
 * elsewhere, and after their source otherwise.
 */

export interface LinkOptions {
  /** Hide brackets and follow links on a plain click, as live preview does. */
  hideMarks: boolean
  /** Show embedded pictures. */
  images: boolean
  /** Keep links navigable without coloring plain source. */
  colored?: boolean
}

const filesChanged = StateEffect.define<null>()

class SeparatorWidget extends WidgetType {
  eq(): boolean {
    return true
  }

  toDOM(): HTMLElement {
    const span = document.createElement('span')
    span.className = 'cm-wikilink-separator'
    span.textContent = ' › '
    return span
  }
}

class ImageWidget extends WidgetType {
  constructor(
    readonly url: string,
    readonly alt: string,
    readonly size: { width: number; height: number | null } | null,
    /** Shown after its source, on a line of its own, rather than in its place. */
    readonly below: boolean,
    readonly masks: string
  ) {
    super()
  }

  eq(other: ImageWidget): boolean {
    return (
      other.url === this.url &&
      other.alt === this.alt &&
      other.below === this.below && other.masks === this.masks &&
      other.size?.width === this.size?.width &&
      other.size?.height === this.size?.height
    )
  }

  updateDOM(wrap: HTMLElement, view: EditorView, previous: ImageWidget): boolean {
    // Keep the loaded picture in place while the browser fetches a new
    // version. Replacing the img collapses its line until the load event.
    const refresh = previous.url !== this.url
    if (refresh) {
      // Only a workspace file's version may be ignored. A query string
      // on a web address can name an entirely different picture.
      if (!this.url.startsWith(`${FILE_SCHEME}:`) || previous.url.split('?')[0] !== this.url.split('?')[0]) return false
    }
    const image = wrap.querySelector('img')
    if (!image) return false
    this.show(wrap, image)
    // A link preview may have become editable since this image was created.
    if (!wrap.querySelector('.cm-image-resize')) addResizeHandle(view, wrap, image)
    fillMasks(wrap, this.masks)
    if (refresh) image.src = this.url
    return true
  }

  private show(wrap: HTMLElement, image: HTMLImageElement): void {
    wrap.classList.toggle('cm-embed-image-below', this.below)
    image.alt = this.alt
    image.style.width = this.size ? `${this.size.width}px` : ''
    image.style.height = this.size?.height != null ? `${this.size.height}px` : ''
  }

  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement('span')
    wrap.className = 'cm-embed-image'
    const image = document.createElement('img')
    image.src = this.url
    this.show(wrap, image)
    image.draggable = false
    wrap.addEventListener('contextmenu', (event) => {
      const url = new URL(image.src)
      if (url.protocol === FILE_SCHEME + ':') pictureMenu(event, decodeURIComponent(url.pathname.slice(1)), { view, wrap })
      else if (/^https?:$/.test(url.protocol)) pictureMenu(event, image.src, { view, wrap })
    })
    // The line's height changes once the picture is there.
    image.addEventListener('load', () => view.requestMeasure())
    image.addEventListener('error', () => {
      wrap.classList.add('cm-embed-broken')
      wrap.textContent = image.alt
      view.requestMeasure()
    })
    wrap.append(image)
    addResizeHandle(view, wrap, image)
    fillMasks(wrap, this.masks)
    return wrap
  }

  // A click on the picture puts the cursor there, so that its source shows.
  ignoreEvent(event: Event): boolean {
    return onResizeHandle(event)
  }
}

const hide = Decoration.replace({})
const separator = Decoration.replace({ widget: new SeparatorWidget() })

function linkMark(missing: boolean, rendered: boolean): Decoration {
  const classes = ['cm-wikilink']
  if (missing) classes.push('cm-wikilink-missing')
  if (rendered) classes.push('cm-link-rendered')
  return Decoration.mark({ class: classes.join(' ') })
}

/** The address of a workspace file for a picture, new when the file changes. */
const fileUrl = (path: string): string => workspaceFileUrl(path, fileVersion(path))

const fileLinkMark = Decoration.mark({ class: 'cm-filelink' })
const fileLinkMarkRendered = Decoration.mark({ class: 'cm-filelink cm-link-rendered' })

/** A web page's address written as a bare URL, or null if `written` is not one. */
export function webAddress(written: string): string | null {
  const address = written.trim()
  if (/^https?:\/\/\S+$/i.test(address)) return address
  // A bare `www.example.com`, which GitHub-flavored Markdown makes a link.
  if (/^www\.\S+$/i.test(address)) return `https://${address}`
  return null
}

/** Turns `&amp;`, `&#38;` and the like into the characters they stand for. */
function decodeReference(reference: string): string {
  const element = document.createElement('textarea')
  element.innerHTML = reference
  return element.value
}

/**
 * The web page that the destination of `[text](destination)` names, or
 * null if it names something else, such as a file of the workspace. Its
 * backslash escapes and character references are decoded, as Markdown does.
 */
export function webDestination(written: string): string | null {
  let address = written.trim()
  if (address.startsWith('<') && address.endsWith('>')) address = address.slice(1, -1)
  address = address.replace(
    /\\([!-/:-@[-`{-~])|&(?:#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,31});/gi,
    (match, escaped) => (escaped === undefined ? decodeReference(match) : escaped)
  )
  return /^https?:\/\/[^\n]+$/i.test(address) ? address : null
}

function webLinkMark(url: string, rendered: boolean): Decoration {
  return Decoration.mark({
    class: rendered ? 'cm-weblink cm-link-rendered' : 'cm-weblink',
    attributes: { 'data-url': url }
  })
}

/** The address of a link to a web page in `node`, which is a Link, an Autolink or a bare URL. */
function webLinkUrl(state: EditorState, node: SyntaxNode): string | null {
  const text = (target: SyntaxNode): string => state.doc.sliceString(target.from, target.to)
  if (node.name === 'URL') {
    // The address of a Markdown link or `<…>` is part of that link.
    const parent = node.parent?.name
    if (parent === 'Link' || parent === 'Autolink' || parent === 'Image') return null
    return webAddress(text(node))
  }
  const url = node.getChild('URL')
  if (!url) return null
  // `<https://…>` is taken as written; only a bare address may leave out `https://`.
  if (node.name === 'Autolink') return /^https?:\/\//i.test(text(url)) ? text(url) : null
  return webDestination(text(url))
}

function build(view: EditorView, { hideMarks, images }: LinkOptions): DecorationSet {
  const { state } = view
  const from = state.facet(notePath)()
  const files = workspaceFiles()
  const decorations: Range<Decoration>[] = []
  const touched = (start: number, end: number): boolean =>
    selectionTouches(state, start, end)
  /** A picture in place of `start`–`end`, or after it while its source shows. */
  const showImage = (
    url: string,
    alt: string,
    size: { width: number; height: number | null } | null,
    start: number,
    end: number,
    inPlace: boolean,
    /** The path of a structure file or a drawing, drawn rather than loaded as a picture. */
    structure: string | null = null
  ): void => {
    // A view plugin may not replace a line break, so a picture whose source
    // goes over two lines is shown after it.
    if (inPlace && state.doc.lineAt(start).number !== state.doc.lineAt(end).number) inPlace = false
    const tag = structure ? null : afterImage(state, end)
    const masks = tag ? state.sliceDoc(tag.from, tag.to) : ''
    if (masks) decorations.push(hide.range(end, end + masks.length))
    const widget =
      structure !== null && isDrawing(structure)
        ? new DrawingEmbedWidget(structure, fileVersion(structure), size?.width ?? null, !inPlace)
        : structure !== null
          ? new StructureEmbedWidget(structure, fileVersion(structure), size?.width ?? null, !inPlace)
          : new ImageWidget(url, alt, size, !inPlace, masks)
    decorations.push(
      inPlace ? Decoration.replace({ widget }).range(start, end) : Decoration.widget({ widget, side: 1 }).range(end)
    )
  }

  for (const visible of view.visibleRanges) {
    syntaxTree(state).iterate({
      from: visible.from,
      to: visible.to,
      enter(ref) {
        if (ref.name === 'WikiLink' || ref.name === 'Embed') {
          const [link] = findWikiLinks(state.doc.sliceString(ref.from, ref.to))
          if (!link) return false
          const at = ref.from
          const resolved = resolveWikiTarget(link.target, from, files)
          const missing = resolved === null
          const rendered = hideMarks && !touched(ref.from, ref.to)
          if (images && link.embed && resolved !== null && (isImage(resolved) || isStructureFile(resolved) || isDrawing(resolved))) {
            const alt = link.alias !== null && imageSize(link.alias) === null ? link.alias : link.target
            const structure = isStructureFile(resolved) || isDrawing(resolved) ? resolved : null
            showImage(fileUrl(resolved), alt, imageSize(link.alias), ref.from, ref.to, rendered, structure)
            if (rendered) return false
          }
          decorations.push(linkMark(missing, rendered).range(ref.from, ref.to))
          if (!rendered) return false
          const targetFrom = at + link.targetFrom
          const targetTo = at + link.targetTo
          if (link.alias !== null && link.alias !== '') {
            // Only the shown text remains.
            decorations.push(hide.range(ref.from, ref.to - 2 - link.alias.length))
            decorations.push(hide.range(ref.to - 2, ref.to))
          } else {
            decorations.push(hide.range(ref.from, targetFrom))
            if (link.heading !== null) {
              // [[note#heading]] reads "note › heading"; [[#heading]] just "heading".
              const hash = targetTo
              decorations.push((link.target === '' ? hide : separator).range(hash, hash + 1))
            }
            // A `|` with nothing after it.
            const closeFrom = ref.to - 2
            const end = link.alias === '' ? closeFrom - 1 : closeFrom
            decorations.push(hide.range(end, ref.to))
          }
          return false
        }
        if (ref.name === 'Link' || ref.name === 'Autolink' || ref.name === 'URL') {
          const url = webLinkUrl(state, ref.node)
          if (url !== null) {
            const rendered = hideMarks && !touched(ref.from, ref.to)
            decorations.push(webLinkMark(url, rendered).range(ref.from, ref.to))
            return false
          }
          if (ref.name !== 'Link') return undefined
        }
        if (ref.name === 'Link' || ref.name === 'Image') {
          const text = state.doc.sliceString(ref.from, ref.to)
          const rendered = hideMarks && !touched(ref.from, ref.to)
          const written = /^!\[([^\]\n]*)\]/.exec(text)?.[1] ?? ''
          const size = imageSize(written)
          const alt = size ? written.slice(0, written.lastIndexOf('|')) : written
          if (images && ref.name === 'Image') {
            const node = ref.node.getChild('URL')
            const address = node && state.sliceDoc(node.from, node.to).replace(/^<|>$/g, '')
            if (address && /^attachment:/i.test(address)) {
              const resolve = (state.facet(noteCell)?.main.state ?? state).facet(resolveAttachment)
              const url = resolve?.(attachmentFileName(address))
              if (url) showImage(url, alt, size, ref.from, ref.to, rendered)
              return false
            }
          }
          // A picture from the web, such as `![alt|300](https://…/a.svg)`.
          const web = ref.name === 'Image' ? webImageAddress(text) : null
          if (web !== null) {
            if (images) showImage(web, alt, size, ref.from, ref.to, rendered)
            return false
          }
          const inNotebook = /\.ipynb$/i.test(from) && ref.name === 'Link'
          const [link] = findMarkdownLinks(text, ref.name === 'Link')
          const resolved = link ? resolveMarkdownAddress(link.address, from, files) : null
          if (resolved === null) {
            // Let the notebook resolve anchors or explain that a destination is missing.
            if (inNotebook && link) decorations.push((rendered ? fileLinkMarkRendered : fileLinkMark).range(ref.from, ref.to))
            return false
          }
          if (images && ref.name === 'Image' && (isImage(resolved) || isStructureFile(resolved) || isDrawing(resolved))) {
            showImage(fileUrl(resolved), alt, size, ref.from, ref.to, rendered, isStructureFile(resolved) || isDrawing(resolved) ? resolved : null)
            if (rendered) return false
          }
          decorations.push((rendered ? fileLinkMarkRendered : fileLinkMark).range(ref.from, ref.to))
          return false
        }
        return undefined
      }
    })
  }
  return Decoration.set(decorations, true)
}

/** The wiki link or Markdown link node at `pos`, if there is one. */
export function linkNodeAt(view: EditorView, pos: number): SyntaxNode | null {
  for (const side of [1, -1] as const) {
    for (let node: SyntaxNode | null = syntaxTree(view.state).resolveInner(pos, side); node; node = node.parent) {
      if (node.name === 'WikiLink' || node.name === 'Embed' || node.name === 'Link' || node.name === 'Image') {
        return node
      }
    }
  }
  return null
}

/**
 * Follows the link written between `from` and `to`: in the tab in front, in
 * place of its file, or with `newTab` in a tab of its own. True if it was a
 * link that can be followed.
 */
export function followLinkAt(view: EditorView, from: number, to: number, newTab = false): boolean {
  const text = view.state.doc.sliceString(from, to)
  const notePathNow = view.state.facet(notePath)()
  const [wiki] = findWikiLinks(text)
  if (wiki && wiki.from === 0) {
    void openWikiLink(wiki.target, wiki.heading, notePathNow, newTab)
    return true
  }
  const [markdown] = findMarkdownLinks(text, !text.startsWith('!'))
  if (markdown) {
    void openMarkdownLink(markdown.address, notePathNow, newTab)
    return true
  }
  return false
}

function clickHandler(hideMarks: boolean): Extension {
  return EditorView.domEventHandlers({
    mousedown(event, view) {
      const element = (event.target as HTMLElement | null)?.closest<HTMLElement>(
        '.cm-wikilink, .cm-filelink, .cm-weblink'
      )
      if (!element) return false
      const rendered = hideMarks && element.closest('.cm-link-rendered') !== null
      const where = mouseLinkClick(event, hideMarks, rendered)
      if (where === null) return false
      const web = element.closest<HTMLElement>('.cm-weblink')?.dataset.url
      if (web) {
        openWebLink(web)
        event.preventDefault()
        return true
      }
      const pos = view.posAtDOM(element)
      const node = linkNodeAt(view, pos)
      if (!node || !followLinkAt(view, node.from, node.to, where === 'tab')) return false
      event.preventDefault()
      return true
    }
  })
}

// Scope these styles to the active mode. A base theme would keep styling
// the same marks in plain source after switching from Live Preview.
const theme = EditorView.theme({
  // Also inside quotes and callouts, whose own color would otherwise win.
  '.cm-wikilink, .cm-wikilink span, .cm-filelink, .cm-filelink span, .cm-weblink, .cm-weblink span': {
    color: 'var(--link-color, var(--accent))'
  },
  '.cm-wikilink-missing, .cm-wikilink-missing span': { opacity: '0.65' },
  '.cm-link-rendered': { cursor: 'pointer' },
  '.cm-link-rendered:hover': { textDecoration: 'underline' },
  '.cm-wikilink-separator': { color: 'var(--text-faint)' },
  '.cm-embed-image img': { maxWidth: '100%', verticalAlign: 'bottom', borderRadius: '4px' },
  '.cm-embed-image-below': { display: 'block', margin: '4px 0' },
  '.cm-embed-broken': { color: 'var(--text-faint)', fontStyle: 'italic' },
  '.cm-embed-structure': { position: 'relative', display: 'inline-block', verticalAlign: 'bottom' },
  '.cm-embed-structure img': { display: 'block', maxWidth: '100%' },
  '.cm-embed-drawing': { position: 'relative', display: 'inline-block', verticalAlign: 'bottom', maxWidth: '100%' },
  '.cm-embed-drawing img': { display: 'block', maxWidth: '100%' },
  // A picture with the handle that resizes it, which shows while the pointer is on the picture.
  '.cm-image-frame': { position: 'relative', display: 'inline-block', maxWidth: '100%', verticalAlign: 'bottom' },
  '.cm-image-resize': {
    position: 'absolute',
    right: '2px',
    bottom: '2px',
    width: '14px',
    height: '14px',
    borderRight: '3px solid var(--accent)',
    borderBottom: '3px solid var(--accent)',
    borderBottomRightRadius: '4px',
    cursor: 'nwse-resize',
    opacity: '0',
    transition: 'opacity 120ms',
    touchAction: 'none'
  },
  '.cm-image-frame:hover .cm-image-resize, .cm-image-resizing .cm-image-resize': { opacity: '1' },
  '.cm-image-resizing img': { outline: '1px dashed var(--accent)', outlineOffset: '1px' },
  '.cm-image-size': {
    position: 'absolute',
    right: '22px',
    bottom: '4px',
    padding: '1px 6px',
    borderRadius: '4px',
    backgroundColor: 'var(--surface)',
    border: '1px solid var(--border)',
    color: 'var(--text-muted)',
    fontSize: '11px',
    fontFamily: 'var(--font-mono)',
    pointerEvents: 'none'
  }
})

/** Wiki links, file links and embedded pictures in a note. */
export function wikiLinks(options: LinkOptions): Extension {
  const { hideMarks } = options
  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      stop: () => void
      destroyed = false

      constructor(view: EditorView) {
        this.decorations = build(view, options)
        // Whether a link leads somewhere can change when files come and go.
        this.stop = fileListChanges.subscribe(() => {
          queueMicrotask(() => {
            if (!this.destroyed) view.dispatch({ effects: filesChanged.of(null) })
          })
        })
      }

      update(update: ViewUpdate): void {
        if (
          update.docChanged ||
          update.viewportChanged ||
          update.selectionSet ||
          update.transactions.some((tr) => tr.effects.some((effect) => effect.is(filesChanged))) ||
          syntaxTree(update.startState) !== syntaxTree(update.state)
        ) {
          this.decorations = build(update.view, options)
        }
      }

      destroy(): void {
        this.destroyed = true
        this.stop()
      }
    },
    { decorations: (plugin) => plugin.decorations }
  )
  return [plugin, clickHandler(hideMarks), options.colored === false ? [] : theme]
}
