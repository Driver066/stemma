/**
 * Jupyter notebooks (.ipynb, nbformat 4): reading them into cells whose
 * text is one string each, and writing them back the way Jupyter does
 * (keys sorted, one space of indent, text split into lines), so that a
 * notebook opened and saved here differs from Jupyter's only where it was
 * changed. Anything this does not know about is kept as it was.
 */

import { nativeLanguage } from './nativeKernel'
import { ansiPlain } from './ansi'

export type CellType = 'code' | 'markdown' | 'raw'

/** One output of a code cell, as nbformat stores it, with its text joined. */
export interface NotebookOutput {
  output_type: string
  [key: string]: unknown
}

export interface NotebookCell {
  id: string
  cell_type: CellType
  source: string
  metadata: Record<string, unknown>
  /** Code cells only. */
  execution_count: number | null
  /** Code cells only. */
  outputs: NotebookOutput[]
  /** The cell's other keys, such as a Markdown cell's attachments, kept as they were. */
  rest: Record<string, unknown>
}

export interface Notebook {
  cells: NotebookCell[]
  metadata: Record<string, unknown>
  nbformat: number
  nbformat_minor: number
  /** The notebook's other keys, kept as they were. */
  rest: Record<string, unknown>
}

export class NotebookFormatError extends Error {}

type Json = Record<string, unknown>

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Text that nbformat may store as one string or as a list of lines. */
export function joinText(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map((part) => (typeof part === 'string' ? part : '')).join('')
  return ''
}

/** Text as nbformat stores it: lines that keep their line break, as Python's `splitlines(True)`. */
export function splitLines(text: string): string[] {
  const lines: string[] = []
  let start = 0
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (char === '\n' || (char === '\r' && text[index + 1] !== '\n')) {
      lines.push(text.slice(start, index + 1))
      start = index + 1
    } else if (char === '\r') {
      lines.push(text.slice(start, index + 2))
      start = index + 2
      index++
    }
  }
  if (start < text.length) lines.push(text.slice(start))
  return lines
}

/** Output data whose text nbformat writes as lines: text of any kind, and these. */
const SPLIT_MIMES = new Set(['application/javascript', 'image/svg+xml'])
const splits = (mime: string): boolean => mime.startsWith('text/') || SPLIT_MIMES.has(mime)

function mapBundle(bundle: unknown, change: (mime: string, value: unknown) => unknown): unknown {
  if (!isObject(bundle)) return bundle
  return Object.fromEntries(Object.entries(bundle).map(([mime, value]) => [mime, change(mime, value)]))
}

/** An output with its text joined into strings. */
function readOutput(raw: Json): NotebookOutput {
  const output: NotebookOutput = { ...raw, output_type: String(raw.output_type ?? '') }
  if (output.output_type === 'stream') output.text = joinText(raw.text)
  if ('data' in raw) {
    output.data = mapBundle(raw.data, (mime, value) =>
      splits(mime) && (typeof value === 'string' || Array.isArray(value)) ? joinText(value) : value
    )
  }
  return output
}

/** An output as nbformat writes it. */
function writeOutput(output: NotebookOutput): Json {
  const raw: Json = { ...output }
  if (output.output_type === 'stream' && typeof output.text === 'string') raw.text = splitLines(output.text)
  if ('data' in output) {
    raw.data = mapBundle(output.data, (mime, value) =>
      splits(mime) && typeof value === 'string' ? splitLines(value) : value
    )
  }
  // Fields that belong to the running kernel, not to the file.
  delete raw.display_id
  return raw
}

let counter = 0

/** A new cell id as Jupyter makes them: 8 letters and digits, unique in the notebook. */
export function newCellId(taken: ReadonlySet<string> = new Set()): string {
  for (;;) {
    const random = Math.random().toString(36).slice(2, 10)
    const id = (random + (counter++).toString(36)).slice(0, 8).padEnd(8, '0')
    if (!taken.has(id)) return id
  }
}

export function newCell(type: CellType, source = '', taken?: ReadonlySet<string>): NotebookCell {
  return { id: newCellId(taken), cell_type: type, source, metadata: {}, execution_count: null, outputs: [], rest: {} }
}

