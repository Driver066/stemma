import type { ChangeSet, EditorState, Text, TransactionSpec } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { isSameOrInside, pathAfterMove } from '../../../shared/paths'
import type { EditPlace } from '../navigation/editTrail'
import type { ViewerAutosave } from './viewerAutosave'
import type { RunAction, RunRequest } from '../../../shared/run'
import type { ChangeListener } from './docSync'
import type { DocumentSaver, SaveState } from './saver'

/** The selected cell as it exists now. Keep the target tied to its tab and id, including async operations. */
export interface NotebookMenuTarget {
  language: import('../../../shared/run').RunLanguage | null
  cell?: import('../../../shared/notebook').NotebookCell
  index: number
  editing: boolean
  readOnly: boolean
  precedingCode(): string
  insert(code: string): void
}

/** A document that is open in an editor tab. */
export interface OpenDocument {
  /** Workspace-relative path. It changes when the file is renamed or moved. */
  path: string
  saver: DocumentSaver
  /** Brings the editor up to date after the file may have changed on disk. */
  syncWithDisk(): void
  /** Selects a place in the text, scrolls to it and focuses the editor. */
  reveal(target: RevealTarget): void
  /**
   * Where the editor is now: its selection and the line at the top, for
   * going back to it later. Only editors of text have it, not notebooks.
   */
  place?(): EditorPlace
  /**
   * What running the document would run: the whole file, or in a note the
   * code block that holds the cursor. Null if there is nothing to run.
   */
  runRequest(action: RunAction): RunRequest | null
  /**
   * Makes the change worked out from the editor's state and focuses the
   * editor. Nothing happens if the change is null.
   */
  edit(change: (state: EditorState) => TransactionSpec | null): void
  /** A notebook can accept a formula only in its active Markdown editor, never in the notebook JSON. */
  editMarkdownCell?(change: (state: EditorState) => TransactionSpec | null): boolean
  /**
   * Makes the change as `edit` does, without taking the focus, for a
   * change made from elsewhere, such as replacing across files. Only
   * editors of text have it, not notebooks.
   */
  editInPlace?(change: (state: EditorState) => TransactionSpec | null): void
  /** The text in the editor, with `\n` line breaks. */
  text(): string
  /** The editor's state now, with its selection. Only editors of text have it, not notebooks. */
  state?(): EditorState
  /** Changes the text in the editor, keeping the cursor; it is saved as edits are. */
  setText(text: string): void
  /**
   * Calls `listener` after each change of the text, until the returned
   * function is called. Only editors of text have it, not notebooks.
   */
  follow?(listener: ChangeListener): () => void
  /** Makes a change that another editor of the same text made; see `applyChange`. */
  mirror?(changes: ChangeSet, before: Text, after: Text): void
  /** The tab it is in, for the editor of a tab. */
  panelId?: string
  active?(): boolean
  notebookMenu?(id?: string): NotebookMenuTarget
  /** The text editor, or the notebook's selected cell when it has an editor. */
  view?(): EditorView | undefined
  /** Earlier code cells in document order, excluding prose and later cells. */
  precedingCode?(): string
  /**
   * True while it is a second view of a file that another tab has open:
   * it follows that tab's editor, which saves the file. Such an editor is
   * only reached for editing and showing places, never for saving.
   */
  follower?: boolean
  /** True once its tab is closing: it saves what is left, while another view of the file takes over. */
  closing?: boolean
  /** Where its cursor and scroll position are, for a new view of the file to start at the same place. */
  snapshot?(): unknown
  /** Resolves once it is done taking over saving from a closing tab, with its own last save if it closed meanwhile. */
  settled?(): Promise<void>
}

