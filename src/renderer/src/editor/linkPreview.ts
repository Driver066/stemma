import { recordEvent, recordLink } from '../exercises/facts'
import { trackEdits } from '../navigation/editTrail'
import { syntaxTree } from '@codemirror/language'
import { Compartment, EditorState, Prec } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { EditorView, keymap, ViewPlugin } from '@codemirror/view'
import type { ViewUpdate } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { workspaceFileUrl } from '../../../shared/api'
import { codeRange, notebookCell, pdfTarget, previewKind } from '../../../shared/filePreview'
import { findMarkdownLinks, findWikiLinks, resolveMarkdownAddress } from '../../../shared/links'
import { previewRange, sectionRange } from '../../../shared/notePreview'
import { notebookSection, outlineOf } from '../../../shared/outline'
import type { OutlineItem } from '../../../shared/outline'
import type { PreviewRange } from '../../../shared/notePreview'
import { baseName, splitExtension } from '../../../shared/paths'
import { fileOpens } from '../fileOps'
import { t } from '../i18n'
import { buildAfterSave } from '../latex/builds'
import { fileVersion, workspaceFiles } from '../links/fileIndex'
import { notebookDraw, pdfDraw, previewMessage } from '../links/filePreviews'
import type { Draw } from '../links/filePreviews'
import { findWikiTarget, openMarkdownLink, openWikiLink } from '../links/openLink'
import { fillStructures } from '../chemistry/structurePictures'
import { renderNote } from '../print/renderNote'
import { markRenderedBold } from './boldHan'
import { getSettings } from '../settings'
import { describeError } from '../errors'
import { calloutLook, defaultTitle } from './callouts'
import { applyChange, Followers, mirrored, replaceText } from './docSync'
import { fileKind } from './languages'
import type { FileKind } from './languages'
import { resolveConflict } from './conflict'
import { detectLineBreak } from './lineBreaks'
import { noteCell, notePath } from './notePath'
import { cellStart, firstFootnoteReference, footnoteField, goToDefinition, goToReference } from './obsidianMarkup'
import { labeledFormulas } from './equationNumbers'
import { formulaHtml } from './formulaHtml'
import { showOnly } from './previewEditor'
import { isReading, readingField, setReading } from './reading'
import { documentAt, documentText, isRegistered, registerDocument, subscribeStatus } from './registry'
import type { OpenDocument } from './registry'
import { DocumentSaver } from './saver'
import { navigate } from '../navigation/navigate'
import { appendHeading } from '../headingText'

/**
 * A preview of what a link leads to, shown in a small floating box while
 * the mouse is over the link: the note (or the section or block the link
 * names), a picture, a structure, a PDF, the cells of a notebook,
 * a code file (or the function or lines the link names), or the text of a
 * footnote or the line that cites it. By default it shows while
 * Cmd (Ctrl on Windows and Linux) is held, as in Obsidian; the settings can
 * make it show on hover alone, or never. A click on its title follows the
 * link.
 *
 * A note or footnote shows in an editor, as it looks in live preview, and a
 * code file as it looks in its tab. A click in it starts editing at that place, as in Obsidian: the box then
 * stays until a click elsewhere or Escape, and what is typed is saved to
 * the note, or made in the note's tab if it is open. Links in a preview
 * have previews of their own, which open as another box on top, and so on.
 */

const isMac = /Mac/.test(navigator.platform)

// A rendered table is one replacement widget. Its links have distinct DOM
// elements but the same document position. An active cell has its own editor.
const TABLE_LINK = '.cm-table-preview [data-wiki-target], .cm-table-preview a[href]'
type LinkOrigin = number | HTMLElement

/** What the mouse can be over that has a preview. */
const ANCHORS =
  `${TABLE_LINK}, .cm-wikilink, .cm-filelink, .cm-footnote-widget, .cm-footnote-ref, .cm-footnote-def, .cm-inline-footnote, .cm-equation-ref`

/** What a click follows instead of starting to edit. */
const FOLLOWED = `${ANCHORS}, .cm-link, a`

/** How long the mouse rests on a link before its preview shows, and how long the preview lingers. */
const SHOW_DELAY = { hover: 450, key: 60 }
const HIDE_DELAY = 300

/** Edits in a preview are saved this long after the last keystroke, as in a tab. */
const AUTOSAVE_DELAY_MS = 1200

/** A part of a note, or of a code file, to show in an editor. */
interface NotePart {
  path: string
  kind: FileKind
  /**
   * The note as it is on disk, or null if it cannot be read. Read even when
   * an editor has the note open: that editor may be gone by the time the box
   * shows, as when it is the box this one takes the place of.
   */
  disk: { text: string; mtimeMs: number } | null
  /** The part to show of the note's text, or null if the note has no such part. */
  range: (text: string) => PreviewRange | null
  extensions: Extension
}

interface Preview {
  kind?: 'note' | 'footnote' | 'footnote-reference' | 'drawing'
  title: string
  /** True if the part of the title after ` › ` is a heading as written, whose math and styles are shown so. */
  heading?: boolean
  /** The body: a note in an editor, HTML such as renderNote makes, a message, or a drawing. */
  note?: NotePart
  html?: string
  draw?: Draw
  /** A wider box, for a page or code. */
  wide?: boolean
  open: (() => void) | null
}

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)

const message = previewMessage

function render(text: string, path: string): string {
  return renderNote(text, { notePath: path, files: workspaceFiles(), calloutLook, calloutTitle: defaultTitle, translate: t })
}

