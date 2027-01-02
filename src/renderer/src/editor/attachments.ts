import { Facet, StateEffect, StateField } from '@codemirror/state'
import type { Extension, TransactionSpec } from '@codemirror/state'
import { syntaxTree } from '@codemirror/language'
import type { SyntaxNode } from '@lezer/common'
import { EditorView } from '@codemirror/view'
import {
  attachmentFolder,
  attachmentName,
  freePath,
  isImage,
  isStructureFile,
  markdownAddressFor,
  pastedImageName,
  structureName,
  wikiTargetFor
} from '../../../shared/links'
import { baseName } from '../../../shared/paths'
import { drawingName, emptyDrawing, isDrawing } from '../../../shared/drawing'
import { describeError } from '../errors'
import { diskChanges, notices, openPathBeside } from '../fileOps'
import { t } from '../i18n'
import { refreshFiles, workspaceFiles } from '../links/fileIndex'
import { vaultConfig } from '../links/obsidianConfig'
import type { VaultConfig } from '../links/obsidianConfig'
import { notePath } from './notePath'
import { drawStructure, startDrawing } from './structureRequest'

/**
 * Pictures and other files pasted or dropped into a note are saved in the
 * vault's attachment folder and linked where they were put, as Obsidian
 * does. With opening on drop turned off, a file from the tree is linked in place.
 */

/** The drag data that carries a workspace file's path out of the file tree. */
export const WORKSPACE_PATH_TYPE = 'application/x-stemma-path'

/** Extensions for the picture types a clipboard holds. */
const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp'
}

/** When set, a picture belongs to the document itself, including in a table cell. */
type EmbedPictures = (view: EditorView, files: { file: File; name: string }[], target: () => Place | null) => Promise<void>
export const embedPictures = Facet.define<EmbedPictures, EmbedPictures | undefined>({ combine: (values) => values[0] })

/** A copied picture file keeps its name. Give a screenshot a dated one. */
const pictureName = (file: File, now: Date): string =>
  file.name && file.name !== 'image.png' ? file.name : pastedImageName(now, IMAGE_EXTENSIONS[file.type])

/** How a link to `path` is written in the note at `from`, embedded or not. */
function linkTo(path: string, from: string, config: VaultConfig): string {
  const embed = isImage(path) || isStructureFile(path) || isDrawing(path) || /\.pdf$/i.test(path)
  if (config.useMarkdownLinks) {
    // A plain link needs text of its own, or live preview would show nothing.
    const label = embed ? '' : baseName(path).replace(/[[\]]/g, '')
    return `${embed ? '!' : ''}[${label}](${markdownAddressFor(path, from)})`
  }
  return `${embed ? '!' : ''}[[${wikiTargetFor(path, workspaceFiles())}]]`
}

/** Saves files in the attachment folder. Resolves to the paths they were saved at. */
async function saveFiles(files: { name: string; data: Uint8Array }[], from: string, config: VaultConfig): Promise<string[]> {
  await refreshFiles()
  const folder = attachmentFolder(config.attachmentFolderPath, from)
  const saved: string[] = []
  for (const { name: written, data } of files) {
    const file = { name: attachmentName(written), data }
    const taken = [...workspaceFiles(), ...saved]
    let path = freePath(folder, file.name, taken)
    try {
      try {
        await window.stemma.fs.createBinary(path, file.data)
      } catch {
        // Made by someone else meanwhile: once more, with the next free name.
        path = freePath(folder, file.name, [...taken, path])
        await window.stemma.fs.createBinary(path, file.data)
      }
      saved.push(path)
    } catch (error) {
      notices.publish(t('links.cannotCreate', { file: path, reason: describeError(error) }))
    }
  }
  if (saved.length > 0) {
    diskChanges.publish(saved)
    await refreshFiles()
  }
  return saved
}

/**
 * Where pasted or dropped files go, kept in step with edits made while the
 * files are saved, by an id for each paste or drop.
 */
interface Place {
  id: number
  from: number
  to: number
  edited?: boolean
}

const addPlace = StateEffect.define<Place>()
const removePlace = StateEffect.define<number>()

const places = StateField.define<Place[]>({
  create: () => [],
  update(value, tr) {
    let next = tr.docChanged
      ? value.map((place) => {
          const from = tr.changes.mapPos(place.from, -1)
          // Once the user edits the selected text, insert before it. Only
          // an untouched selection can still be replaced by a pending paste.
          const to = tr.changes.touchesRange(place.from, place.to) ? from : tr.changes.mapPos(place.to, 1)
          return { id: place.id, from, to, edited: true }
        })
      : value
    for (const effect of tr.effects) {
      if (effect.is(addPlace)) next = [...next, effect.value]
      else if (effect.is(removePlace)) next = next.filter((place) => place.id !== effect.value)
    }
    return next
  }
})

