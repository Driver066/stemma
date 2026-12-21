import type { DocsEntry } from './docs'
import { parser } from '@lezer/java'

interface Row { l: string; m?: string; p?: string; c?: string; u?: string }
const valid = (name: string) => /^[\p{ID_Start}_$][\p{ID_Continue}$]*(?:\.[\p{ID_Start}_$][\p{ID_Continue}$]*)*$/u.test(name)

/** Javadoc's .js indexes are data assignments. Never run code from a documentation archive. */
function rows(text: string, name: string): Row[] {
  const match = /^\s*(?:var\s+)?(\w+)SearchIndex\s*=\s*(\[[\s\S]*\])\s*;?\s*(?:updateSearchResults\(\);?)?\s*$/.exec(text)
  if (match?.[1] !== name) return []
  const data = JSON.parse(match[2]) as unknown
  if (!Array.isArray(data)) return []
  return data.filter((row) => row && typeof row.l === 'string' && ['m', 'c', 'p', 'u'].every((key) => row[key] === undefined || typeof row[key] === 'string'))
}

export function javaDocEntries(files: { module: string; package: string; type: string; member: string }): DocsEntry[] {
  const result: DocsEntry[] = []
  const modules = new Map<string, string>()
  const paths = new Map<string, string>()
  for (const { l } of rows(files.module, 'module')) {
    if (valid(l)) result.push({ name: l, kind: 'module', path: l + '/module-summary.html' })
  }
  const directory = (pkg: string, module?: string) => {
    const prefix = module || modules.get(pkg)
    if (prefix && !valid(prefix)) return null
    if (pkg && !valid(pkg)) return null
    return (prefix ? prefix + '/' : '') + (pkg ? pkg.replaceAll('.', '/') + '/' : '')
  }
  for (const { l, m } of rows(files.package, 'package')) {
    if (m) modules.set(l, m)
    const dir = directory(l, m)
    if (dir !== null && valid(l)) result.push({ name: l, kind: 'package', path: dir + 'package-summary.html' })
  }
  for (const row of rows(files.type, 'type')) {
    const pkg = row.p === '<Unnamed>' ? '' : row.p ?? ''
    const dir = directory(pkg, row.m)
    if (dir === null || !valid(row.l)) continue
    const name = [pkg, row.l].filter(Boolean).join('.')
    const path = dir + row.l + '.html'
    paths.set(name, path)
    result.push({ name, path, kind: 'type' })
  }
  for (const row of rows(files.member, 'member')) {
    const name = [row.p === '<Unnamed>' ? '' : row.p, row.c].filter(Boolean).join('.')
    const path = paths.get(name)
    const anchor = row.u || row.l.replace(/\s+/g, '')
    if (!path || !row.l || /[#/\\\u0000-\u001f]/.test(anchor)) continue
    result.push({ name: name + '.' + row.l, kind: row.l.includes('(') ? 'method' : 'field', path: path + '#' + anchor })
  }
  return result
}

/** Resolve a simple local or parameter without guessing among several different receiver types. */
export function javaLookup(word: string, code: string): string {
  const parts = word.replace(/\.$/, '').split('.')
  const member = parts.at(-1)!
  if (word.startsWith('System.out.') || word.startsWith('System.err.')) return 'PrintStream.' + member
  if (parts.length < 2 || /^[A-Z]/.test(parts[0]) || /^(?:java|javax)\./.test(word)) return word
  const types = new Set<string>()
  parser.parse(code).iterate({ enter(node) {
    if (node.name !== 'Definition' || code.slice(node.from, node.to) !== parts.at(-2)) return
    const declarator = node.node.parent
    const declaration = declarator?.name === 'VariableDeclarator' ? declarator.parent : declarator
    if (!declaration || !['FormalParameter', 'LocalVariableDeclaration', 'FieldDeclaration'].includes(declaration.name)) return
    const type = declaration.getChild('GenericType') ?? declaration.getChild('ScopedTypeName') ?? declaration.getChild('TypeName')
    if (!type) return
    const name = code.slice(type.from, type.to).split('<')[0]
    if (name !== 'var') types.add(name)
  } })
  return types.size === 1 ? [...types][0] + '.' + member : member
}