// ---------------------------------------------------------------- Editor

let editorFactory: ((kind: FileKind, path: string) => Promise<Extension>) | null = null

/**
 * Sets how the editor in a preview is made: the extensions of the editor
 * of a note, or of the code file at `path` of `kind`. The editor tab sets it, so that
 * this file need not know it.
 */
export function setPreviewEditor(factory: (kind: FileKind, path: string) => Promise<Extension>): void {
  editorFactory = factory
}

/** The open document of the note at `path` that a preview can follow. */
function followable(path: string): OpenDocument | null {
  const document = documentAt(path)
  return document?.follow && document.mirror ? document : null
}

/** A part of the note or code file at `path`, from its open editor or from disk. */
async function notePart(path: string, range: NotePart['range']): Promise<NotePart | null> {
  if (!editorFactory) return null
  const kind = fileKind(path)
  const [extensions, disk] = await Promise.all([
    editorFactory(kind, path),
    window.stemma.fs.read(path).then(
      (file) => ({ text: file.content, mtimeMs: file.mtimeMs }),
      () => null
    )
  ])
  return { path, kind, disk, range, extensions }
}

// --------------------------------------------------------------- Previews

async function filePreview(path: string | null, target: string, subpath: string | null, open: () => void): Promise<Preview> {
  const part = subpath?.replace(/^#+/, '') || null
  const shown = part ? `${target} › ${part}` : target
  if (path === null) return { title: shown || target, html: message(t('preview.missing')), open }
  const name = splitExtension(baseName(path)).stem
  const title = part ? `${name} › ${part}` : name
  // Files other than notes are named with their extension: geometry.py, not geometry.
  const fileTitle = part ? `${baseName(path)} › ${part}` : baseName(path)
  switch (previewKind(path)) {
    case 'note': {
      const note = await notePart(path, (text) => previewRange(text, subpath))
      const heading = part !== null && !part.startsWith('^')
      return note ? { kind: 'note', title, heading, note, open } : { title, heading, html: message(t('preview.notFound')), open }
    }
    case 'image':
      return { title, html: `<img src="${escape(workspaceFileUrl(path, fileVersion(path)))}" alt="">`, open }
    case 'structure':
      return { title: baseName(path), html: `<img class="structure-picture" data-structure-file="${escape(path)}" alt="">`, open }
    case 'drawing':
      return { kind: 'drawing', title: baseName(path), html: `<img class="drawing-picture" data-drawing-file="${escape(path)}" alt="">`, wide: true, open }
    case 'pdf': {
      const pdf = pdfTarget(subpath)
      const label = pdf.end === undefined
        ? t('preview.page', { page: String(pdf.page) })
        : t('preview.pages', { first: String(pdf.page), last: String(pdf.end) })
      const pageTitle = subpath ? `${baseName(path)} › ${label}` : baseName(path)
      return { title: pageTitle, draw: pdfDraw(path, pdf), wide: true, open }
    }
    case 'notebook': {
      const text = await readText(path)
      if (text === null) return { title: fileTitle, html: message(t('preview.missing')), open }
      try {
        const cells = (JSON.parse(text) as { cells?: unknown[] }).cells?.length ?? 0
        const cell = notebookCell(text, subpath, cells)
        if (cell === null) return { title: fileTitle, html: message(t('preview.notInFile', { part: part ?? '' })), open }
        return { title: fileTitle, draw: notebookDraw(path, text, cell), wide: true, open }
      } catch (error) {
        return { title: fileTitle, html: message(t('preview.cannotShow', { error: describeError(error) })), open }
      }
    }
    case 'code': {
      const note = await notePart(path, (text) => codeRange(path, text, subpath))
      // The message shows if the file has no such part.
      const html = message(t('preview.notInFile', { part: part ?? '' }))
      return note ? { title: fileTitle, note, html, wide: true, open } : { title: fileTitle, html, open }
    }
    case 'other':
      return { title: baseName(path), html: message(t('preview.file')), open }
  }
}

/** The text of a file, from its open editor or from disk; null if it cannot be read. */
async function readText(path: string): Promise<string | null> {
  return documentText(path) ?? window.stemma.fs.read(path).then((file) => file.content, () => null)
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
  const names = new Set(['WikiLink', 'Embed', 'Link', 'Image', 'FootnoteRef', 'FootnoteDefLabel', 'InlineFootnote'])
  for (const side of [1, -1] as const) {
    for (let node: SyntaxNode | null = syntaxTree(view.state).resolveInner(pos, side); node; node = node.parent) {
      if (names.has(node.name)) return node
    }
  }
  return null
}

/**
 * A footnote or the line that cites it, shown in the open note's editor
 * when possible, otherwise as HTML.
 */
async function footnotePreview(
  view: EditorView,
  title: string,
  range: PreviewRange,
  text: string,
  open: (() => void) | null,
  kind: 'footnote' | 'footnote-reference' = 'footnote'
): Promise<Preview> {
  const from = view.state.facet(notePath)()
  const note = followable(from) ? await notePart(from, () => range) : null
  return { kind, title, open, ...(note ? { note } : { html: render(text, from) }) }
}

/**
 * The formula that a reference drawn as `element`, `\eqref{label}` or
 * `\ref{label}`, refers to, typeset with its number, under the headings it
 * is in. Its title goes to it, as a click on the reference does.
 */
function equationPreview(view: EditorView, element: HTMLElement): Preview {
  const label = element.dataset.label ?? ''
  const formula = labeledFormulas(view.state).find((each) => each.label === label)
  if (!formula) return { title: t('preview.equation', { number: element.textContent ?? '??' }), html: message(t('preview.noLabel', { label })), open: null }
  const path = view.state.facet(notePath)()
  const cell = view.state.facet(noteCell)
  const line = (cell?.main.state ?? view.state).doc.lineAt(formula.from).number
  const go = (): void => {
    if (formula.reveal) return formula.reveal()
    // In a box, its editor goes with the boxes: the note's tab goes there.
    if (levelOf(view.dom) !== -1) {
      void navigate(path, { line }, 'here')
      return
    }
    const target = cell?.main ?? view
    target.dispatch({ selection: { anchor: formula.from }, effects: EditorView.scrollIntoView(formula.from, { y: 'center' }) })
    target.focus()
  }
  const number = t('preview.equation', { number: formula.eqref })
  recordEvent('equation-preview')
  return {
    title: formula.headings.length > 0 ? `${number} › ${formula.headings[formula.headings.length - 1]}` : number,
    heading: true,
    html: `<div class="link-preview-formula">${formulaHtml(formula.tex, true)}</div>`,
    open: go
  }
}

async function wikiPreview(from: string, target: string, heading: string | null): Promise<Preview> {
  const path = await findWikiTarget(target, from)
  // `[[#heading]]` previews a heading of this note.
  return filePreview(path, target || from, heading, () => void openWikiLink(target, heading, from))
}

function markdownPreview(from: string, address: string): Promise<Preview> | null {
  const path = resolveMarkdownAddress(address, from, workspaceFiles())
  if (path === null) return null
  const hash = address.indexOf('#')
  const subpath = hash === -1 ? null : decoded(address.slice(hash + 1))
  return filePreview(path, path, subpath, () => void openMarkdownLink(address, from))
}

/** What the link at `element` leads to, or null if it leads nowhere that can be shown. */
async function previewOf(view: EditorView, element: HTMLElement): Promise<Preview | null> {
  if (element.matches('.cm-equation-ref')) return equationPreview(view, element)
  const { state } = view
  const from = state.facet(notePath)()
  if (element.matches(TABLE_LINK)) {
    const { wikiTarget, wikiHeading } = element.dataset
    if (wikiTarget !== undefined) return wikiPreview(from, wikiTarget, wikiHeading ?? null)
    const address = element.getAttribute('href')
    return address && !/^[a-z][a-z0-9+.-]*:/i.test(address) ? markdownPreview(from, address) : null
  }
  const node = nodeAt(view, view.posAtDOM(element))
  if (!node) return null
  const text = state.sliceDoc(node.from, node.to)
  switch (node.name) {
    case 'WikiLink':
    case 'Embed': {
      const [link] = findWikiLinks(text)
      return link ? wikiPreview(from, link.target, link.heading) : null
    }
    case 'Link':
    case 'Image': {
      const [link] = findMarkdownLinks(text, node.name === 'Link')
      return link ? markdownPreview(from, link.address) : null
    }
    case 'FootnoteRef':
    case 'FootnoteDefLabel': {
      const notes = state.field(footnoteField, false)
      const back = node.name === 'FootnoteDefLabel'
      const label = text.slice(2, back ? -2 : -1)
      const number = String(notes?.numbers.get(label) ?? label)
      // Positions in the footnote index belong to the whole note, even in a table cell.
      const doc = (state.facet(noteCell)?.main.state ?? state).doc
      // A preview's editor disappears when the boxes close. Follow its title in a tab.
      const inPreview = levelOf(view.dom) !== -1
      const go = (line: number): void => {
        if (inPreview) void navigate(from, { line }, 'here')
        else if (back) goToReference(view, label)
        else goToDefinition(view, label)
      }
      if (back) {
        // Match the first occurrence that clicking the definition number goes to.
        const reference = firstFootnoteReference(state, label)
        if (!reference) return null
        const line = doc.lineAt(reference.from)
        const title = t('preview.footnoteReference', { number })
        return footnotePreview(view, title, line, line.text, () => go(line.number), 'footnote-reference')
      }
      const definition = notes?.definitions.get(label)
      const title = t('preview.footnote', { number })
      if (!definition) return { title, html: message(t('preview.noDefinition', { label })), open: null }
      const line = doc.lineAt(definition.textFrom).number
      return footnotePreview(view, title, { from: definition.textFrom, to: definition.to }, definition.text, () => go(line))
    }
    case 'InlineFootnote': {
      const start = cellStart(state)
      const number = state.field(footnoteField, false)?.inlineNumbers.get(start + node.from)
      const title = t('preview.footnote', { number: String(number ?? '*') })
      return footnotePreview(view, title, { from: start + node.from + 2, to: start + node.to - 1 }, text.slice(2, -1), null)
    }
  }
  return null
}

// ------------------------------------------------------------------- Box

/** One preview box. Boxes stack: a link in a box opens the next one. */
class PreviewBox {
  readonly element: HTMLElement
  /** The editor inside the box, if it shows a note. */
  editor: EditorView | null = null
  /** True once the box's editor was clicked: the box then stays until it is closed. */
  editing = false
  /** The saver of the note, if the box saves it itself because no tab has it open. */
  private saver: DocumentSaver | null = null
  /** Stops following the note, or stops saving it, or takes away what was drawn. */
  private finish: () => void = () => undefined

  constructor(
    /** The element of the link the box belongs to. The editor may draw it anew. */
    public anchor: HTMLElement,
    /** The editor the link is in, and where in it the link starts; none for a sidebar entry or tab. */
    readonly view: EditorView | null,
    public from: LinkOrigin,
    preview: Preview,
    /** True to show the box beside the anchor rather than below or above it. */
    private readonly beside = false
  ) {
    const box = document.createElement('div')
    box.className = preview.wide ? 'link-preview link-preview-wide' : 'link-preview'
    box.setAttribute('role', 'tooltip')
    const title = document.createElement(preview.open ? 'button' : 'div')
    title.className = 'link-preview-title'
    fillTitle(title, preview.title, preview.heading === true)
    if (preview.open) {
      const open = preview.open
      title.addEventListener('click', () => {
        // What was typed in the preview is saved before the note opens in a tab.
        void closeFrom(0).then((closed) => {
          if (closed) open()
        })
      })
    }
    const body = document.createElement('div')
    body.className = 'link-preview-body'
    box.append(title, body)
    box.addEventListener('mouseenter', () => keep(levelOfBox(this)))
    box.addEventListener('mouseleave', (event) => {
      const level = levelOfBox(this)
      const into = levelOf(event.relatedTarget)
      if (into > level) return
      hideSoon(into + 1)
    })
    this.element = box
    if (preview.note && this.showNote(body, preview.note)) return
    if (preview.draw) {
      const draw = preview.draw
      body.classList.add('link-preview-drawn')
      // Once the box is on the page, so that the body has its width.
      queueMicrotask(() => {
        if (!box.isConnected) return
        this.finish = draw(body, () => this.place())
      })
      return
    }
    body.innerHTML = preview.html ?? message(t('preview.notFound'))
    markRenderedBold(body)
    void fillStructures(body, fileVersion).then(() => this.place())
    // Pictures change the box's size once they load.
    for (const image of body.querySelectorAll('img')) image.addEventListener('load', () => this.place())
  }

  /** Shows a part of a note in an editor. False if the note can no longer be read. */
  private showNote(body: HTMLElement, note: NotePart): boolean {
    // Who has the note open now, not when the preview was asked for.
    const source = followable(note.path)
    const raw = source ? source.text() : note.disk?.text
    if (raw === undefined) return false
    const text = raw.replace(/\r\n?/g, '\n')
    const range = note.range(text)
    if (range === null) return false
    body.classList.add('link-preview-editor')

    const editable = new Compartment()
    let own: { document: OpenDocument; saver: DocumentSaver; followers: Followers } | null = null
    const path = (): string => own?.document.path ?? note.path
    const editor = new EditorView({
      parent: body,
      state: EditorState.create({
        doc: text,
        selection: { anchor: range.from },
        extensions: [
          note.extensions,
          notePath.of(path),
          // Over the note's own decorations, such as its front matter's table.
          Prec.highest(showOnly(range)),
          readingField.init(() => true),
          editable.of(EditorView.editable.of(false)),
          Prec.highest(previewTheme),
          // Before anything else that handles the press, such as a link or a formula.
          Prec.highest(
            EditorView.domEventHandlers({
              mousedown: (event, view) => {
                if (!isReading(view.state) || event.button !== 0) return false
                if ((event.target as HTMLElement | null)?.closest(FOLLOWED)) return false
                this.startEditing(editable)
                // The click itself puts the cursor where it was made.
                return false
              }
            })
          ),
          keymap.of([
            {
              key: 'Escape',
              run: () => {
                void closeFrom(levelOfBox(this))
                return true
              }
            }
          ]),
          EditorView.updateListener.of((update) => {
            if (update.geometryChanged && !this.editing) this.place()
            if (!update.docChanged) return
            trackEdits(update, path(), fileKind(path()))
            if (own) {
              own.saver.markChanged()
              own.followers.notify(update)
            } else if (source && !update.transactions.some((transaction) => transaction.annotation(mirrored))) {
              source.mirror?.(update.changes, update.startState.doc, update.state.doc)
            }
          })
        ]
      })
    })
    this.editor = editor

    if (source) {
      // The note is open in a tab or another preview: changes there show here.
      const stop = source.follow?.((changes, before, after) => applyChange(editor, changes, before, after))
      // Once that editor is gone, as when its tab closes or another folder opens, edits here
      // would reach nothing, so the box goes too.
      const unwatch = subscribeStatus(() => {
        const level = levelOfBox(this)
        if (!isRegistered(source) && level !== -1) void closeFrom(level)
      })
      this.finish = () => {
        stop?.()
        unwatch()
      }
      return true
    }

    // Nobody has the note open: the preview saves it, as a tab would.
    const disk = note.disk as NonNullable<NotePart['disk']>
    const lineBreak = detectLineBreak(disk.text)
    const followers = new Followers()
    let lastState = 'saved'
    const saver = new DocumentSaver({
      getContent: () => editor.state.doc.sliceString(0, undefined, lineBreak),
      write: (content, expectedMtimeMs) => window.stemma.fs.write(opened.path, content, expectedMtimeMs),
      mtimeMs: disk.mtimeMs,
      delayMs: AUTOSAVE_DELAY_MS,
      onStateChange: (state, problem) => {
        // A save that went through builds a LaTeX document again, as from its tab.
        if (state === 'saved' && lastState === 'saving') buildAfterSave(opened.path)
        lastState = state
        this.showSaveState(state, problem)
      }
    })
    const syncWithDisk = async (): Promise<void> => {
      if (saver.currentState !== 'saved') return
      const basis = saver.diskMtimeMs
      const text = editor.state.doc
      const latest = await window.stemma.fs.read(opened.path).catch(() => null)
      if (!latest || latest.mtimeMs === basis || saver.currentState !== 'saved' || editor.state.doc !== text) return
      // The whole note, the hidden part too.
      replaceText(editor, latest.content, true)
      saver.reloaded(latest.mtimeMs)
    }
    const opened: OpenDocument = {
      path: note.path,
      saver,
      syncWithDisk: () => void syncWithDisk(),
      reveal: () => editor.focus(),
      runRequest: () => null,
      edit: (change) => {
        // Such as links rewritten after a rename, anywhere in the note.
        const spec = change(editor.state)
        if (spec) editor.dispatch({ ...spec, filter: false })
      },
      text: () => editor.state.doc.toString(),
      setText: (next) => replaceText(editor, next, true),
      follow: (listener) => followers.add(listener),
      mirror: (changes, before, after) => applyChange(editor, changes, before, after)
    }
    own = { document: opened, saver, followers }
    this.saver = saver
    const unregister = registerDocument(opened)
    this.finish = () => {
      saver.dispose()
      unregister()
    }
    return true
  }

  /** Lets the box's editor be edited, from the click that starts it. */
  private startEditing(editable: Compartment): void {
    const editor = this.editor
    if (!editor || this.editing) return
    this.editing = true
    this.element.classList.add('editing')
    keep(levelOfBox(this))
    editor.dispatch({
      effects: [setReading.of(false), editable.reconfigure(EditorView.editable.of(true))],
      // Makes live preview look at the cursor again.
      selection: editor.state.selection
    })
  }

  /** True if the box must stay: it is being edited, or has edits not yet saved. */
  get busy(): boolean {
    return this.editing || (this.saver?.isDirty ?? false)
  }

  /** Saves what was typed in the box. False if it could not be saved, and the box must stay. */
  async save(): Promise<boolean> {
    const saver = this.saver
    if (!saver) return true
    await saver.flush().catch(() => undefined)
    return !saver.isDirty
  }

  /**
   * A line under the text while the note cannot be saved, with what can
   * be done: save it anyway or try again, or give up the edits.
   */
  private showSaveState(state: string, problem: string | undefined): void {
    this.element.dataset.saveState = state
    this.element.querySelector('.link-preview-status')?.remove()
    const saver = this.saver
    if ((state !== 'conflict' && state !== 'error') || !saver) return
    const line = document.createElement('div')
    line.className = 'link-preview-status'
    line.setAttribute('role', 'alert')
    const text = document.createElement('span')
    text.textContent = state === 'conflict' ? t('preview.conflict') : t('preview.saveFailed', { message: problem ?? '' })
    const button = (label: string, action: () => void): HTMLButtonElement => {
      const element = document.createElement('button')
      element.type = 'button'
      element.textContent = label
      element.addEventListener('click', action)
      return element
    }
    line.append(
      text,
      state === 'conflict'
        ? button(t('versions.compare'), () => {
            const editor = this.editor
            if (editor) void resolveConflict(editor.state.facet(notePath)(), 'compare', (content) => replaceText(editor, content, true))
          })
        : button(t('editor.retry'), () => void saver.flush()),
      button(t('preview.discard'), () => {
        saver.discard()
        void closeFrom(levelOfBox(this))
      })
    )
    if (state === 'conflict') line.append(button(t('versions.copy'), () => {
      const editor = this.editor
      if (editor) void resolveConflict(editor.state.facet(notePath)(), 'copy', (content) => replaceText(editor, content, true))
    }))
    this.element.append(line)
  }

  /**
   * Below the link, or above it if there is more room there; no taller
   * than the room on that side, so that a tall page or notebook scrolls
   * inside the box rather than past the window.
   */
  place(): void {
    const box = this.element
    const anchor = this.anchor
    if (!anchor.isConnected || !box.isConnected) return
    const rect = anchor.getBoundingClientRect()
    const margin = 8
    const gap = 4
    box.style.maxHeight = ''
    const width = box.offsetWidth
    const natural = box.offsetHeight
    if (this.beside) {
      const room = window.innerHeight - 2 * margin
      const height = Math.min(natural, room)
      if (natural > room) box.style.maxHeight = `${room}px`
      const top = Math.min(rect.top, window.innerHeight - margin - height)
      // Sidebar panels can be docked on either side.
      const left = rect.left > window.innerWidth - rect.right
        ? rect.left - gap - width
        : Math.min(rect.right + gap, window.innerWidth - width - margin)
      box.style.top = `${Math.max(margin, top)}px`
      box.style.left = `${Math.max(margin, left)}px`
      return
    }
    const below = window.innerHeight - rect.bottom - gap - margin
    const above = rect.top - gap - margin
    const down = below >= natural || below >= above
    const room = Math.max(down ? below : above, 120)
    const height = Math.min(natural, room)
    if (natural > room) box.style.maxHeight = `${room}px`
    const top = down ? rect.bottom + gap : rect.top - gap - height
    const left = Math.min(Math.max(margin, rect.left), window.innerWidth - width - margin)
    box.style.top = `${Math.max(margin, top)}px`
    box.style.left = `${Math.max(margin, left)}px`
  }

  contains(target: EventTarget | null): boolean {
    return target instanceof Node && this.element.contains(target)
  }

  /** Takes the box away. What was typed in it must be saved first; see `save`. */
  close(): void {
    this.element.remove()
    this.finish()
    this.editor?.destroy()
    this.editor = null
  }
}

// ----------------------------------------------------------------- Stack

/** The boxes shown, from the one over the text to the one on top. */
const stack: PreviewBox[] = []
/** The lowest level of box to close once the mouse has been away a moment, or null. */
let pendingLevel: number | null = null
let hideTimer: ReturnType<typeof setTimeout> | undefined

function levelOfBox(box: PreviewBox): number {
  return stack.indexOf(box)
}

/** The level of the box that holds `target`, or -1 if it is in no box. */
function levelOf(target: EventTarget | null | undefined): number {
  for (let level = stack.length - 1; level >= 0; level--) {
    if (stack[level].contains(target ?? null)) return level
  }
  return -1
}

/** The box above the editor `view` that belongs to a link in it. */
function childOf(view: EditorView): PreviewBox | undefined {
  const box = stack[levelOf(view.dom) + 1]
  return box?.view === view ? box : undefined
}

/** Takes the box on top away. */
function closeTop(): void {
  stack.pop()?.close()
  if (pendingLevel !== null && pendingLevel >= stack.length) pendingLevel = null
}

/** The level of the highest box that must stay, or -1; see `PreviewBox.busy`. */
function highestBusy(): number {
  for (let level = stack.length - 1; level >= 0; level--) {
    if (stack[level].busy) return level
  }
  return -1
}

let closing: Promise<boolean> = Promise.resolve(true)

/**
 * Closes the boxes from `level` up, even those being edited, once what was
 * typed in them is saved. A box whose edits cannot be saved stays, with the
 * boxes below it, and says why. Resolves to true if all of them closed.
 */
function closeFrom(level: number): Promise<boolean> {
  closing = closing.then(async () => {
    // From the top down, so that a box is gone before the editor its link is in.
    while (stack.length > Math.max(level, 0)) {
      const box = stack[stack.length - 1]
      if (!(await box.save())) return false
      if (stack[stack.length - 1] === box) closeTop()
    }
    return true
  })
  return closing
}

/** Closes the boxes from `level` up that are not busy, nor below one that is. */
function closeIdleFrom(level: number): void {
  const from = Math.max(level, highestBusy() + 1)
  while (stack.length > from) closeTop()
}

/** Closes the boxes from `level` up in a moment, unless the mouse comes back. */
function hideSoon(level: number): void {
  if (level >= stack.length) return
  pendingLevel = pendingLevel === null ? level : Math.min(pendingLevel, level)
  clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    const from = pendingLevel
    pendingLevel = null
    if (from !== null) closeIdleFrom(from)
  }, HIDE_DELAY)
}