let nextPlace = 1

/** Remembers the range from `from` to `to` until the links for it are written. */
function holdPlace(view: EditorView, from: number, to: number): number {
  const id = nextPlace++
  view.dispatch({ effects: addPlace.of({ id, from, to }) })
  return id
}

/** Keep the original insertion target while a command saves its attachment. */
export function holdAttachmentSelection(view: EditorView) {
  if (!view.dom.isConnected || view.state.readOnly || !view.state.field(places, false)) return null
  const { from, to } = view.state.selection.main
  const id = holdPlace(view, from, to)
  return {
    current(): Place | undefined {
      if (!view.dom.isConnected || view.state.readOnly) return undefined
      const place = view.state.field(places, false)?.find((candidate) => candidate.id === id)
      if (!place) return undefined
      const main = view.state.selection.main
      // The selection can move even if the document has not changed. Keep
      // the new selection and insert before the old one without deleting it.
      return main.from === place.from && main.to === place.to ? place : { ...place, to: place.from, edited: true }
    },
    release(): void {
      if (view.dom.isConnected) view.dispatch({ effects: removePlace.of(id) })
    }
  }
}

/** If typing continued, let CodeMirror map the current cursor through the insertion. */
export function attachmentEdit(place: Place, insert: string): TransactionSpec {
  return {
    changes: { from: place.from, to: place.to, insert },
    selection: place.edited ? undefined : { anchor: place.from + insert.length },
    userEvent: 'input.paste',
    scrollIntoView: !place.edited
  }
}

/** Writes links to `paths` where the paste or drop `id` was, and puts the cursor after them. */
function insertLinks(view: EditorView, paths: string[], config: VaultConfig, id: number): void {
  const place = view.state.field(places, false)?.find((candidate) => candidate.id === id)
  if (!place || paths.length === 0) {
    view.dispatch({ effects: removePlace.of(id) })
    return
  }
  const from = view.state.facet(notePath)()
  // A table cell is one line: links put in one go there stand side by side.
  const separator = inTable(view, place.from) ? ' ' : '\n'
  const text = paths.map((path) => linkTo(path, from, config)).join(separator)
  view.dispatch({ ...attachmentEdit(place, text), effects: removePlace.of(id) })
  view.focus()
}

async function read(file: File, name: string): Promise<{ name: string; data: Uint8Array }> {
  return { name, data: new Uint8Array(await file.arrayBuffer()) }
}

function embed(view: EditorView, insert: EmbedPictures, files: File[], from: number, to: number): void {
  const id = holdPlace(view, from, to)
  const now = new Date()
  const pictures = files.map((file) => ({ file, name: pictureName(file, now) }))
  const target = (): Place | null => {
    if (!view.dom.isConnected || view.state.readOnly || !view.state.facet(embedPictures)) return null
    return view.state.field(places, false)?.find((place) => place.id === id) ?? null
  }
  void insert(view, pictures, target)
    .catch((error) => notices.publish(describeError(error)))
    .finally(() => {
      if (view.dom.isConnected) view.dispatch({ effects: removePlace.of(id) })
    })
}

function onPaste(event: ClipboardEvent, view: EditorView): boolean {
  const pictures = [...(event.clipboardData?.files ?? [])].filter((file) => Object.hasOwn(IMAGE_EXTENSIONS, file.type))
  if (pictures.length === 0) return false
  event.preventDefault()
  const { main } = view.state.selection
  const insert = view.state.facet(embedPictures)
  if (insert) {
    embed(view, insert, pictures, main.from, main.to)
    return true
  }
  const from = view.state.facet(notePath)()
  const now = new Date()
  const id = holdPlace(view, main.from, main.to)
  void (async () => {
    const config = await vaultConfig()
    // ChemDraw puts a picture on the clipboard with its drawing: the drawing is kept instead.
    const drawing = await window.stemma.chemDrawClipboard().catch(() => null)
    if (drawing !== null) {
      const data = Uint8Array.from(atob(drawing), (char) => char.charCodeAt(0))
      insertLinks(view, await saveFiles([{ name: structureName(now, 'cdx'), data }], from, config), config, id)
      return
    }
    const files = await Promise.all(pictures.map((file) => read(file, pictureName(file, now))))
    insertLinks(view, await saveFiles(files, from, config), config, id)
  })()
  return true
}

