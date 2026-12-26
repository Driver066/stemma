import { compressToBase64, decompressFromBase64 } from 'lz-string'

/**
 * Drawings: free-hand boards drawn with Excalidraw. Two kinds of file hold
 * one, and both open in a drawing tab and show as a picture where a note
 * embeds them:
 *
 * - `.excalidraw`, Excalidraw's own JSON;
 * - `.excalidraw.md`, as Obsidian's Excalidraw plugin writes them: a note
 *   with the drawing's text written out, so that search and links find
 *   it, and the drawing itself as JSON, usually compressed, between `%%`
 *   so that Obsidian does not show it. Pictures on the board are files of
 *   the vault, named under "Embedded Files".
 *
 * Reading and writing keep what this app does not use: the note around
 * the drawing, the links of its elements, and the embedded files that
 * name LaTeX or other notes rather than pictures.
 */

/** A picture on the board, as Excalidraw keeps it. */
export interface DrawingImage {
  id: string
  mimeType: string
  dataURL: string
  created?: number
  [key: string]: unknown
}

/** What a drawing holds, as Excalidraw takes it. */
export interface DrawingScene {
  elements: Record<string, unknown>[]
  appState: Record<string, unknown>
  files: Record<string, DrawingImage>
}

/** A picture of an Obsidian drawing kept as a file of the vault: its id on the board, and the link to it. */
export interface EmbeddedFile {
  id: string
  /** What follows the id, as written: `[[name.png]]`, `[[name.png|100%]]`, `$$\int f$$`, … */
  written: string
}

export interface ObsidianParts {
  /** Everything before the drawing's data: the front matter and any note written above it. */
  before: string
  /** Whether the JSON is compressed, as the plugin writes it unless told not to. */
  compressed: boolean
  /** Whether all of the data is between `%%`, the text elements too, rather than the drawing alone. */
  allHidden: boolean
  /** The lines of "Element Links", kept as they are. */
  elementLinks: string[]
  embedded: EmbeddedFile[]
  /** Anything written below the drawing, after its closing `%%`, kept as it is. */
  after?: string
}

export interface DrawingDocument {
  kind: 'excalidraw' | 'obsidian'
  scene: DrawingScene
  /** For `.excalidraw.md`: what goes around the drawing. */
  obsidian?: ObsidianParts
}

/** Whether a file holds a drawing that a drawing tab opens and notes show. */
export function isDrawing(path: string): boolean {
  return /\.excalidraw(\.md)?$/i.test(path)
}

/** Whether a drawing is kept as Obsidian's plugin keeps them. */
export function isObsidianDrawing(path: string): boolean {
  return /\.excalidraw\.md$/i.test(path)
}

/** Whether `path` is a note that opens as text: a Markdown file, but not an Obsidian drawing, which opens as a board. */
export function isTextNote(path: string): boolean {
  return /\.(md|markdown)$/i.test(path) && !isObsidianDrawing(path)
}

const SOURCE = 'https://github.com/Driver066/stemma'

/** The name of a new drawing made in a note, as Obsidian's plugin names them: `Drawing 20261212153000.excalidraw`. */
export function drawingName(date: Date): string {
  const two = (value: number): string => String(value).padStart(2, '0')
  const stamp = `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`
  return `Drawing ${stamp}.excalidraw`
}

/** The text of a new, empty drawing file. */
export function emptyDrawing(): string {
  return serializeScene({ elements: [], appState: {}, files: {} })
}

/** File ids still referenced, including pictures shared by several elements. */
export function drawingFileIds(scene: DrawingScene): Set<string> {
  return new Set(scene.elements.filter((item) => item.type === 'image' && item.isDeleted !== true).map((item) => String(item.fileId)))
}

/** Excalidraw's JSON for a scene: the parts of appState worth keeping in a file, as Excalidraw keeps them. */
export function serializeScene(scene: DrawingScene): string {
  const appState: Record<string, unknown> = {}
  for (const key of ['gridSize', 'gridStep', 'gridModeEnabled', 'viewBackgroundColor', 'lockedMultiSelections']) {
    if (key in scene.appState) appState[key] = scene.appState[key]
  }
  const elements = scene.elements.filter((element) => element.isDeleted !== true)
  // Only the pictures still on the board, as Excalidraw saves them.
  const used = drawingFileIds(scene)
  const files: Record<string, DrawingImage> = {}
  for (const [id, file] of Object.entries(scene.files)) if (used.has(id)) files[id] = file
  return JSON.stringify(
    {
      type: 'excalidraw',
      version: 2,
      source: SOURCE,
      elements,
      appState,
      files
    },
    null,
    2
  )
}