/** Keeps the box at `level` and those below it, if they were to close. */
function keep(level: number): void {
  if (pendingLevel !== null && pendingLevel <= level) pendingLevel = level + 1
}

type FilePreviewSource = 'tab' | 'links-panel' | 'tree'

/** Shows a box at `level`, in place of any box there and above it. */
function showBox(
  level: number,
  anchor: HTMLElement,
  view: EditorView | null,
  from: LinkOrigin,
  preview: Preview,
  source: 'link' | 'outline' | FilePreviewSource = 'link'
): boolean {
  // A box being edited is not taken away by pointing at another link.
  if (highestBusy() >= level) return false
  closeIdleFrom(level)
  const box = new PreviewBox(anchor, view, from, preview, source !== 'link' && source !== 'tab')
  stack.push(box)
  document.body.append(box.element)
  box.place()
  if (source === 'link' || source === 'outline') recordEvent(level > 0 ? 'link-preview-nested' : 'link-preview')
  if (preview.kind && source === 'link') recordEvent(`link-preview:${preview.kind}`)
  return true
}

// ------------------------------------------------------ Outline headings

/** The entry of the outline shown in the bottom box, if that box shows one, by its key. */
let shownSection: { box: PreviewBox; key: string } | null = null
let sectionRequest = 0