// nbformat allows attachments on Markdown and raw cells only. When Y or
// Shift+M turns a picture into part of a code cell, preserve its bundle in
// cell metadata until the user turns the cell back into Markdown.
const CODE_ATTACHMENTS = 'stemma.markdownAttachments'

const CELL_KEYS = new Set(['id', 'cell_type', 'source', 'metadata', 'execution_count', 'outputs'])
const NOTEBOOK_KEYS = new Set(['cells', 'metadata', 'nbformat', 'nbformat_minor'])

/** Reads the text of an .ipynb file. Throws NotebookFormatError when it is not a notebook this can open. */
export function parseNotebook(text: string): Notebook {
  // An empty file is a new notebook.
  if (text.trim() === '') return emptyNotebook()
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new NotebookFormatError('not-json')
  }
  if (!isObject(raw) || !Array.isArray(raw.cells)) throw new NotebookFormatError('not-notebook')
  const nbformat = typeof raw.nbformat === 'number' ? raw.nbformat : 4
  if (nbformat !== 4) throw new NotebookFormatError('old-format')
  const taken = new Set<string>()
  const cells = raw.cells.filter(isObject).map((cell): NotebookCell => {
    const type: CellType = cell.cell_type === 'markdown' || cell.cell_type === 'raw' ? cell.cell_type : 'code'
    const id = typeof cell.id === 'string' && cell.id !== '' && !taken.has(cell.id) ? cell.id : newCellId(taken)
    taken.add(id)
    const rest = Object.fromEntries(Object.entries(cell).filter(([key]) => !CELL_KEYS.has(key)))
    const metadata = isObject(cell.metadata) ? { ...cell.metadata } : {}
    const saved = metadata[CODE_ATTACHMENTS]
    if (!('attachments' in rest) && isObject(saved) && saved.version === 1 && isObject(saved.attachments)) {
      rest.attachments = saved.attachments
      if ('previous' in saved) metadata[CODE_ATTACHMENTS] = saved.previous
      else delete metadata[CODE_ATTACHMENTS]
    }
    return {
      id,
      cell_type: type,
      source: joinText(cell.source),
      metadata,
      execution_count: type === 'code' && typeof cell.execution_count === 'number' ? cell.execution_count : null,
      outputs: type === 'code' && Array.isArray(cell.outputs) ? cell.outputs.filter(isObject).map(readOutput) : [],
      rest
    }
  })
  return {
    cells,
    metadata: isObject(raw.metadata) ? raw.metadata : {},
    nbformat,
    nbformat_minor: typeof raw.nbformat_minor === 'number' ? raw.nbformat_minor : 5,
    rest: Object.fromEntries(Object.entries(raw).filter(([key]) => !NOTEBOOK_KEYS.has(key)))
  }
}

export function emptyNotebook(): Notebook {
  return {
    cells: [newCell('code')],
    metadata: {
      kernelspec: { display_name: 'Python 3 (ipykernel)', language: 'python', name: 'python3' },
      language_info: { name: 'python' }
    },
    nbformat: 4,
    nbformat_minor: 5,
    rest: {}
  }
}

/** JSON with keys in order at every level, as Python's `json.dumps(sort_keys=True)`. */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted)
  if (!isObject(value)) return value
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sorted(value[key])])
  )
}

/** The text of an .ipynb file for a notebook, as Jupyter writes it. */
export function serializeNotebook(notebook: Notebook): string {
  const cells = notebook.cells.map((cell) => {
    const raw: Json = {
      ...cell.rest,
      id: cell.id,
      cell_type: cell.cell_type,
      metadata: cell.metadata,
      source: splitLines(cell.source)
    }
    if (cell.cell_type === 'code') {
      if ('attachments' in raw) {
        const pictures = { version: 1, attachments: raw.attachments, previous: cell.metadata[CODE_ATTACHMENTS] }
        raw.metadata = { ...cell.metadata, [CODE_ATTACHMENTS]: pictures }
        delete raw.attachments
      }
      raw.execution_count = cell.execution_count
      raw.outputs = cell.outputs.map(writeOutput)
    }
    return raw
  })
  const raw = {
    ...notebook.rest,
    cells,
    metadata: notebook.metadata,
    nbformat: 4,
    // Cell ids came with 4.5.
    nbformat_minor: Math.max(notebook.nbformat_minor, 5)
  }
  return JSON.stringify(sorted(raw), null, 1) + '\n'
}

