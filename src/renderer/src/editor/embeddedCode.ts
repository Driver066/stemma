import { insertCompletionText, pickedCompletion, snippet } from '@codemirror/autocomplete'
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import { Facet } from '@codemirror/state'
import type { EditorState, Text } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import type { LSPClient } from '@codemirror/lsp-client'
import { documentationHtml } from './codeDocumentation'
import { nativeNotebookLayout } from '../../../shared/nativeNotebook'
import type { ServerLanguage } from '../../../shared/languageServer'
import type { RunLanguage } from '../../../shared/run'
import type { NotebookCell } from '../../../shared/notebook'
import { javaNotebook } from '../../../shared/javaNotebook'
import { javaHelpers, javaSnippet, javaSnippetPath } from '../../../shared/javaSnippet'
import type { CodeBlock } from './codeRun'
import { codeBlocksIn, stripper } from './codeRun'
import { fileUri, readyClient, sameFile, serverRoot } from './languageServer'

/**
 * Language servers for code that is not a file of its own: the code
 * blocks of a note, the cells of a notebook and the scratchpad's code. The
 * code is laid out as a file that only the server sees, line for line
 * where it can be, so that pyright and clangd complete it, describe the
 * names in it and find their definitions as in a file, as VS Code does
 * for notebooks.
 */

/** Code laid out for a server, and how places in the editor map into it. */
export interface Embedded {
  language: ServerLanguage
  /** The id the server knows the language by, as "python", "cpp" or "c". */
  languageId: string
  /** The path of the file the server is told about, relative to the open folder; nothing is written there. */
  path: string
  text: string
  /** The line and column in `text` of a place in the editor, or null for a place outside the code. */
  toServer(pos: number): { line: number; character: number } | null
  /** The place in the editor of a line and column in `text`, or null for one outside this editor's code. */
  fromServer(line: number, character: number): number | null
  /** The note, notebook or draft the code is in, relative to the open folder. */
  owner: string
  /** Where a line of `text` is in the owner, counted from 1, with the cell of a notebook counted from 0. */
  locate(line: number): { line: number; cell?: number } | null
  /** Where in the editor a line the server adds at the top, as an import, goes: the start of the code block or cell. */
  top: number
  /** What a line at `pos` has before its code in the editor, as the quote marks of a block in a callout. */
  prefixAt(pos: number): string
}

/** Says what code a place in an editor is in, for a server. */
export const embeddedCode = Facet.define<(state: EditorState, pos: number) => Embedded | null, (state: EditorState, pos: number) => Embedded | null>({
  combine: (values) => values[0] ?? (() => null)
})

/** The server and file name ending of each language of a code block. */
const BLOCK_SERVERS: Record<RunLanguage, { language: ServerLanguage; languageId: string; extension: string }> = {
  java: { language: 'java', languageId: 'java', extension: 'java' },
  python: { language: 'python', languageId: 'python', extension: 'py' },
  cpp: { language: 'cpp', languageId: 'cpp', extension: 'cpp' },
  c: { language: 'cpp', languageId: 'c', extension: 'c' }
}

/** Where a hidden file for `path` goes: beside it, with a name that marks it as Stemma's. */
function hiddenPath(path: string, extension: string): string {
  const slash = path.lastIndexOf('/')
  return `${path.slice(0, slash + 1)}.${path.slice(slash + 1)}.stemma.${extension}`
}

const javaLayouts = new WeakMap<Text, Map<string, Embedded>>()