/**
 * Shows, beside `anchor`, what `make` gives for the outline's
 * entry known as `key`, unless the pointer has left the entry by then.
 */
async function showSection(anchor: HTMLElement, key: string, kind: 'note' | 'notebook' | 'pdf', make: () => Promise<Preview | null>): Promise<void> {
  if (shownSection && stack[0] === shownSection.box && shownSection.key === key) {
    shownSection.box.anchor = anchor
    keep(0)
    return
  }
  const request = ++sectionRequest
  const preview = await make()
  if (request !== sectionRequest || !preview || !anchor.isConnected || !anchor.matches(':hover')) return
  if (!showBox(0, anchor, null, -1, preview, 'outline')) return
  shownSection = { box: stack[0], key }
  recordEvent(`outline-preview:${kind}`)
}

/**
 * Shows, beside `anchor`, the section of the note or LaTeX file at
 * `path` under its heading on `line`: the outline's preview of a heading,
 * shown while Cmd (Ctrl) is held over it. `markup` is the heading as written.
 */
export function previewSection(anchor: HTMLElement, path: string, line: number, markup: string): Promise<void> {
  return showSection(anchor, `${path}\n${line}`, 'note', async () => {
    const note = await notePart(path, (text) => sectionRange(text, outlineOf(path, text), line))
    if (!note) return null
    const name = /\.(md|markdown)$/i.test(path) ? splitExtension(baseName(path)).stem : baseName(path)
    return {
      title: `${name} › ${markup}`,
      heading: true,
      note,
      html: message(t('preview.notFound')),
      wide: note.kind !== 'markdown',
      // As a click on the heading in the outline does.
      open: () => void navigate(path, { line }, 'tab')
    }
  })
}

