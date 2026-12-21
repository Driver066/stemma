import { parser } from '@lezer/java'
import { javaSource, javaTypeNodes } from './java'

export interface JavaBlock { code: string; line: number }
export interface JavaUnit {
  file: string
  text: string
  wrapped: boolean
  /** For each generated line, its one-based line and zero-based column in the note or draft. */
  origins: ({ line: number; column: number } | null)[]
}

/** Only include earlier, unambiguous helper declarations actually used by this program.
 * Keep public classes from other programs and executable statements out of this run. */
export function javaHelpers(code: string, previous: JavaBlock[]): JavaBlock[] {
  const own = javaSource(code)
  const definitions = new Map<string, JavaBlock | null>()
  for (const block of previous) {
    const info = javaSource(block.code)
    if (info.entries.length || !info.types.length || info.packageName !== own.packageName) continue
    let safe = true
    for (let node = parser.parse(block.code).topNode.firstChild; node; node = node.nextSibling) {
      if (!javaTypeNodes.has(node.name) && !/^(PackageDeclaration|ImportDeclaration|LineComment|BlockComment)$/.test(node.name)) safe = false
    }
    if (safe) for (const name of info.types) definitions.set(name, definitions.has(name) || own.types.includes(name) ? null : block)
  }
  const used = new Set<JavaBlock>()
  const visit = (text: string) => {
    const words: string[] = []
    parser.parse(text).iterate({ enter(node) {
      if (node.name === 'Identifier' || node.name === 'TypeName') words.push(text.slice(node.from, node.to))
    } })
    for (const word of words) {
      const block = definitions.get(word)
      if (!block || used.has(block)) continue
      used.add(block)
      visit(block.code)
    }
  }
  visit(code)
  return [...used]
}

/** Files retain ordinary Java rules. Notes and drafts may instead contain a method body. */
export function javaSnippet(code: string, first = 1, helpers: JavaBlock[] = [], draft = false): JavaUnit {
  const info = javaSource(code)
  const name = info.publicType ?? info.entries[0] ?? info.types[0] ?? (draft ? 'StemmaDraft' : 'StemmaBlock')
  const lines: string[] = []
  const origins: JavaUnit['origins'] = []
  const add = (text: string, line?: number, column = 0) => {
    lines.push(text)
    origins.push(line === undefined ? null : { line, column })
  }
  const append = (text: string, line: number, column = 0) => {
    text.split('\n').forEach((value, i) => add(value, line + i, i === 0 ? column : 0))
  }
  let split = 0
  for (let node = parser.parse(code).topNode.firstChild; node; node = node.nextSibling) {
    if (node.name === 'ImportDeclaration' || node.name === 'PackageDeclaration') split = node.to
    else if (!node.name.endsWith('Comment')) break
  }
  // Parse an implicit class after the imports. Text blocks and comments cannot declare a method.
  const wrapped = !info.types.length && !javaSource('class StemmaImplicit {\n' + code.slice(split) + '\n}').entries.length
  if (split && (wrapped || helpers.length)) {
    const newline = /^[ \t]*\n/.exec(code.slice(split))
    if (newline) split += newline[0].length
    append(code.slice(0, split).replace(/\n$/, ''), first)
  } else split = 0
  const bodies: JavaBlock[] = []
  for (const helper of helpers) {
    let body = helper.code.replace(/\n$/, '')
    for (let node = parser.parse(body).topNode.firstChild; node; node = node.nextSibling) {
      if (node.name === 'ImportDeclaration') add(body.slice(node.from, node.to).replace(/\s+/g, ' '), helper.line + body.slice(0, node.from).split('\n').length - 1)
      // One public type per file. Blank modifiers without moving the rest of the line.
      const omit = javaTypeNodes.has(node.name) ? node.getChild('Modifiers')?.getChild('public') :
        node.name === 'ImportDeclaration' || node.name === 'PackageDeclaration' ? node : null
      if (omit) body = body.slice(0, omit.from) + body.slice(omit.from, omit.to).replace(/[^\n]/g, ' ') + body.slice(omit.to)
    }
    bodies.push({ ...helper, code: body })
  }
  if (wrapped) {
    add('public class ' + name + ' {')
    add('    public static void main(String[] args) throws Exception {')
  }
  const header = code.slice(0, split).split('\n')
  append(code.slice(split), first + header.length - 1, header.at(-1)!.length)
  if (wrapped) {
    add('    }')
    add('}')
  }
  for (const block of bodies) append(block.code, block.line)
  return { file: name + '.java', text: lines.join('\n'), wrapped, origins }
}

export function javaSnippetPath(owner: string, first: number, file: string): string {
  const at = owner.lastIndexOf('/') + 1
  return owner.slice(0, at) + '.' + owner.slice(at) + '.stemma-java-' + first + '/' + file
}

/** Strip only the synthetic class and method after formatting. */
export function unwrapJava(text: string): string | null {
  const lines = text.trimEnd().split('\n')
  const start = lines.findIndex((line) => /^\s*public class Stemma(?:Block|Draft)\s*\{/.test(line))
  const main = lines.findIndex((line) => /public static void main\(String\[\] args\) throws Exception\s*\{/.test(line))
  if (start < 0 || main <= start || !lines.slice(-2).every((line) => line.trim() === '}')) return null
  return [...lines.slice(0, start), ...lines.slice(main + 1, -2).map((line) => line.replace(/^(?: {8}|\t\t)/, ''))].join('\n')
}