/** Each program has its own main method, imports and source coordinates. */
export function javaEmbedded(state: EditorState, owner: string, here?: CodeBlock): Embedded {
  const { doc } = state
  const first = here?.codeLine ?? 1
  const key = owner + ':' + first
  const cached = javaLayouts.get(doc)?.get(key)
  if (cached) return cached
  const code = here ? here.code.replace(/\n$/, '') : doc.toString()
  const previous = here ? codeBlocksIn(state, 0, here.from).filter((block) => block.language === 'java' && block.from < here.from) : []
  const helpers = javaHelpers(code, previous.map((block) => ({ code: block.code, line: block.codeLine })))
  const unit = javaSnippet(code, first, helpers, !here)
  const prefixes = new Map<number, number>()
  for (const block of here ? [...previous, here] : []) {
    const strip = stripper(block.prefix)
    const end = Math.min(doc.lines, block.codeLine + block.code.split('\n').length - 2)
    for (let n = block.codeLine; n <= end; n++) {
      const text = doc.line(n).text
      prefixes.set(n, text.length - strip(text).length)
    }
  }
  const layout: Embedded = {
    owner, top: doc.line(first).from, language: 'java', languageId: 'java',
    text: unit.text, path: javaSnippetPath(owner, first, unit.file),
    toServer(pos) {
      const line = doc.lineAt(pos)
      const offset = pos - line.from - (prefixes.get(line.number) ?? 0)
      for (let i = unit.origins.length - 1; i >= 0; i--) {
        const origin = unit.origins[i]
        if (origin?.line === line.number && offset >= origin.column) return { line: i, character: offset - origin.column }
      }
      return null
    },
    fromServer(line, character) {
      const origin = unit.origins[line]
      if (!origin || origin.line > doc.lines) return null
      const row = doc.line(origin.line)
      return Math.min(row.to, row.from + (prefixes.get(origin.line) ?? 0) + origin.column + character)
    },
    locate(line) {
      const origin = unit.origins[line]
      return origin ? { line: origin.line } : null
    },
    prefixAt(pos) {
      const line = doc.lineAt(pos)
      return line.text.slice(0, prefixes.get(line.number) ?? 0)
    }
  }
  const layouts = javaLayouts.get(doc) ?? new Map()
  layouts.set(key, layout)
  javaLayouts.set(doc, layouts)
  return layout
}

const noteLayouts = new WeakMap<Text, Map<RunLanguage, Embedded>>()

/**
 * The code blocks of a note in one language as one file, each line where
 * it is in the note and every other line empty, so that a block can use
 * what an earlier block defined, as in a notebook.
 */
export function noteEmbedded(state: EditorState, pos: number, path: string): Embedded | null {
  const here = codeBlocksIn(state, pos, pos).find((block) => block.from <= pos && pos <= block.to)
  // An opening fence on the last line has no code yet.
  if (!here?.language || here.codeLine > state.doc.lines || pos < state.doc.line(here.codeLine).from) return null
  const language = here.language
  if (language === 'java') return javaEmbedded(state, path, here)
  const cached = noteLayouts.get(state.doc)?.get(language)
  if (cached && cached.path === hiddenPath(path, BLOCK_SERVERS[language].extension)) return { ...cached, top: state.doc.line(here.codeLine).from }
  const { doc } = state
  const lines: string[] = new Array<string>(doc.lines).fill('')
  /** How much each line of code has before it in the note, as quote marks: by line number. */
  const prefixes = new Map<number, number>()
  for (const block of codeBlocksIn(state)) {
    if (block.language !== language) continue
    // What a quote or a list puts before the lines, as the code runner reads it.
    const strip = stripper(block.prefix)
    const last = Math.min(doc.lines, block.codeLine + block.code.split('\n').length - 2)
    for (let number = block.codeLine; number <= last; number++) {
      const text = doc.line(number).text
      const code = strip(text)
      lines[number - 1] = code
      prefixes.set(number, text.length - code.length)
    }
  }
  const server = BLOCK_SERVERS[language]
  const layout: Embedded = {
    top: doc.line(here.codeLine).from,
    language: server.language,
    languageId: server.languageId,
    path: hiddenPath(path, server.extension),
    text: lines.join('\n'),
    toServer(at) {
      const line = doc.lineAt(at)
      const prefix = prefixes.get(line.number)
      if (prefix === undefined || at - line.from < prefix) return null
      return { line: line.number - 1, character: at - line.from - prefix }
    },
    fromServer(line, character) {
      const prefix = prefixes.get(line + 1)
      if (prefix === undefined) return null
      const docLine = doc.line(line + 1)
      return Math.min(docLine.to, docLine.from + prefix + character)
    },
    owner: path,
    locate: (line) => (prefixes.has(line + 1) ? { line: line + 1 } : null),
    prefixAt(at) {
      const line = doc.lineAt(at)
      return line.text.slice(0, prefixes.get(line.number) ?? 0)
    }
  }
  const forDoc = noteLayouts.get(doc) ?? new Map()
  forDoc.set(language, layout)
  noteLayouts.set(doc, forDoc)
  return layout
}

/** Code that is all of an editor, as the scratchpad's. */
export function wholeEmbedded(state: EditorState, path: string, language: RunLanguage): Embedded {
  if (language === 'java') return javaEmbedded(state, path)
  const server = BLOCK_SERVERS[language]
  const { doc } = state
  return {
    top: 0,
    language: server.language,
    languageId: server.languageId,
    path: hiddenPath(path, server.extension),
    text: doc.toString(),
    toServer: (at) => {
      const line = doc.lineAt(at)
      return { line: line.number - 1, character: at - line.from }
    },
    fromServer: (line, character) => (line < doc.lines ? Math.min(doc.line(line + 1).to, doc.line(line + 1).from + character) : null),
    owner: path,
    locate: (line) => ({ line: line + 1 }),
    prefixAt: () => ''
  }
}