/**
 * Shows, beside `anchor`, the entry `index` of `items`, the
 * outline of the notebook or PDF at `path`: the cells under a notebook's
 * heading, a code cell with its output, or the PDF at a bookmark.
 * `open` goes to the entry, as a click on it in the outline does.
 */
export function previewOutlineItem(anchor: HTMLElement, path: string, items: readonly OutlineItem[], index: number, open: () => void): Promise<void> {
  const item = items[index]
  if (!item) return Promise.resolve()
  const key = `${path}\n${index}:${item.kind}:${item.cell ?? ''}:${item.line ?? ''}:${item.page ?? ''}:${item.text}`
  return showSection(anchor, key, item.kind === 'bookmark' ? 'pdf' : 'notebook', async () => {
    if (item.kind === 'bookmark') {
      if (typeof item.page !== 'number') return null
      return {
        title: `${baseName(path)} › ${item.text} · ${t('preview.page', { page: String(item.page) })}`,
        draw: pdfDraw(path, { page: item.page }),
        wide: true,
        open
      }
    }
    const text = await readText(path)
    if (text === null) return null
    const heading = item.kind === 'heading'
    const title = `${baseName(path)} › ${heading ? (item.markup ?? item.text) : item.text || t('outline.emptyCell')}`
    try {
      const cells = (JSON.parse(text) as { cells?: unknown[] }).cells?.length ?? 0
      const section = notebookSection(items, index, cells)
      if (section === null) return null
      return { title, heading, draw: notebookDraw(path, text, section), wide: true, open }
    } catch (error) {
      return { title, heading, html: message(t('preview.cannotShow', { error: describeError(error) })), open }
    }
  })
}