/** A place in a document: a line, and optionally a stretch of text on it. */
export interface RevealTarget {
  /** A saved task link can follow an unchanged line when edits above it shift its position. */
  taskAnchor?: string
  /** Line number, counted from 1. */
  line: number
  /** Where the selection starts in the line, counted from 0, and its length. */
  column?: number
  length?: number
  /** In a notebook, the cell that `line` is in, counted from 0. */
  cell?: number
  /**
   * A place that the editor was in before, given by `OpenDocument.place`:
   * it is shown as it was, with the same line at the top, in place of
   * `line` and `column`, by editors that have it.
   */
  place?: EditorPlace
  /** The last user edit, with the editor's scroll snapshot when available. */
  edit?: EditPlace
  /**
   * Leaves the keyboard where it is, for a look at the place while
   * something else is typed, as the command palette's `:` does.
   */
  keepFocus?: boolean
}

/** Where an editor of text was: see `OpenDocument.place`. */
export interface EditorPlace {
  anchor: number
  head: number
  /** The start of the line at the top of the editor. */
  top: number
  /** Every selection, when there are several cursors, and which is the main one; `anchor` and `head` are the main one's. */
  ranges?: { anchor: number; head: number }[]
  main?: number
}

/** What the tab and the status bar show about a document. */
export interface DocumentStatus {
  saveState: SaveState
  /** Cursor position, counted from 1. */
  line: number
  column: number
  /** The selected text, empty if nothing is selected, for counting its words. */
  selection?: string
  /** How many characters and lines the selections hold, all of them together. */
  selectedChars?: number
  selectedLines?: number
  /** How many selections or cursors there are, more than one with several cursors. */
  ranges?: number
  /** How many lines the text has. */
  lines?: number
  /** The line ending the file is saved with. */
  lineBreak?: '\n' | '\r\n'
}

const documents = new Map<OpenDocument, DocumentStatus>()
const listeners = new Set<() => void>()
/** Places to show in documents that are still being opened, by path. */
const pendingReveals = new Map<string, RevealTarget>()
/** Places to show in the editors of tabs that are still being opened, by tab. */
const pendingPanelReveals = new Map<string, RevealTarget>()

/** Paths and tab IDs can recur in another workspace. */
export function clearPendingReveals(): void {
  pendingReveals.clear()
  pendingPanelReveals.clear()
}

/** When each editor last had the focus, to tell which view of a file the user works in. */
const focused = new Map<OpenDocument, number>()
let focusClock = 0

function emit(): void {
  for (const listener of listeners) listener()
}

/**
 * The editor that saves the document at `path`, if it is open: of two
 * views of a file, the one the other follows.
 */
export function documentAt(path: string): OpenDocument | undefined {
  return owner(path)
}

function owner(path: string): OpenDocument | undefined {
  for (const document of documents.keys()) {
    if (document.path === path && !document.follower && !document.closing) return document
  }
  return undefined
}

/**
 * The editor of the document at `path` to edit and show places in: of two
 * views of a file, the one that had the focus last.
 */
function find(path: string): OpenDocument | undefined {
  let best: OpenDocument | undefined
  let bestTime = -1
  for (const document of documents.keys()) {
    if (document.path !== path || document.closing) continue
    const time = focused.get(document) ?? -1
    // Without focus yet, the one that saves comes first.
    if (best === undefined || time > bestTime || (time === bestTime && best.follower && !document.follower)) {
      best = document
      bestTime = time
    }
  }
  return best
}

/** The editor of the document at `path` that had the focus last, of every view of it. */
export function focusedEditorAt(path: string): OpenDocument | undefined {
  return find(path)
}

/** The editors that save the documents at or inside `path`. */
function under(path: string): OpenDocument[] {
  return [...documents.keys()].filter((document) => !document.follower && isSameOrInside(document.path, path))
}

/** The editors of the document at `path`, every view of it, with the closing ones. */
export function editorsAt(path: string): OpenDocument[] {
  return [...documents.keys()].filter((document) => document.path === path)
}

/** The editor in the tab `panelId`, if it is open. */
export function documentInPanel(panelId: string): OpenDocument | undefined {
  for (const document of documents.keys()) {
    if (document.panelId === panelId) return document
  }
  return undefined
}

