import { isValidName } from './paths'

interface Position { line: number; character: number }
export interface SymbolEdit {
  range: { start: Position; end: Position }
  newText: string
}
interface TextDocumentEdit {
  textDocument: { uri: string; version?: number | null }
  edits: SymbolEdit[]
}
export interface RenameResult {
  changes?: Record<string, SymbolEdit[]>
  documentChanges?: (TextDocumentEdit | { kind: string })[]
}

export interface RenameFile {
  path: string
  before: string
  after: string
  changes: { from: number; to: number; insert: string; line: number; text: string }[]
}

/** A rename may replace identifiers only. Refuse resource operations and unsafe paths. */
export function renameEdits(result: RenameResult): TextDocumentEdit[] | null {
  const files: TextDocumentEdit[] = []
  if (result.documentChanges && result.changes) return null
  if (result.documentChanges) {
    for (const change of result.documentChanges) {
      if ('kind' in change || !change.textDocument || !Array.isArray(change.edits)) return null
      files.push(change)
    }
  } else {
    for (const [uri, edits] of Object.entries(result.changes ?? {})) files.push({ textDocument: { uri }, edits })
  }
  return files.length ? files : null
}

export function renamePath(uri: string, root: string): string | null {
  if (!uri.startsWith('file:///') || /[?#]/.test(uri)) return null
  let path: string
  try { path = decodeURIComponent(uri.slice(7)) } catch { return null }
  if (/^\/[A-Za-z]:\//.test(path)) path = path.slice(1)
  const base = root.replace(/\\/g, '/').replace(/\/+$/, '') + '/'
  const prefix = path.slice(0, base.length)
  if (/^[A-Za-z]:/.test(base) ? prefix.toLowerCase() !== base.toLowerCase() : prefix !== base) return null
  const relative = path.slice(base.length)
  if (!relative.split('/').every(isValidName) || !/\.(?:py|pyi|pyw|java|c|cc|cpp|cxx|h|hh|hpp|hxx|ino|cu)$/i.test(relative)) return null
  return relative
}

/** LSP columns are UTF-16 offsets. Retain the actual line endings on disk. */
export function planRename(path: string, before: string, edits: SymbolEdit[], oldName: string, name: string): RenameFile | null {
  if (!oldName || !name || oldName === name || !edits.length) return null
  const lines = before.split(/\r\n?|\n/)
  const starts = [0]
  for (const end of before.matchAll(/\r\n?|\n/g)) starts.push(end.index + end[0].length)
  const changes: RenameFile['changes'] = []
  for (const { range: { start, end }, newText } of edits) {
    const valid = (p: Position) => Number.isInteger(p.line) && Number.isInteger(p.character) &&
      p.character >= 0 && lines[p.line] != null && p.character <= lines[p.line].length
    if (!valid(start) || !valid(end) || start.line > end.line || typeof newText !== 'string') return null
    // JDT LS can return one multi-line edit spanning several occurrences.
    // Accept only exact identifier substitutions. Preserve intervening code,
    // comments with the old spelling and the original line endings.
    const replacement = newText.split(/\r\n?|\n/)
    if (replacement.length !== end.line - start.line + 1) return null
    const count = changes.length
    for (let i = start.line; i <= end.line; i++) {
      const text = lines[i]
      const from = i === start.line ? start.character : 0
      const to = i === end.line ? end.character : text.length
      const next = replacement[i - start.line]
      let previous = from
      let cursor = 0
      for (const token of text.matchAll(/[$_\p{ID_Start}][$\p{ID_Continue}]*/gu)) {
        const column = token.index
        if (column < from || column + token[0].length > to || token[0] !== oldName) continue
        const gap = text.slice(previous, column)
        if (!next.startsWith(gap, cursor)) return null
        cursor += gap.length
        previous = column + oldName.length
        const matches = (value: string) => next.startsWith(value, cursor) &&
          !/^[$\p{ID_Continue}]/u.test(next.slice(cursor + value.length))
        if (matches(oldName)) cursor += oldName.length
        else if (matches(name)) {
          const offset = starts[i] + column
          changes.push({ from: offset, to: offset + oldName.length, insert: name, line: i + 1, text })
          cursor += name.length
        } else return null
      }
      if (text.slice(previous, to) !== next.slice(cursor)) return null
    }
    if (count === changes.length) return null
  }
  changes.sort((a, b) => a.from - b.from)
  let after = ''
  let offset = 0
  for (const change of changes) {
    if (change.from < offset) return null
    after += before.slice(offset, change.from) + name
    offset = change.to
  }
  return { path, before, after: after + before.slice(offset), changes }
}