/** A notebook's code cells, as the notebook has them. */
export interface NotebookCode {
  language?: RunLanguage
  kernelName?: string
  /** The notebook's path in the open folder. */
  path: string
  /** Its code cells in order, by id, with their text and their place among all its cells, counted from 0. */
  cells: readonly { readonly id: string; readonly source: string; readonly index: number; readonly identity?: object }[]
  /** The cell that the editor is. */
  cellId: string
}

// Notebook edits replace the cell array, including changes made without
// rerendering React. All views can share a projection of the same revision.
const codeLists = new WeakMap<readonly NotebookCell[], NotebookCode['cells']>()

export function notebookCodeCells(cells: readonly NotebookCell[]): NotebookCode['cells'] {
  let code = codeLists.get(cells)
  if (!code) {
    code = cells.flatMap((cell, index) =>
      cell.cell_type === 'code' ? [{ id: cell.id, source: cell.source, index, identity: cell }] : []
    )
    codeLists.set(cells, code)
  }
  return code
}

/** IPython's own lines, as `%matplotlib inline` or `!pip install`, which are not Python. */
const MAGIC = /^\s*[%!]/

/** Cell magics whose cell is still Python, as `%%time`. */
const PYTHON_CELL_MAGICS = new Set(['time', 'timeit', 'capture', 'prun', 'python', 'python3'])

/**
 * The lines of a cell that are IPython's own: those starting with `%` or
 * `!` where a statement starts, and not inside brackets, after a
 * backslash or inside a string of three quotes, where they are Python.
 */
export function magicLines(lines: readonly string[]): Set<number> {
  const found = new Set<number>()
  // A cell magic in another language, as `%%bash`, makes the whole cell not Python.
  const first = lines.findIndex((line) => line.trim() !== '')
  const cellMagic = first < 0 ? null : /^\s*%%(\w+)/.exec(lines[first])
  if (cellMagic) {
    if (!PYTHON_CELL_MAGICS.has(cellMagic[1])) return new Set(lines.map((_line, index) => index))
    found.add(first)
    return new Set([...found, ...[...magicLines(lines.slice(first + 1))].map((index) => index + first + 1)])
  }
  let depth = 0
  let triple: string | null = null
  let continued = false
  lines.forEach((line, index) => {
    if (depth === 0 && triple === null && !continued && MAGIC.test(line)) {
      found.add(index)
      return
    }
    continued = false
    for (let at = 0; at < line.length; at++) {
      const char = line[at]
      if (triple !== null) {
        if (char === '\\') at++
        else if (line.startsWith(triple, at)) {
          at += 2
          triple = null
        }
        continue
      }
      if (char === '#') break
      if (char === '"' || char === "'") {
        if (line.startsWith(char.repeat(3), at)) {
          triple = char.repeat(3)
          at += 2
          continue
        }
        // A string on one line: to its closing quote.
        for (at++; at < line.length && line[at] !== char; at++) if (line[at] === '\\') at++
        continue
      }
      if ('([{'.includes(char)) depth++
      else if (')]}'.includes(char)) depth = Math.max(0, depth - 1)
      else if (char === '\\' && at === line.length - 1) continued = true
    }
  })
  return found
}

type CodeCells = NotebookCode['cells']

function nativeLayout(cells: CodeCells) {
  const { text, origins } = nativeNotebookLayout(cells.slice())
  const positions = new Map<number, Map<number, number[]>>()
  origins.forEach((origin, i) => {
    if (!origin) return
    const own = positions.get(origin.cell) ?? new Map<number, number[]>()
    const lines = own.get(origin.line) ?? []
    lines.push(i)
    own.set(origin.line, lines)
    positions.set(origin.cell, own)
  })
  return { text, origins, positions }
}

function nativeEmbedded(doc: Text, code: NotebookCode, languageId: 'c' | 'cpp', index: number, layout: ReturnType<typeof nativeLayout>): Embedded {
  const { text, origins, positions } = layout
  const name = code.kernelName?.toLowerCase() ?? ''
  const spec = /^x(?:cpp|c)\d{2}(?:-omp)?$/.test(name) ? name : 'notebook'
  const own = positions.get(index)
  return {
    top: 0, language: 'cpp', languageId, text, owner: code.path,
    path: hiddenPath(code.path, spec + '.' + languageId),
    toServer(at) {
      const line = doc.lineAt(at)
      const column = at - line.from
      const pos = own?.get(line.number)?.findLast((i) => origins[i]!.column <= column)
      return pos === undefined ? null : { line: pos, character: column - origins[pos]!.column }
    },
    fromServer(line, character) {
      const origin = origins[line]
      if (!origin || origin.cell !== index || character > origin.length) return null
      return doc.line(origin.line).from + origin.column + character
    },
    locate(line) {
      const origin = origins[line]
      return origin ? { line: origin.line, cell: origin.cell } : null
    },
    prefixAt: () => ''
  }
}