/** Tells the registry that `document` has the focus, so that commands reach that view of its file. */
export function noteFocus(document: OpenDocument): void {
  if (!documents.has(document)) return
  const latest = Math.max(-1, ...editorsAt(document.path).map((other) => focused.get(other) ?? -1))
  if (focused.get(document) === latest && latest !== -1) return
  focused.set(document, ++focusClock)
  emit()
}

/** For each new tab that is a view opened beside another, that other tab, to start at the same place. */
const startingViews = new Map<string, string>()

/** Has the editor of the new tab `panelId` start where the editor of the tab `fromPanelId` is. */
export function setStartingView(panelId: string, fromPanelId: string): void {
  startingViews.set(panelId, fromPanelId)
}

/** The tab whose place the new tab `panelId` starts at, once; see `setStartingView`. */
export function takeStartingView(panelId: string): string | undefined {
  const from = startingViews.get(panelId)
  startingViews.delete(panelId)
  return from
}

/** Whether `document` is registered and its tab not closing. */
export function isRegistered(document: OpenDocument): boolean {
  return documents.has(document) && !document.closing
}

/** Tells the other views of a file that `document`'s tab is closing, or that it now saves the file. */
export function documentChanged(): void {
  emit()
}

export function registerDocument(document: OpenDocument): () => void {
  documents.set(document, { saveState: document.saver.currentState, line: 1, column: 1 })
  emit()
  const own = document.panelId === undefined ? undefined : pendingPanelReveals.get(document.panelId)
  const target = own ?? pendingReveals.get(document.path)
  if (own && document.panelId !== undefined) pendingPanelReveals.delete(document.panelId)
  else if (target) pendingReveals.delete(document.path)
  if (target) document.reveal(target)
  return () => {
    documents.delete(document)
    focused.delete(document)
    emit()
  }
}

export function updateStatus(document: OpenDocument, change: Partial<DocumentStatus>): void {
  const current = documents.get(document)
  if (!current) return
  const next = { ...current, ...change }
  const keys = Object.keys(next) as (keyof DocumentStatus)[]
  if (keys.every((key) => next[key] === current[key])) return
  documents.set(document, next)
  // The views that follow a file show whether it is saved as the one that saves it does.
  if (change.saveState !== undefined && !document.follower) {
    for (const other of editorsAt(document.path)) {
      const status = documents.get(other)
      if (other.follower && status) documents.set(other, { ...status, saveState: change.saveState })
    }
  }
  emit()
}