/** The pointer left a heading of the outline for `into`: its preview goes in a moment, unless the pointer went into it. */
export function leaveSection(into: EventTarget | null): void {
  sectionRequest++
  if (levelOf(into) === -1) hideSoon(0)
}

// ------------------------------------------------------------ File names

/** Preview a file from a tab or sidebar. Only the hovered label listens for Cmd/Ctrl. */
export function attachFilePreview(label: HTMLElement, path: string, open: () => void, source: FilePreviewSource): () => void {
  // Include the padding Dockview puts around the label.
  const anchor = source === 'tab' ? label.closest<HTMLElement>('.dv-tab') ?? label : label
  const title = label.title
  let timer: ReturnType<typeof setTimeout> | undefined
  let request = 0
  const cancel = (): void => {
    clearTimeout(timer)
    request++
  }
  const show = (delay: number): void => {
    if (getSettings().linkPreview === 'off') return
    // The native path tooltip would cover the preview title.
    label.removeAttribute('title')
    if (stack[0]?.anchor === anchor) {
      keep(0)
      return
    }
    cancel()
    const current = request
    timer = setTimeout(async () => {
      const preview = await filePreview(path, path, null, open).catch(() => null)
      if (!preview || current !== request || !anchor.isConnected || !anchor.matches(':hover')) return
      if (showBox(0, anchor, null, -1, preview, source)) {
        recordLink(source === 'links-panel' ? 'links:preview' : `${source}:preview`, path)
      }
    }, delay)
  }
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') cancel()
    if (event.key === (isMac ? 'Meta' : 'Control') && !event.repeat) show(SHOW_DELAY.key)
  }
  const enter = (event: MouseEvent): void => {
    if (event.buttons) return
    window.addEventListener('keydown', onKey, true)
    if (modifierHeld(event)) show(SHOW_DELAY.key)
    else if (source !== 'tab' && getSettings().linkPreview === 'hover') show(SHOW_DELAY.hover)
  }
  const leave = (event?: MouseEvent): void => {
    cancel()
    if (!label.hasAttribute('title')) label.title = title
    window.removeEventListener('keydown', onKey, true)
    if (stack[0]?.anchor === anchor && levelOf(event?.relatedTarget) === -1) hideSoon(0)
  }
  anchor.addEventListener('mouseenter', enter)
  anchor.addEventListener('mouseleave', leave)
  anchor.addEventListener('mousedown', cancel)
  return () => {
    leave()
    anchor.removeEventListener('mouseenter', enter)
    anchor.removeEventListener('mouseleave', leave)
    anchor.removeEventListener('mousedown', cancel)
  }
}

