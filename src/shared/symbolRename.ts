import type { Tree } from '@lezer/common'
import { parser as java } from '@lezer/java'
import { javaTypeNodes } from './java'
import { baseName, isValidName, joinPath, parentDir, splitExtension } from './paths'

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
  documentChanges?: (TextDocumentEdit | {
    kind: string
    oldUri?: string
    newUri?: string
    options?: { overwrite?: boolean; ignoreIfExists?: boolean }
  })[]
}

export interface RenameFile {
  path: string
  renameTo?: string
  before: string
  after: string
  changes: { from: number; to: number; insert: string; line: number; text: string }[]
}

interface FileMove { from: string; to: string }

/** Only one sibling rename can accompany the text edits. Never create, delete or overwrite. */
export function renameEdits(result: RenameResult, root: string, realRoot?: string): {
  files: (TextDocumentEdit & { path: string })[]
  move?: FileMove
} | null {
  const relative = (uri: string) => renamePath(uri, root) ?? (realRoot ? renamePath(uri, realRoot) : null)
  const files: TextDocumentEdit[] = []
  let move: FileMove | undefined
  if (result.documentChanges && result.changes) return null
  if (result.documentChanges) {
    for (const change of result.documentChanges) {
      if ('kind' in change) {
        if (change.kind !== 'rename' || move || !change.oldUri || !change.newUri ||
            change.options?.overwrite || change.options?.ignoreIfExists) return null
        const from = relative(change.oldUri)
        const to = relative(change.newUri)
        if (!from || !to || from === to || parentDir(from) !== parentDir(to)) return null
        move = { from, to }
      } else {
        if (!change.textDocument || !Array.isArray(change.edits)) return null
        files.push(change)
      }
    }
  } else {
    for (const [uri, edits] of Object.entries(result.changes ?? {})) files.push({ textDocument: { uri }, edits })
  }
  // clangd can send the same edits twice for a symlinked workspace
  // (for example /var and /private/var on macOS). Only collapse identical
  // aliases in the unordered changes map, never ordered documentChanges.
  const unique = new Map<string, TextDocumentEdit & { path: string }>()
  for (const file of files) {
    const uri = file.textDocument.uri
    const path = relative(uri)
    if (!path) return null
    const existing = unique.get(path)
    if (existing) {
      if (!result.changes || !realRoot ||
          !!renamePath(existing.textDocument.uri, root) === !!renamePath(uri, root) ||
          JSON.stringify(existing.edits) !== JSON.stringify(file.edits)) return null
      continue
    }
    unique.set(path, { ...file, path })
  }
  return unique.size ? { files: [...unique.values()], move } : null
}

/**
 * JDT LS may supply only text edits, or refuse a collision before it gives
 * us a preview. Look for a change to the exact top-level declaration, never a
 * similarly named field, nested type, comment or use in a different file.
 */
export function javaRenameTarget(path: string, text: string, edits: readonly { from: number; to: number }[], oldName: string, name: string): string | undefined {
  if (!/\.java$/i.test(path)) return
  const { stem, extension } = splitExtension(baseName(path))
  for (let node = java.parse(text).topNode.firstChild; node; node = node.nextSibling) {
    if (!javaTypeNodes.has(node.name)) continue
    const type = node.getChild('Definition')
    if (!type || text.slice(type.from, type.to) !== oldName) continue
    if (stem !== oldName && !node.getChild('Modifiers')?.getChild('public')) continue
    if (edits.some((edit) => edit.from === type.from && edit.to === type.to)) {
      const target = joinPath(parentDir(path), name + extension)
      if (target !== path) return target
    }
  }
}

/**
 * For Python and native sources the filename is a convention. Offer an
 * explicit choice only for a matching definition in the active file.
 * Use the editor's tree so this does not require loading another parser.
 */
export function optionalRenameTarget(file: RenameFile, tree: Tree, oldName: string, name: string): string | undefined {
  const { stem, extension } = splitExtension(baseName(file.path))
  if (stem !== oldName || /\.java$/i.test(file.path) || !isValidName(name + extension)) return
  for (const edit of file.changes) {
    const id = tree.resolveInner(edit.from, 1)
    if (id.from !== edit.from || id.to !== edit.to) continue
    let declaration = id.parent
    if (id.name === 'VariableName') {
      if (declaration?.name !== 'ClassDefinition' && declaration?.name !== 'FunctionDefinition') continue
    } else if (id.name === 'TypeIdentifier') {
      if (!declaration || !['StructSpecifier', 'ClassSpecifier', 'EnumSpecifier'].includes(declaration.name)) continue
    } else if (id.name === 'Identifier' && declaration?.name === 'FunctionDeclarator') {
      declaration = declaration.parent
      if (declaration?.name !== 'FunctionDefinition') continue
    } else continue
    let scope = declaration.parent
    if (scope?.name === 'DecoratedStatement' || scope?.name === 'TemplateDeclaration') scope = scope.parent
    while (scope?.name === 'CompoundStatement' && scope.parent?.name === 'NamespaceDefinition') scope = scope.parent.parent
    if (scope?.type.isTop) return joinPath(parentDir(file.path), name + extension)
  }
}

/** A server-supplied move must match the actual symbol edit and preserve the extension. */
export function withFileRename(files: RenameFile[], move: FileMove | undefined, oldName: string, name: string): RenameFile[] | null {
  let planned: FileMove | undefined
  for (const file of files) {
    let to = javaRenameTarget(file.path, file.before, file.changes, oldName, name)
    if (move?.from === file.path && !/\.java$/i.test(file.path)) {
      const { stem, extension } = splitExtension(baseName(file.path))
      if (stem === oldName) to = joinPath(parentDir(file.path), name + extension)
    }
    if (!to) continue
    if (planned || !isValidName(baseName(to)) || files.some((other) => other.path === to)) return null
    planned = { from: file.path, to }
  }
  if (move && (move.from !== planned?.from || move.to !== planned.to)) return null
  return files.map((file) => file.path === planned?.from ? { ...file, renameTo: planned.to } : file)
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