/** Subscribes to changes of any document's status or path. */
export function subscribeStatus(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * The status of the document at `path`, or undefined if it is not open: of
 * two views of it, the one that had the focus last.
 */
export function statusOf(path: string | null): DocumentStatus | undefined {
  const document = path === null ? undefined : find(path)
  return document && documents.get(document)
}

/**
 * Shows a place in the document at `path`. If the document is still being
 * opened, the place is shown as soon as it is there.
 */
export function revealInDocument(path: string, target: RevealTarget): void {
  const document = find(path)
  if (document) document.reveal(target)
  else pendingReveals.set(path, target)
}

/** Like `revealInDocument`, in the editor of the tab `panelId`. */
export function revealInPanel(panelId: string, target: RevealTarget): void {
  const document = documentInPanel(panelId)
  if (document) document.reveal(target)
  else pendingPanelReveals.set(panelId, target)
}

/** What running the document at `path` would run; see `OpenDocument.runRequest`. */
export function runRequestOf(path: string, action: RunAction): RunRequest | null {
  return find(path)?.runRequest(action) ?? null
}

/**
 * An editor of text that is no file, such as the scratchpad's Markdown
 * draft: the commands that edit the document in front, such as working out
 * math, reach it by the name it goes by, as if it were a path.
 */
export interface ScratchEditor {
  edit(change: (state: EditorState) => TransactionSpec | null): void
  text(): string
  /** Its view, for what works on the editor itself, as the dictionary card. */
  view?(): EditorView
}

const scratchEditors = new Map<string, ScratchEditor>()

/** Lets `editDocument` and `documentText` reach `editor` as `name`, until the returned function is called. */
export function registerScratchEditor(name: string, editor: ScratchEditor): () => void {
  scratchEditors.set(name, editor)
  return () => {
    if (scratchEditors.get(name) === editor) scratchEditors.delete(name)
  }
}

/** The editor view of the document or scratch editor at `path`, if it is open in one. */
export function editorViewAt(path: string): EditorView | undefined {
  return scratchEditors.get(path)?.view?.() ?? find(path)?.view?.()
}

/** Edits the document at `path`; see `OpenDocument.edit`. False if closed or read-only. */
export function editDocument(
  path: string,
  change: (state: EditorState) => TransactionSpec | null
): boolean {
  const scratch = scratchEditors.get(path)
  if (scratch) {
    scratch.edit(change)
    return true
  }
  const document = find(path)
  if (!document || document.state?.().readOnly) return false
  document.edit(change)
  return true
}

/** Whether the document at `path` is open in an editor of text, whose changes Undo takes back, rather than a notebook. */
export function isTextEditor(path: string): boolean {
  if (scratchEditors.has(path)) return true
  return find(path)?.state !== undefined
}

/**
 * Edits the document at `path` without focusing its editor; see
 * `OpenDocument.editInPlace`. False if it is not open in an editor of text.
 */
export function editDocumentInPlace(path: string, change: (state: EditorState) => TransactionSpec | null): boolean {
  const document = find(path)
  if (!document?.editInPlace) return false
  document.editInPlace(change)
  return true
}

/** The text of the document at `path` as it is in its editor, or null if it is not open. */
export function documentText(path: string): string | null {
  return scratchEditors.get(path)?.text() ?? find(path)?.text() ?? null
}

/** Changes the text of the open document at `path`. False if it is not open. */
export function setDocumentText(path: string, text: string): boolean {
  const document = find(path)
  document?.setText(text)
  return document !== undefined
}

/** Whether the document at `path` has changes that are not on disk. */
export function hasUnsavedChanges(path: string): boolean {
  return owner(path)?.saver.isDirty ?? false
}

export async function flushDocument(path: string): Promise<void> {
  const document = owner(path)
  if (!document) return
  // A view taking over saving from a closing tab has its own saver only once that is done.
  await document.settled?.()
  await document.saver.flush()
}

async function flush(targets: OpenDocument[]): Promise<string[]> {
  await Promise.all(
    targets.map(async (document) => {
      await document.settled?.()
      await document.saver.flush()
    })
  )
  return targets.filter((document) => document.saver.isDirty).map((document) => document.path)
}

/**
 * Other things that keep changes to save, such as the marks on an open PDF.
 * Each saves what it has and resolves to the paths still not saved.
 */
type Flush = () => Promise<string[]>

interface Viewer {
  path(): string
  autosave: ViewerAutosave
  /** Finish the current gesture and wait for writes already under way. */
  settled(): Promise<void>
  /** Identifies unsaved work, including a failed save. Undefined when clean. */
  revision(): string | number | undefined
}

const otherSavers = new Map<Flush, (Viewer & { flush: Flush }) | undefined>()

/** Has `flushAllDocuments` save with `saver` too, until the returned function is called. */
export function addSaver(saver: Flush, viewer?: Viewer): () => void {
  // An unrelated Save All must not commit edits awaiting a Trash decision.
  const save = async () => {
    if (viewer?.autosave.paused) return viewer.revision() === undefined ? [] : [viewer.path()]
    return saver()
  }
  otherSavers.set(save, viewer && { ...viewer, flush: saver })
  return () => {
    otherSavers.delete(save)
  }
}

/** Only the selected viewers, never unrelated drafts or files. */
export function viewersUnder(paths: string[]): (Viewer & { flush: Flush })[] {
  return [...otherSavers.values()].flatMap((viewer) =>
    viewer && paths.some((entry) => isSameOrInside(viewer.path(), entry)) ? [viewer] : []
  )
}

/**
 * Saves every open document but those at the paths `except`, and the marks
 * on open PDFs. Resolves to the paths that still have unsaved changes
 * afterwards, because of a conflict or a failed write.
 */
export async function flushAllDocuments(except: ReadonlySet<string> = new Set()): Promise<string[]> {
  const [own, others] = await Promise.all([
    flush([...documents.keys()].filter((document) => !document.follower && !except.has(document.path))),
    Promise.all([...otherSavers.keys()].map((saver) => saver().catch(() => [] as string[])))
  ])
  return [...own, ...others.flat()]
}

/**
 * Saves what the tab of `path` has: the document's text, or the marks of a
 * PDF. Resolves to whether all of it is on disk now.
 */
export async function saveFile(path: string): Promise<boolean> {
  const document = owner(path)
  if (document) {
    await document.settled?.()
    await document.saver.flush()
    return !document.saver.isDirty
  }
  const others = await Promise.all([...otherSavers.keys()].map((saver) => saver().catch(() => [path])))
  return !others.flat().includes(path)
}

/** Like `flushAllDocuments`, for the documents at or inside `path`. */
export function flushDocumentsUnder(path: string): Promise<string[]> {
  return flush(under(path))
}

/**
 * Stops the documents at or inside `path` from saving, and waits for saves
 * that are already under way. Call the returned function to let them save again.
 */
export async function pauseDocumentsUnder(path: string): Promise<() => void> {
  const targets = under(path)
  await Promise.all(targets.map((document) => document.saver.pause()))
  return () => {
    for (const document of targets) document.saver.resume()
  }
}

/** The paths of the open documents with changes that are not on disk. */
export function unsavedDocuments(): string[] {
  return [...documents.keys()].filter((document) => !document.follower && !document.closing && document.saver.isDirty).map((document) => document.path)
}

/**
 * The open documents with changes that are not on disk, each once, through
 * the editor that saves it: to keep their text against a crash.
 */
export function unsavedEditors(): OpenDocument[] {
  return [...documents.keys()].filter((document) => !document.follower && !document.closing && document.saver.isDirty)
}

/** Gives up the unsaved changes of the document at `path`, whose tab is closing without saving. */
export function discardDocument(path: string): void {
  owner(path)?.saver.discard()
}

/** Has every open document save its edits by itself, or stop doing so, after the setting changed. */
export function autoSaveChanged(): void {
  for (const document of documents.keys()) {
    if (!document.follower) document.saver.autoSaveChanged()
  }
}

/**
 * Whether the document at `path` stays open in a tab once the tabs
 * `closing` close: another view of it then keeps its edits.
 */
export function openElsewhere(path: string, closing: ReadonlySet<string>): boolean {
  return [...documents.keys()].some(
    (document) => document.path === path && !document.closing && document.panelId !== undefined && !closing.has(document.panelId)
  )
}

/** Gives up unsaved changes of the documents at or inside `path`. */
export function discardDocumentsUnder(path: string): void {
  for (const document of under(path)) document.saver.discard()
}

/** Points open documents at their new location after `from` was moved to `to`. */
export function moveDocuments(from: string, to: string): void {
  for (const document of documents.keys()) {
    const moved = pathAfterMove(document.path, from, to)
    if (moved !== null) document.path = moved
  }
  emit()
}

/** Tells the affected open documents that files changed on disk. */
export function syncDocuments(changedPaths: string[]): void {
  const everything = changedPaths.includes('')
  for (const document of documents.keys()) {
    // A view that follows another takes the change from it.
    if (document.follower) continue
    // A change reported for a folder can stand for the files inside it.
    if (everything || changedPaths.some((changed) => isSameOrInside(document.path, changed))) {
      document.syncWithDisk()
    }
  }
}