// Escape also works when no Markdown editor is mounted, as with only PDF tabs.
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && stack.length > 0 && levelOf(event.target) === -1) void closeFrom(0)
}, true)

// A press outside the boxes closes them; a press in one closes those above it.
document.addEventListener(
  'mousedown',
  (event) => {
    if (stack.length > 0) void closeFrom(levelOf(event.target) + 1)
  },
  true
)

// Following a link, from a box or anywhere else, closes them all.
fileOpens.subscribe(() => {
  if (stack.length > 0) void closeFrom(0)
})

// ----------------------------------------------------------------- Plugin

const modifierHeld = (event: { metaKey: boolean; ctrlKey: boolean }): boolean => (isMac ? event.metaKey : event.ctrlKey)

/** How the editor in a box differs from one in a tab. */
/**
 * Writes a box's title: the file's name, then the part the link names, a
 * heading's math typeset when `heading` is set. A long name gives way
 * first, cut short at its end, so that the part stays in sight; the whole
 * title shows on hover when some of it is cut.
 */
function fillTitle(element: HTMLElement, title: string, heading: boolean): void {
  const cut = title.indexOf(' › ')
  const name = document.createElement('span')
  name.className = 'link-preview-name'
  name.textContent = cut < 0 ? title : title.slice(0, cut)
  element.append(name)
  element.addEventListener('mouseenter', () => {
    const shortened = [...element.children].some((child) => child.scrollWidth > child.clientWidth)
    if (shortened) element.title = title
    else element.removeAttribute('title')
  })
  if (cut < 0) return
  const part = document.createElement('span')
  part.className = 'link-preview-part'
  if (heading) {
    part.append(' › ')
    appendHeading(part, title.slice(cut + 3))
  } else {
    part.textContent = title.slice(cut)
  }
  element.append(part)
}