function javaLayout(cells: CodeCells) {
  const { text, origins } = javaNotebook(cells.slice())
  const positions = new Map<number, Map<number, number>>()
  origins.forEach((item, i) => {
    if (!item) return
    const own = positions.get(item.cell) ?? new Map<number, number>()
    own.set(item.line, i)
    positions.set(item.cell, own)
  })
  return { text, origins, positions }
}

function javaNotebookEmbedded(doc: Text, code: NotebookCode, index: number, layout: ReturnType<typeof javaLayout>): Embedded {
  const { text, origins, positions } = layout
  const own = positions.get(index)
  return {
    top: 0, language: 'java', languageId: 'java', text, owner: code.path,
    path: javaSnippetPath(code.path, 1, 'StemmaNotebook.java'),
    toServer: (at) => {
      const line = doc.lineAt(at)
      const target = own?.get(line.number)
      return target === undefined ? null : { line: target, character: at - line.from + origins[target]!.prefix }
    },
    fromServer: (line, character) => {
      const origin = origins[line]
      if (!origin || origin.cell !== index || character < origin.prefix) return null
      const here = doc.line(origin.line)
      return Math.min(here.to, here.from + character - origin.prefix)
    },
    locate: (line) => {
      const origin = origins[line]
      return origin ? { line: origin.line, cell: origin.cell } : null
    },
    prefixAt: () => ''
  }
}

function pythonLayout(cells: CodeCells) {
  const lines: string[] = []
  const starts = new Map<string, number>()
  const spans: { index: number; start: number; lines: number }[] = []
  for (const cell of cells) {
    starts.set(cell.id, lines.length)
    const own = cell.source.split('\n')
    spans.push({ index: cell.index, start: lines.length, lines: own.length })
    const magic = magicLines(own)
    own.forEach((line, index) => lines.push(magic.has(index) ? '' : line))
    lines.push('')
  }
  return { text: lines.join('\n'), starts, spans, length: lines.length }
}

function pythonEmbedded(doc: Text, code: NotebookCode, layout: ReturnType<typeof pythonLayout>): Embedded {
  const { starts, spans, length, text } = layout
  const start = starts.get(code.cellId) ?? length
  return {
    top: 0,
    language: 'python',
    languageId: 'python',
    path: hiddenPath(code.path, 'py'),
    // A cell inserted just now might not yet have reached the list.
    text: start === length ? (length ? text + '\n' : '') + doc.toString() : text,
    toServer: (at) => {
      const line = doc.lineAt(at)
      return { line: start + line.number - 1, character: at - line.from }
    },
    fromServer: (line, character) => {
      const number = line - start + 1
      if (number < 1 || number > doc.lines) return null
      return Math.min(doc.line(number).to, doc.line(number).from + character)
    },
    owner: code.path,
    locate: (line) => {
      const span = spans.find((cell) => line >= cell.start && line < cell.start + cell.lines)
      return span ? { line: line - span.start + 1, cell: span.index } : null
    },
    prefixAt: () => ''
  }
}

interface NotebookLayouts {
  indices: Map<string, number>
  python?: ReturnType<typeof pythonLayout>
  native?: ReturnType<typeof nativeLayout>
  java?: ReturnType<typeof javaLayout>
  views: Map<string, { doc: Text; path: string; language?: RunLanguage; kernelName?: string; layout: Embedded }>
}

const notebookLayouts = new WeakMap<CodeCells, NotebookLayouts>()

/**
 * Build the server text and its line map once per code list, not once per
 * view of every cell. A pending edit must override the list in its own
 * view only, without changing the revision other editors are using.
 */
