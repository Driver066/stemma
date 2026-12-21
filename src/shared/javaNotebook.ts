import { parser } from '@lezer/java'
import { javaTypeNodes } from './java'

interface Cell { index: number; source: string }
interface Line { cell: number; line: number; prefix: number; text: string }

/** Mirror the JShell startup imports for JDT. This file is only for editing.
 * Execution always receives exactly the selected cell, in execution order. */
const startup = ['io', 'math', 'net', 'nio.file', 'util', 'util.concurrent', 'util.function', 'util.prefs', 'util.regex', 'util.stream']
const header = 'class StemmaNotebook {'

export function javaNotebook(cells: Cell[]): { text: string; origins: (Line | null)[] } {
  const imports: Line[] = []
  const members: Line[] = []
  const statements: Line[] = []
  for (const { index: cell, source } of cells) {
    const lines: Line[] = source.split('\n').map((text, index) => ({ cell, line: index + 1, text, prefix: 0 }))
    const ends: number[] = []
    let offset = 0
    for (const line of lines) {
      offset += line.text.length + 1
      ends.push(offset)
    }
    const lineAt = (pos: number): number => {
      let lo = 0
      let hi = ends.length - 1
      while (lo < hi) {
        const m = (lo + hi) >> 1
        if (ends[m] <= pos) lo = m + 1
        else hi = m
      }
      return lo
    }
    const groups = lines.map(() => statements)
    // JShell accepts free-standing methods. Parse in a class to find their whole bodies.
    const prefix = header + '\n'
    const body = parser.parse(prefix + source + '\n}').topNode.firstChild?.getChild('ClassBody')
    for (let member = body?.firstChild; member; member = member.nextSibling) {
      if (member.name !== 'MethodDeclaration' && !javaTypeNodes.has(member.name)) continue
      if (!member.getChild('Definition')) continue
      const first = lineAt(member.from - prefix.length)
      const last = lineAt(member.to - prefix.length - 1)
      groups.fill(members, first, last + 1)
    }
    for (let node = parser.parse(source).topNode.firstChild; node; node = node.nextSibling) {
      const first = lineAt(node.from)
      const last = lineAt(node.to - 1)
      if (groups[first] === members) continue
      if (node.name === 'ImportDeclaration') groups.fill(imports, first, last + 1)
      // Typed variables are also visible inside methods. Inferred locals remain in run().
      if (node.name === 'LocalVariableDeclaration' && !node.getChild('var') && node.getChild(';')) {
        groups.fill(members, first, last + 1)
      }
      if (node.name !== 'ExpressionStatement' && node.name !== 'LocalVariableDeclaration') continue
      if (node.name === 'ExpressionStatement' && !/^(AssignmentExpression|UpdateExpression|MethodInvocation|ObjectCreationExpression)$/.test(node.firstChild?.name ?? '')) {
        const start = lines[first]
        if (!start.prefix && !source.slice(first ? ends[first - 1] : 0, node.from).trim()) {
          const result = 'Object stemmaResult' + cell + '_' + first + ' = '
          start.prefix = result.length
          start.text = result + start.text
        }
      }
      if (!node.getChild(';') && !source.slice(node.to).trim() && lines[last].text.trim()) lines[last].text += ';'
    }
    lines.forEach((line, i) => groups[i].push(line))
  }
  const layout: (string | Line)[] = [
    ...imports, ...startup.map((pkg) => 'import java.' + pkg + '.*;'), header, ...members,
    'void stemmaRun() throws Exception {', ...statements, '}', '}'
  ]
  return {
    text: layout.map((line) => typeof line === 'string' ? line : line.text).join('\n'),
    origins: layout.map((line) => typeof line === 'string' ? null : line)
  }
}