export const JSHELL_SPEC = { name: 'stemma-jshell', display: 'Java (JShell)', language: 'java' }

export function nativeNotebook(notebook: Notebook | null) {
  const spec = notebook?.metadata.kernelspec
  const info = notebook?.metadata.language_info
  const language = isObject(spec) ? spec.language : undefined
  return nativeLanguage(language, isObject(spec) ? spec.name : undefined) ??
    (!language && isObject(info) ? nativeLanguage(info.name) : null)
}

/** The kernel launcher falls back to Python. Menus must not advertise Python for an unknown kernel. */
export function notebookMenuLanguage(notebook: Notebook | null): import('./run').RunLanguage | null {
  if (!notebook) return null
  const spec = notebook.metadata.kernelspec
  const info = notebook.metadata.language_info
  const language = String((isObject(spec) && spec.language) || (isObject(info) && info.name) || '').trim().toLowerCase()
  const name = isObject(spec) ? String(spec.name ?? '').trim().toLowerCase() : ''
  if (language) {
    if (/^(?:python|py)\d*(?:\.\d+)?$/.test(language)) return 'python'
    if (language === 'java') return 'java'
    return nativeLanguage(language)
  }
  if (name === 'java' || name === JSHELL_SPEC.name) return 'java'
  if (!name || /^python\d*(?:\.\d+)?$/.test(name)) return 'python'
  return nativeLanguage('', name)
}

export function notebookLanguage(notebook: Notebook | null): import('./run').RunLanguage {
  const native = nativeNotebook(notebook)
  if (native) return native
  const spec = notebook?.metadata.kernelspec
  const info = notebook?.metadata.language_info
  const language = (isObject(spec) && spec.language) || (isObject(info) && info.name)
  return String(language).toLowerCase() === 'java' || (isObject(spec) && [JSHELL_SPEC.name, 'java'].includes(String(spec.name))) ? 'java' : 'python'
}

export function withKernel(notebook: Notebook, spec: typeof JSHELL_SPEC): Notebook {
  const info = notebook.metadata.language_info
  return { ...notebook, metadata: {
    ...notebook.metadata,
    kernelspec: { name: spec.name, display_name: spec.display, language: spec.language },
    language_info: isObject(info) && info.name === spec.language ? info : { name: spec.language }
  } }
}

/** The kernel spec a notebook asks for, or '' if it names none. */
export function kernelNameOf(notebook: Notebook): string {
  const spec = notebook.metadata.kernelspec
  return isObject(spec) && typeof spec.name === 'string' && spec.name ? spec.name : notebookLanguage(notebook) === 'java' ? JSHELL_SPEC.name : ''
}