export function notebookEmbedded({ doc }: EditorState, code: NotebookCode): Embedded {
  const { cellId, path, language, kernelName } = code
  let cached = notebookLayouts.get(code.cells)
  if (!cached) {
    cached = { indices: new Map(code.cells.map((cell, i) => [cell.id, i])), views: new Map() }
    notebookLayouts.set(code.cells, cached)
  }
  const last = cached.views.get(cellId)
  if (last && last.doc === doc && last.path === path && last.language === language && last.kernelName === kernelName) return last.layout

  const at = cached.indices.get(cellId)
  const source = doc.toString()
  const index = at === undefined ? (code.cells.at(-1)?.index ?? -1) + 1 : code.cells[at].index
  const shared = at !== undefined && code.cells[at].source === source
  let cells = code.cells
  if (!shared && (at !== undefined || (language && language !== 'python'))) {
    const edited = cells.slice()
    edited[at ?? cells.length] = { id: cellId, index, source, identity: doc }
    cells = edited
  }
  let layout: Embedded
  if (language === 'cpp' || language === 'c') {
    const unit = shared ? (cached.native ??= nativeLayout(cells)) : nativeLayout(cells)
    layout = nativeEmbedded(doc, code, language, index, unit)
  } else if (language === 'java') {
    const unit = shared ? (cached.java ??= javaLayout(cells)) : javaLayout(cells)
    layout = javaNotebookEmbedded(doc, code, index, unit)
  } else {
    const unit = shared ? (cached.python ??= pythonLayout(cells)) : pythonLayout(cells)
    layout = pythonEmbedded(doc, code, unit)
  }
  cached.views.set(cellId, { doc, path, language, kernelName, layout })
  return layout
}

// ---------------------------------------------------------------- Files

interface OpenFile {
  version: number
  text: string
}

/** The hidden files each server has been told about. A new server has been told of none. */
const openFiles = new WeakMap<LSPClient, Map<string, OpenFile>>()
/** The server each hidden file was last opened on, to close it there. */
const openedBy = new Map<string, LSPClient>()

/** Tells the server what the hidden file holds now. */
function sync(client: LSPClient, embedded: Embedded, uri: string): void {
  const files = openFiles.get(client) ?? new Map<string, OpenFile>()
  openFiles.set(client, files)
  const file = files.get(uri)
  if (!file) {
    files.set(uri, { version: 1, text: embedded.text })
    openedBy.set(uri, client)
    client.notification('textDocument/didOpen', {
      textDocument: { uri, languageId: embedded.languageId, version: 1, text: embedded.text }
    })
    return
  }
  if (file.text === embedded.text) return
  file.version++
  file.text = embedded.text
  client.notification('textDocument/didChange', {
    textDocument: { uri, version: file.version },
    contentChanges: [{ text: embedded.text }]
  })
}

/** The editors that show code of each hidden file, and the layout each last sent. */
const viewsOf = new Map<string, Map<EditorView, Embedded>>()

/** The hidden files an editor's code went to, with the layout it last sent each. */
export function layoutsOf(view: EditorView): [string, Embedded][] {
  const found: [string, Embedded][] = []
  for (const [uri, views] of viewsOf) {
    const layout = views.get(view)
    if (layout) found.push([uri, layout])
  }
  return found
}

/** The editors whose code went to the hidden file at `uri`. */
export function viewsShowing(uri: string): EditorView[] {
  const own = hiddenUri(uri)
  return own === null ? [] : [...(viewsOf.get(own)?.keys() ?? [])]
}

/** Whether `uri` is a hidden file of code that is not a file of its own. */
export function isHidden(uri: string): boolean {
  return hiddenUri(uri) !== null
}

/** The hidden file `uri` names, as it was sent to the server, which may write it otherwise. */
export function hiddenUri(uri: string): string | null {
  if (viewsOf.has(uri)) return uri
  for (const own of viewsOf.keys()) if (sameFile(own, uri)) return own
  return null
}

/** Forgets an editor that has gone. */
export function forgetView(view: EditorView): void {
  for (const [uri, views] of viewsOf) {
    views.delete(view)
    if (views.size === 0) release(uri)
  }
}

/** Closes a hidden file that no editor shows any more, on its server and here. */
function release(uri: string): void {
  viewsOf.delete(uri)
  const client = openedBy.get(uri)
  openedBy.delete(uri)
  if (!client) return
  openFiles.get(client)?.delete(uri)
  if (client.connected) client.notification('textDocument/didClose', { textDocument: { uri } })
}

/** The version of the hidden file at `uri` that the server has, for telling stale answers. */
export function hiddenVersion(client: LSPClient, uri: string): number | null {
  return openFiles.get(client)?.get(uri)?.version ?? null
}

/**
 * The server for the code at `pos` and the address of its hidden file,
 * synced; null when there is none yet. With `view`, the editor is noted as
 * showing that file, for what the server says about it later.
 */