/** A scene from Excalidraw's JSON. Throws if it is not a drawing. */
export function parseScene(text: string): DrawingScene {
  const data: unknown = JSON.parse(text)
  if (!data || typeof data !== 'object') throw new Error('Not a drawing')
  const record = data as Record<string, unknown>
  if (record.type !== undefined && record.type !== 'excalidraw') throw new Error('Not a drawing')
  const elements = Array.isArray(record.elements) ? (record.elements as unknown[]).filter(isRecord) : []
  const appState = isRecord(record.appState) ? record.appState : {}
  const files: Record<string, DrawingImage> = {}
  if (isRecord(record.files)) {
    for (const [id, file] of Object.entries(record.files)) {
      if (isRecord(file) && typeof file.dataURL === 'string') files[id] = { ...file, id, mimeType: String(file.mimeType ?? ''), dataURL: file.dataURL }
    }
  }
  return { elements, appState, files }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// ---------------------------------------------------------------------------
// Obsidian's .excalidraw.md
// ---------------------------------------------------------------------------

/** Where the drawing's data starts: "# Excalidraw Data" now, "# Text Elements" in older files. */
const DATA_START = /^(?:# Excalidraw Data|#{1,2} Text Elements)[ \t]*\r?$/m
/** The JSON, compressed or not, in a fenced block under "## Drawing" (or "# Drawing" in older files). */
const DRAWING = /^#{1,2} Drawing[ \t]*(?:\r?\n)+```(compressed-json|json)[ \t]*\r?\n([\s\S]*?)\r?\n```/m

/** The lines of a section of the data, such as "Embedded Files", up to the next heading or `%%`. */
function section(data: string, name: string): string[] {
  const match = new RegExp(`^#{1,2} ${name}[ \\t]*\\r?\\n([\\s\\S]*?)(?=^#{1,2} |^%%|(?![\\s\\S]))`, 'm').exec(data)
  return match ? match[1].split(/\r?\n/).filter((line) => line.trim() !== '') : []
}

/** Reads a `.excalidraw.md` file. Throws if it holds no drawing. */
export function parseObsidianDrawing(text: string): DrawingDocument {
  const start = DATA_START.exec(text)
  const drawing = DRAWING.exec(text)
  if (!drawing) throw new Error('This note holds no drawing')
  const compressed = drawing[1] === 'compressed-json'
  const json = compressed ? decompressFromBase64(drawing[2].replace(/\s+/g, '')) : drawing[2]
  if (!json) throw new Error('The drawing cannot be read')
  const scene = parseScene(json)
  const cut = start ? start.index : drawing.index
  let before = text.slice(0, cut)
  // An opening `%%` just above the data belongs to it.
  // Windows line ends too.
  const opening = /(?:^|\r?\n)%%[ \t]*(?:\r?\n)*$/
  const allHidden = opening.test(before)
  if (allHidden) before = before.replace(opening, '\n')
  const data = text.slice(cut, drawing.index + drawing[0].length)
  // Below the drawing: its closing `%%`, which is written again, then whatever else the note has.
  const after = text.slice(drawing.index + drawing[0].length).replace(/^[ \t]*\r?\n%%[ \t]*(?:\r?\n|$)/, '')
  const embedded: EmbeddedFile[] = []
  // A formula can run over several lines, up to the line that closes its `$$`.
  let open: EmbeddedFile | null = null
  for (const line of section(data, 'Embedded Files')) {
    if (open) {
      open.written += `\n${line.trimEnd()}`
      if (/\$\$\s*$/.test(line)) open = null
      continue
    }
    const match = /^([0-9a-zA-Z_-]+):\s*(.*)$/.exec(line)
    if (!match) continue
    const file = { id: match[1], written: match[2].trim() }
    embedded.push(file)
    const closed = file.written.length >= 4 && file.written.endsWith('$$')
    if (file.written.startsWith('$$') && !closed) open = file
  }
  return {
    kind: 'obsidian',
    scene,
    obsidian: { before, compressed, allHidden, elementLinks: section(data, 'Element Links'), embedded, after }
  }
}

/** The vault file a line of "Embedded Files" names, such as `name.png` for `[[name.png|100%]]`, if it names one. */
export function embeddedTarget(written: string): string | null {
  const match = /^!?\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]$/.exec(written.trim())
  return match ? match[1].trim() : null
}

/** The LaTeX of an entry of "Embedded Files" that is a formula, `$$…$$` (or `$…$`), or null. */
export function embeddedFormula(written: string): string | null {
  const match = /^\$\$([\s\S]*)\$\$$|^\$([^$][\s\S]*)\$$/.exec(written.trim())
  if (!match) return null
  const tex = (match[1] ?? match[2]).trim()
  return tex === '' ? null : tex
}

/** How a formula is named under "Embedded Files", as the plugin writes it. */
export function formulaEntry(tex: string): string {
  return `$$${tex.trim()}$$`
}

/** Compresses as the plugin does: LZ-String in Base64, broken into lines it can read back. */
function compress(json: string): string {
  const packed = compressToBase64(json)
  const lines: string[] = []
  for (let at = 0; at < packed.length; at += 256) lines.push(packed.slice(at, at + 256))
  return lines.join('\n\n')
}

/** The text of a text element, as the note writes it out: what was typed, before wrapping. */
function elementText(element: Record<string, unknown>): string | null {
  if (element.type !== 'text' || element.isDeleted === true) return null
  const text = typeof element.originalText === 'string' ? element.originalText : element.text
  return typeof text === 'string' ? text : null
}

/**
 * Writes a `.excalidraw.md` file. Pictures named under "Embedded Files"
 * stay files of the vault and out of the JSON; `added` names the pictures
 * newly saved as files, by their id on the board.
 */
export function writeObsidianDrawing(parts: ObsidianParts, scene: DrawingScene, added: EmbeddedFile[] = []): string {
  const embedded = [...parts.embedded.filter((file) => !added.some((other) => other.id === file.id)), ...added]
  const kept = new Set(embedded.map((file) => file.id))
  const files: Record<string, DrawingImage> = {}
  for (const [id, file] of Object.entries(scene.files)) if (!kept.has(id)) files[id] = file
  const json = serializeScene({ ...scene, files })
  let before = parts.before.replace(/\s+$/, '')
  if (before !== '') before += '\n\n'
  const texts = scene.elements.flatMap((element) => {
    const text = elementText(element)
    return text === null ? [] : [`${text} ^${String(element.id)}`, '']
  })
  const out = [`${before}${parts.allHidden ? '%%\n' : ''}# Excalidraw Data`, '', '## Text Elements', ...texts]
  if (parts.elementLinks.length > 0) out.push('## Element Links', ...parts.elementLinks, '')
  if (embedded.length > 0) out.push('## Embedded Files', ...embedded.map((file) => `${file.id}: ${file.written}`), '')
  if (!parts.allHidden) out.push('%%')
  out.push('## Drawing', parts.compressed ? '```compressed-json' : '```json', parts.compressed ? compress(json) : json, '```', '%%', '')
  return out.join('\n') + (parts.after?.trim() ? parts.after : '')
}

/** Reads a drawing file of either kind. Throws if it holds no drawing. */
export function parseDrawing(path: string, text: string): DrawingDocument {
  if (isObsidianDrawing(path)) return parseObsidianDrawing(text)
  // A new file, made empty by the file tree, is an empty drawing.
  if (text.trim() === '') return { kind: 'excalidraw', scene: { elements: [], appState: {}, files: {} } }
  return { kind: 'excalidraw', scene: parseScene(text) }
}

/** Writes a drawing back in the kind it was read as. */
export function writeDrawing(document: DrawingDocument, scene: DrawingScene, added: EmbeddedFile[] = []): string {
  if (document.kind === 'obsidian' && document.obsidian) {
    // Keep the original mappings in memory for undo. Omit only formulas
    // that were on this board and have since lost their last reference.
    const original = drawingFileIds(document.scene)
    const used = drawingFileIds(scene)
    const embedded = document.obsidian.embedded.filter(({ id, written }) => !original.has(id) || used.has(id) || embeddedFormula(written) === null)
    return writeObsidianDrawing({ ...document.obsidian, embedded }, scene, added)
  }
  return serializeScene(scene)
}

/** Whether a scene has nothing drawn on it. */
export function isEmptyScene(scene: DrawingScene): boolean {
  return !scene.elements.some((element) => element.isDeleted !== true)
}

/** The text of a drawing, for search: what is written on the board. */
export function drawingText(scene: DrawingScene): string {
  return scene.elements.flatMap((element) => elementText(element) ?? []).join('\n')
}