const previewTheme = EditorView.theme({
  '&': { height: 'auto', maxHeight: 'var(--link-preview-height)' },
  '.cm-content': { padding: '8px 0 12px', flexBasis: '100%', maxWidth: 'none' },
  '.cm-line': { padding: '0 14px' }
})

export const linkPreview: Extension = ViewPlugin.fromClass(
  class {
    /**
     * Where the mouse is, and the start of the link under it, or -1. The
     * link outside a table widget is known by its place in the text,
     * which the editor may draw anew at any time, as when the list of
     * files arrives.
     */
    mouse: { x: number; y: number } | null = null
    hovered: LinkOrigin = -1
    showTimer: ReturnType<typeof setTimeout> | undefined
    /** Counts requests, so that a preview that is ready late is dropped. */
    request = 0

    constructor(readonly view: EditorView) {
      view.dom.addEventListener('mousemove', this.onMove)
      view.dom.addEventListener('mouseleave', this.onLeave)
      view.scrollDOM.addEventListener('scroll', this.onScroll)
      window.addEventListener('keydown', this.onKey, true)
    }

    /** The level that a preview of a link in this editor goes at. */
    get level(): number {
      return levelOf(this.view.dom) + 1
    }

    /** The element of the link under the mouse now. */
    anchorAtMouse(): HTMLElement | null {
      if (!this.mouse) return null
      const element = document.elementFromPoint(this.mouse.x, this.mouse.y)?.closest<HTMLElement>(ANCHORS) ?? null
      return element && this.owns(element) ? element : null
    }

    /** Whether `element` is this editor's own, not that of an editor in it, as in a table cell. */
    owns(element: Element): boolean {
      return element.closest('.cm-editor') === this.view.dom
    }

    /** Where the link starts, its element for a rendered table, or -1. */
    linkFrom(anchor: HTMLElement | null): LinkOrigin {
      if (!anchor?.isConnected) return -1
      if (anchor.matches(TABLE_LINK)) return anchor
      // A reference to a formula is no node of the syntax tree: it starts where it is drawn.
      if (anchor.matches('.cm-equation-ref')) return this.view.posAtDOM(anchor)
      return nodeAt(this.view, this.view.posAtDOM(anchor))?.from ?? -1
    }

    onMove = (event: MouseEvent): void => {
      this.mouse = { x: event.clientX, y: event.clientY }
      const found = (event.target as HTMLElement | null)?.closest<HTMLElement>(ANCHORS) ?? null
      const anchor = found && this.owns(found) ? found : null
      const from = this.linkFrom(anchor)
      const child = childOf(this.view)
      if (from !== this.hovered) {
        this.hovered = from
        clearTimeout(this.showTimer)
        this.showTimer = undefined
        if (child && child.from !== from) hideSoon(this.level)
      }
      if (from === -1 || !anchor) return
      if (child?.from === from) {
        child.anchor = anchor
        keep(this.level)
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
      // Into the preview of a link here, or one above it, keeps it.
      if (levelOf(event.relatedTarget) < this.level) hideSoon(this.level)
    }

    onScroll = (): void => {
      if (childOf(this.view)) closeIdleFrom(this.level)
    }

    onKey = (event: KeyboardEvent): void => {
      // Pressing the key while the mouse rests on a link shows its preview.
      const key = isMac ? 'Meta' : 'Control'
      if (event.key !== key || this.hovered === -1 || getSettings().linkPreview !== 'modifier') return
      if (childOf(this.view)?.from !== this.hovered) this.show()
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
          showBox(this.level, now, this.view, from, preview)
        },
        () => undefined
      )
    }

    update(update: ViewUpdate): void {
      const child = childOf(this.view)
      if (!child || !update.docChanged) return
      // A change that came from a preview keeps the previews; the link only moves.
      if (update.transactions.some((transaction) => transaction.annotation(mirrored))) {
        if (typeof child.from === 'number') child.from = update.changes.mapPos(child.from)
      } else {
        closeIdleFrom(this.level)
      }
    }

    destroy(): void {
      clearTimeout(this.showTimer)
      this.view.dom.removeEventListener('mousemove', this.onMove)
      this.view.dom.removeEventListener('mouseleave', this.onLeave)
      this.view.scrollDOM.removeEventListener('scroll', this.onScroll)
      window.removeEventListener('keydown', this.onKey, true)
      const own = stack.findIndex((box) => box.view === this.view)
      if (own !== -1) void closeFrom(own)
    }
  }
)