export function connectEmbedded(state: EditorState, pos: number, view?: EditorView): { client: LSPClient; embedded: Embedded; uri: string } | null {
  const embedded = state.facet(embeddedCode)(state, pos)
  if (!embedded) return null
  const client = readyClient(embedded.language, embedded.path, embedded.text)
  const root = serverRoot()
  if (!client || root === null) return null
  const uri = fileUri(root.replace(/[\\/]+$/, '') + '/' + embedded.path)
  sync(client, embedded, uri)
  if (view) {
    const views = viewsOf.get(uri) ?? new Map<EditorView, Embedded>()
    viewsOf.set(uri, views)
    views.set(view, embedded)
    // The other cells of a notebook share the file, and where their lines are in it may have moved.
    for (const other of views.keys()) {
      if (other === view) continue
      const layout = layoutFor(other.state, embedded.path)
      if (layout && layout.text === embedded.text) views.set(other, layout)
      else views.delete(other)
    }
  }
  return { client, embedded, uri }
}

/** Sends again the code of the editors whose code is in `owner`, as when a notebook's cells are moved or deleted. */
export function resyncOwner(owner: string): void {
  const views = new Set<EditorView>()
  for (const layouts of viewsOf.values()) for (const [view, layout] of layouts) if (layout.owner === owner) views.add(view)
  for (const view of views) connectAll(view)
}

/**
 * The layout of an editor's code that goes to the hidden file `path`,
 * wherever its cursor is: at the cursor, or else at a code block that goes
 * there, as a note's block of that language.
 */
function layoutFor(state: EditorState, path: string): Embedded | null {
  const code = state.facet(embeddedCode)
  const here = code(state, state.selection.main.head)
  if (here?.path === path) return here
  for (const block of codeBlocksIn(state)) {
    if (!block.language || block.codeLine > state.doc.lines) continue
    const layout = code(state, state.doc.line(block.codeLine).from)
    if (layout?.path === path) return layout
  }
  return null
}

/**
 * Sends all the code of an editor to its servers: the code at the cursor,
 * and in a note the code blocks of each language.
 */
export function connectAll(view: EditorView): boolean {
  const { state } = view
  /** The hidden files the editor's code goes to now. */
  const found = new Set<string>()
  const head = state.selection.main.head
  const here = state.facet(embeddedCode)(state, head)
  if (here) {
    found.add(here.path)
    connectEmbedded(state, head, view)
  }
  for (const block of codeBlocksIn(state)) {
    if (!block.language || block.codeLine > state.doc.lines) continue
    const pos = state.doc.line(block.codeLine).from
    const embedded = state.facet(embeddedCode)(state, pos)
    if (!embedded || found.has(embedded.path)) continue
    found.add(embedded.path)
    connectEmbedded(state, pos, view)
  }
  // A file the editor no longer has code for, as when the last block of a language is gone, is no longer its.
  let dropped = false
  for (const [uri, layouts] of viewsOf) {
    const layout = layouts.get(view)
    if (!layout || found.has(layout.path)) continue
    layouts.delete(view)
    if (layouts.size === 0) release(uri)
    dropped = true
  }
  return dropped
}

// ---------------------------------------------------------- Rendering

/** A suggestion's signature or kind above its documentation, or null when the server says nothing. */
function infoNode(item: RawItem, language: ServerLanguage): Node | null {
  if (!item.detail && !item.documentation) return null
  const element = document.createElement('div')
  element.className = 'cm-lsp-documentation cm-lsp-completion-documentation'
  const documentation = item.documentation === undefined ? '' : documentationHtml(item.documentation, language)
  if (item.detail && !(typeof item.documentation === 'object' && item.documentation.value.includes(item.detail))) {
    const detail = document.createElement('pre')
    detail.className = 'cm-lsp-completion-detail'
    detail.textContent = item.detail
    element.appendChild(detail)
  }
  if (documentation) {
    const body = document.createElement('div')
    body.innerHTML = documentation
    element.appendChild(body)
  }
  return element
}

// ------------------------------------------------------------ Completion

interface LspRange {
  start: { line: number; character: number }
  end: { line: number; character: number }
}

interface RawItem {
  label: string
  kind?: number
  detail?: string
  documentation?: string | { kind: string; value: string }
  sortText?: string
  filterText?: string
  insertText?: string
  insertTextFormat?: number
  textEdit?: { newText: string; range?: LspRange }
  additionalTextEdits?: { range: { start: { line: number; character: number }; end: { line: number; character: number } }; newText: string }[]
}