/** Terminal escape sequences, such as the colors of a traceback. */
const ESCAPES = /\u001b\[[0-?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g

export function stripAnsi(text: string): string {
  return text.replace(ESCAPES, '')
}

/**
 * Text written by a program as a terminal shows it, without its colors: a
 * carriage return goes back to the start of the line, as progress bars use
 * it, and a backspace moves back a character.
 */
export function terminalText(text: string): string {
  return ansiPlain(text)
}

/**
 * Adds an output to a cell's outputs as Jupyter shows them: text written
 * to the same stream right after earlier text joins it.
 */
export function appendOutput(outputs: readonly NotebookOutput[], output: NotebookOutput): NotebookOutput[] {
  const last = outputs[outputs.length - 1]
  if (
    output.output_type === 'stream' &&
    last?.output_type === 'stream' &&
    last.name === output.name &&
    typeof last.text === 'string' &&
    typeof output.text === 'string'
  ) {
    return [...outputs.slice(0, -1), { ...last, text: last.text + output.text }]
  }
  return [...outputs, output]
}

const ATTACHMENT_IMAGES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp']

/** The same attachment name in a Markdown editor and in the typeset cell. */
export function attachmentFileName(address: string): string {
  const name = address.slice('attachment:'.length)
  try {
    return decodeURIComponent(name)
  } catch {
    return name
  }
}

/**
 * The picture a Markdown cell embeds as `attachment:name`, as a data URL, or
 * null when the cell has no such picture. `attachments` is the cell's
 * `attachments` key: names to bundles of MIME type and data.
 */
export function attachmentUrl(attachments: unknown, name: string): string | null {
  if (typeof attachments !== 'object' || attachments === null) return null
  const bundle = (attachments as Record<string, unknown>)[name]
  if (typeof bundle !== 'object' || bundle === null) return null
  const text = (value: unknown): string | null =>
    typeof value === 'string' ? value : Array.isArray(value) && value.every((part) => typeof part === 'string') ? value.join('') : null
  for (const type of ATTACHMENT_IMAGES) {
    const data = text((bundle as Record<string, unknown>)[type])?.replace(/\s+/g, '')
    if (data && /^[A-Za-z0-9+/]+={0,2}$/.test(data)) return `data:${type};base64,${data}`
  }
  const svg = text((bundle as Record<string, unknown>)['image/svg+xml'])
  return svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null
}

type Attachments = Record<string, unknown>

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The whole references `attachment:name`, ending where a link or an HTML
 * attribute does, with the name as it is or URL-encoded (`plot%20one.png`),
 * as Markdown links write names with spaces.
 */
function referencePattern(name: string): RegExp {
  const forms = [...new Set([name, encodeURI(name), encodeURIComponent(name)])].map(escapeRegExp)
  return new RegExp(`attachment:(${forms.join('|')})(?=[)\\s"'>]|$)`, 'g')
}

function renameAttachment(source: string, from: string, to: string): string {
  // A reference that was encoded stays encoded.
  return source.replace(referencePattern(from), (_whole, written: string) => `attachment:${written === from ? to : encodeURI(to)}`)
}

/**
 * The pictures of a cell that `source`, a part of its text, refers to: for
 * the cells that splitting a Markdown cell makes. Null when it refers to none.
 */
export function attachmentsFor(source: string, cell: Pick<NotebookCell, 'rest'>): Attachments | null {
  const all = attachmentsOf(cell)
  if (!all) return null
  const used = Object.entries(all).filter(([name]) => referencePattern(name).test(source))
  return used.length ? Object.fromEntries(used) : null
}

const attachmentsOf = (cell: Pick<NotebookCell, 'rest'>): Attachments | null => {
  const value = cell.rest.attachments
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Attachments) : null
}

/** Use the same collision policy when pasting pictures as when merging cells. */
export function availableAttachmentName(name: string, taken: Attachments, reserved?: Attachments): string {
  const dot = name.lastIndexOf('.')
  const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, '']
  let given = name
  for (let number = 2; given in taken || (reserved && given in reserved); number++) given = `${stem}-${number}${extension}`
  return given
}

/**
 * The pictures that two Markdown cells carry in themselves (`attachment:name`
 * in their text), for the cell that merging them makes: the lower cell's
 * pictures come along, renamed where the upper one has a picture of that
 * name, with the lower text's references renamed too. Null when neither has any.
 */
export function mergedAttachments(
  upper: Pick<NotebookCell, 'rest'>,
  lower: Pick<NotebookCell, 'rest' | 'source'>
): { source: string; attachments: Attachments | null } {
  const above = attachmentsOf(upper)
  const below = attachmentsOf(lower)
  if (!below) return { source: lower.source, attachments: above }
  const attachments: Attachments = { ...(above ?? {}) }
  let source = lower.source
  for (const [name, data] of Object.entries(below)) {
    let given = name
    if (name in attachments && JSON.stringify(attachments[name]) !== JSON.stringify(data)) {
      given = availableAttachmentName(name, attachments, below)
      source = renameAttachment(source, name, given)
    }
    attachments[given] = data
  }
  return { source, attachments }
}