function inTable(view: EditorView, pos: number): boolean {
  for (let node: SyntaxNode | null = syntaxTree(view.state).resolveInner(pos, 1); node; node = node.parent) {
    if (node.name === 'Table') return true
  }
  return false
}

function onDrop(
  event: DragEvent,
  view: EditorView,
  pos = view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? view.state.selection.main.head
): boolean {
  const transfer = event.dataTransfer
  if (!transfer) return false
  const workspacePath = transfer.getData(WORKSPACE_PATH_TYPE)
  if (workspacePath) {
    event.preventDefault()
    const id = holdPlace(view, pos, pos)
    void vaultConfig().then((config) => insertLinks(view, [workspacePath], config, id))
    return true
  }
  const dropped = [...transfer.files]
  if (dropped.length === 0) return false
  const insert = view.state.facet(embedPictures)
  if (insert) {
    if (!dropped.every((file) => Object.hasOwn(IMAGE_EXTENSIONS, file.type))) return false
    event.preventDefault()
    embed(view, insert, dropped, pos, pos)
    return true
  }
  event.preventDefault()
  const from = view.state.facet(notePath)()
  const id = holdPlace(view, pos, pos)
  void (async () => {
    const config = await vaultConfig()
    const files = await Promise.all(dropped.map((file) => read(file, file.name || 'file')))
    insertLinks(view, await saveFiles(files, from, config), config, id)
  })()
  return true
}

/**
 * Saves files in the attachment folder of the note at `from`, as a paste
 * would, and gives their paths with the way the note links to them.
 */
export async function saveAttachments(files: { name: string; data: Uint8Array }[], from: string): Promise<{ path: string; link: string }[]> {
  const config = await vaultConfig()
  const saved = await saveFiles(files, from, config)
  return saved.map((path) => ({ path, link: linkTo(path, from, config) }))
}

/** A structure with nothing in it yet, in Ketcher's own format. */
const EMPTY_STRUCTURE = '{"root":{"nodes":[]}}\n'

function startStructure(view: EditorView): void {
  const from = view.state.facet(notePath)()
  const { main } = view.state.selection
  const id = holdPlace(view, main.from, main.to)
  void (async () => {
    const config = await vaultConfig()
    const data = new TextEncoder().encode(EMPTY_STRUCTURE)
    const saved = await saveFiles([{ name: structureName(new Date(), 'ket'), data }], from, config)
    insertLinks(view, saved, config, id)
    if (saved[0]) openPathBeside(saved[0], from)
  })()
}

/** A new drawing, made where the cursor is and opened beside the note, as a structure is. */
function startNewDrawing(view: EditorView): void {
  const from = view.state.facet(notePath)()
  const { main } = view.state.selection
  const id = holdPlace(view, main.from, main.to)
  void (async () => {
    const config = await vaultConfig()
    const data = new TextEncoder().encode(emptyDrawing())
    const saved = await saveFiles([{ name: drawingName(new Date()), data }], from, config)
    insertLinks(view, saved, config, id)
    if (saved[0]) openPathBeside(saved[0], from)
  })()
}

/**
 * Pasting and dropping files into the editor of a table cell (tableCells.ts),
 * whose text is the note's from `start` in its editor `main`: the links go
 * into the note there, and from it into the cell.
 */
export function cellAttachments(main: EditorView, start: () => number): Extension {
  return EditorView.domEventHandlers({
    paste: (event) => onPaste(event, main),
    drop(event, cell) {
      const pos = cell.posAtCoords({ x: event.clientX, y: event.clientY }) ?? cell.state.selection.main.head
      return onDrop(event, main, start() + pos)
    }
  })
}

/** Pasting and dropping files into a note or Markdown cell. */
export const attachments: Extension = [places, EditorView.updateListener.of((update) => {
  for (const transaction of update.transactions) {
    // After this update: a new one may not start inside it.
    if (transaction.effects.some((effect) => effect.is(drawStructure))) setTimeout(() => startStructure(update.view))
    if (transaction.effects.some((effect) => effect.is(startDrawing))) setTimeout(() => startNewDrawing(update.view))
  }
}), EditorView.domEventHandlers({
  paste: onPaste,
  drop: onDrop,
  dragover(event) {
    const types = event.dataTransfer?.types ?? []
    if (!types.includes('Files') && !types.includes(WORKSPACE_PATH_TYPE)) return false
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    return false
  }
})]