/** What each kind of suggestion is to the editor, as `@codemirror/lsp-client` says. */
const KIND_TYPES: Record<number, string> = {
  1: 'text', 2: 'method', 3: 'function', 4: 'class', 5: 'property', 6: 'variable', 7: 'class', 8: 'interface',
  9: 'namespace', 10: 'property', 11: 'keyword', 12: 'constant', 13: 'constant', 14: 'keyword', 16: 'constant',
  20: 'constant', 21: 'constant', 22: 'class', 25: 'type'
}

/** LSP's snippet syntax in the editor's: `$1` as `${1}`, and no escapes. */
const toSnippet = (text: string): string => text.replace(/\\([$}\\])|\$(\d+)/g, (_match, escaped, field) => escaped || `\${${field}}`)

type Spec = { from: number; to: number; insert: string }

/** The other editors whose code goes to the same hidden file, as the other cells of a notebook, with their layouts. */
function otherEditors(embedded: Embedded, self: EditorView): [EditorView, Embedded][] {
  const found: [EditorView, Embedded][] = []
  for (const layouts of viewsOf.values()) {
    for (const [view, layout] of layouts) if (view !== self && layout.path === embedded.path) found.push([view, layout])
  }
  return found
}

/**
 * The changes a suggestion makes elsewhere, as its import, placed in the
 * editors. One the server makes where there is code, as adding a name to
 * an import in an earlier block or in another cell of a notebook, is made
 * there. A whole line the server adds where there is no code, as at the
 * top of the hidden file of a note, goes at the top of the code block or
 * cell instead. Anything else, as part of a line in a cell that is not
 * open, is left out rather than written where it would not be Python.
 */
function additionalEdits(embedded: Embedded, item: RawItem, from: number, self: EditorView): { here: Spec[]; elsewhere: Map<EditorView, Spec[]> } {
  const here: Spec[] = []
  const elsewhere = new Map<EditorView, Spec[]>()
  for (const edit of item.additionalTextEdits ?? []) {
    const { start: s0, end: e0 } = edit.range
    const start = embedded.fromServer(s0.line, s0.character)
    const end = embedded.fromServer(e0.line, e0.character)
    // Lines it adds keep the quote marks of the line they are on.
    if (start !== null && end !== null && end <= from) {
      here.push({ from: start, to: end, insert: edit.newText.replaceAll('\n', '\n' + embedded.prefixAt(start)) })
      continue
    }
    if (start !== null || end !== null) continue
    const other = otherEditors(embedded, self).find(([view, layout]) => {
      const at = layout.fromServer(s0.line, s0.character)
      const to = layout.fromServer(e0.line, e0.character)
      return at !== null && to !== null && to <= view.state.doc.length
    })
    if (other) {
      const [view, layout] = other
      const at = layout.fromServer(s0.line, s0.character)!
      const specs = elsewhere.get(view) ?? []
      specs.push({ from: at, to: layout.fromServer(e0.line, e0.character)!, insert: edit.newText.replaceAll('\n', '\n' + layout.prefixAt(at)) })
      elsewhere.set(view, specs)
      continue
    }
    const wholeLine = s0.line === e0.line && s0.character === 0 && e0.character === 0 && edit.newText.trim() !== '' && edit.newText.endsWith('\n')
    if (!wholeLine) continue
    const prefix = embedded.prefixAt(embedded.top)
    const lines = edit.newText.replace(/^\n+/, '').replace(/\n+$/, '').split('\n')
    here.push({ from: embedded.top, to: embedded.top, insert: lines.map((line) => prefix + line).join('\n') + '\n' })
  }
  return { here, elsewhere }
}

/** Makes the changes a suggestion makes in other editors, as the other cells of a notebook. */
function editElsewhere(elsewhere: Map<EditorView, Spec[]>): void {
  for (const [view, specs] of elsewhere) view.dispatch({ changes: specs, userEvent: 'input.complete' })
}

/** A snippet suggestion, with the changes it makes elsewhere, as its import, made after it. */
function snippetWithEdits(embedded: Embedded, item: RawItem, template: string): (view: EditorView, completion: Completion, from: number, to: number) => void {
  const insert = snippet(template)
  return (view, completion, from, to) => {
    const { here, elsewhere } = additionalEdits(embedded, item, from, view)
    insert(view, completion, from, to)
    if (here.length > 0) view.dispatch({ changes: here, userEvent: 'input.complete' })
    editElsewhere(elsewhere)
  }
}

/**
 * Takes a suggestion with the lines it adds elsewhere, as its import. An
 * import the server puts at the top of the hidden file, which in a note is
 * not code, goes at the top of the code block or cell instead.
 */
function applyWithEdits(embedded: Embedded, item: RawItem, text: string): (view: EditorView, completion: Completion, from: number, to: number) => void {
  return (view, completion, from, to) => {
    const { here, elsewhere } = additionalEdits(embedded, item, from, view)
    const changes = view.state.changes([{ from, to, insert: text }, ...here])
    view.dispatch({
      changes,
      selection: { anchor: changes.mapPos(to, 1) },
      annotations: pickedCompletion.of(completion),
      userEvent: 'input.complete',
      scrollIntoView: true
    })
    editElsewhere(elsewhere)
  }
}

/**
 * How a suggestion is written: `after` more characters after the cursor are
 * replaced as well, when the server's range for it goes past the cursor, as
 * for `print` taken at `pri|nt`.
 */
function writer(embedded: Embedded, item: RawItem, text: string, label: string, after: number): Completion['apply'] {
  const write: ((view: EditorView, completion: Completion, from: number, to: number) => void) | null =
    item.insertTextFormat === 2
      ? item.additionalTextEdits?.length
        ? snippetWithEdits(embedded, item, toSnippet(text))
        : snippet(toSnippet(text))
      : item.additionalTextEdits?.length
        ? applyWithEdits(embedded, item, text)
        : after > 0
          ? (view, completion, from, to) =>
              view.dispatch({ ...insertCompletionText(view.state, text, from, to), annotations: pickedCompletion.of(completion) })
          : null
  if (!write) return text !== label ? text : undefined
  if (after === 0) return write
  return (view, completion, from, to) => {
    const line = view.state.doc.lineAt(to)
    write(view, completion, from, Math.min(line.to, to + after))
  }
}

function optionOf(client: LSPClient, item: RawItem, resolves: boolean, embedded: Embedded, after: number): Completion {
  const text = item.textEdit?.newText ?? item.insertText ?? item.label
  const label = item.filterText || item.label
  const option: Completion & { sortText?: string } = {
    label,
    displayLabel: item.label.replace(/^[\s•]+/, ''),
    type: item.kind ? KIND_TYPES[item.kind] : undefined
  }
  if (item.detail) option.detail = item.detail
  if (item.sortText) option.sortText = item.sortText
  const apply = writer(embedded, item, text, label, after)
  if (apply !== undefined) option.apply = apply
  option.info = resolves
    ? async () => {
        try {
          return infoNode(await client.request<RawItem, RawItem>('completionItem/resolve', item), embedded.language)
        } catch {
          return infoNode(item, embedded.language)
        }
      }
    : () => infoNode(item, embedded.language)
  return option
}

/** The server's suggestions for code that is not a file of its own; null when it has no server yet or fails. */
export async function embeddedSuggestions(context: CompletionContext): Promise<CompletionResult | null> {
  const connected = connectEmbedded(context.state, context.pos, context.view)
  if (!connected) return null
  const { client, embedded, uri } = connected
  const position = embedded.toServer(context.pos)
  if (!position) return null
  const from = context.matchBefore(/[\w$]*/)?.from ?? context.pos
  const before = context.state.sliceDoc(from - 1, from)
  const triggers = (client.serverCapabilities?.completionProvider?.triggerCharacters ?? []) as string[]
  const triggered = from === context.pos && triggers.includes(before)
  // Nothing typed and no `.` before: only when asked for, as with Ctrl+Space.
  if (from === context.pos && !triggered && !context.explicit) return null
  try {
    const result = await client.request<object, RawItem[] | { items: RawItem[]; isIncomplete?: boolean } | null>('textDocument/completion', {
      textDocument: { uri },
      position,
      context: triggered ? { triggerKind: 2, triggerCharacter: before } : { triggerKind: 1 }
    })
    if (!result) return null
    const items = Array.isArray(result) ? result : result.items
    const resolves = Boolean((client.serverCapabilities?.completionProvider as { resolveProvider?: boolean } | undefined)?.resolveProvider)
    /** How far past the cursor the server's range for a suggestion goes. */
    const after = (item: RawItem): number => {
      // Of an insert-or-replace edit, the part up to the cursor, as VS Code takes by default.
      const range = item.textEdit?.range
      if (!range || range.end.line !== position.line) return 0
      return Math.max(0, range.end.character - position.character)
    }
    const options = items.map((item) => optionOf(client, item, resolves, embedded, after(item)))
    // A list the server says is incomplete has no `validFor`, so that it is asked for again as typing goes on.
    const incomplete = !Array.isArray(result) && result.isIncomplete === true
    return incomplete ? { from, options } : { from, options, validFor: /^[\w$]*$/ }
  } catch {
    return null
  }
}

