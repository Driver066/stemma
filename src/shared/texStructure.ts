/** Structural TeX commands shared by the outline and the source editor.
 * The stream highlighter stops at the viewport, while a folding range can
 * end hundreds of pages away. Only visit commands, never expand macros. */
const levels: Record<string, number> = {
  part: 1, chapter: 2, section: 3, subsection: 4, subsubsection: 5, paragraph: 6, subparagraph: 7
}

export const literalEnvironment = /^(verbatim|Verbatim|lstlisting|minted|comment)\*?$/
type TexMark = { line: number; text: string; end: number } & (
  | { kind: 'section'; level: number }
  | { kind: 'begin' | 'end' | 'macro' | 'comment' }
)

function titleAt(source: string, from: number): string {
  const argument = /^\*?\s*(?:\[[^\]]*\]\s*)?\{/.exec(source.slice(from, from + 512))
  if (!argument) return ''
  const start = from + argument[0].length
  let depth = 1
  let end = start
  for (; end < source.length; end++) {
    const ch = source[end]
    if (ch === '\\') end++
    else if (ch === '%' || ch === '\n') break
    else if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (!depth) break
    }
  }
  return source.slice(start, end).trim()
}

export function* texStructure(source: string): Generator<TexMark> {
  // Always consume a control symbol as a pair, including \\ and \%.
  const commands = /%[^\n]*|\\([a-zA-Z@]+|[^\n])/g
  let line = 1
  let start = 0
  let newline = source.indexOf('\n')
  for (let match = commands.exec(source); match; match = commands.exec(source)) {
    while (newline !== -1 && newline < match.index) {
      start = newline + 1
      newline = source.indexOf('\n', start)
      line++
    }
    const name = match[1]
    const end = commands.lastIndex
    if (!name) {
      const text = match[0].slice(0, 160).replace(/^%+\s*/, '')
      if (text && !source.slice(start, match.index).trim()) yield { kind: 'comment', text, line, end }
    } else if (name === 'verb') {
      const delimiter = end + Number(source[end] === '*')
      const limit = newline < 0 ? source.length : newline
      const close = source.slice(delimiter + 1, limit).indexOf(source[delimiter])
      commands.lastIndex = close < 0 ? limit : delimiter + close + 2
    } else if (Object.hasOwn(levels, name)) {
      const text = titleAt(source, end)
      if (text) yield { kind: 'section', level: levels[name], text, line, end }
    } else if (name === '[' || name === ']') {
      yield { kind: name === '[' ? 'begin' : 'end', text: '\\[ … \\]', line, end }
    } else if (name === 'begin' || name === 'end') {
      const arg = /^\s*\{\s*([^\s{}%\\]+)\s*\}/.exec(source.slice(end, end + 128))
      if (!arg) continue
      const text = arg[1]
      commands.lastIndex += arg[0].length
      yield { kind: name, text, line, end: commands.lastIndex }
      if (name === 'begin' && literalEnvironment.test(text)) {
        const close = source.indexOf('\\end{' + text + '}', commands.lastIndex)
        if (close < 0) break
        commands.lastIndex = close
      }
    } else if (/^(?:(?:re)?newcommand|providecommand|(?:re)?newenvironment|DeclareMathOperator|def)$/.test(name)) {
      const macro = /^\*?\s*\{?\s*(\\?[\w@*-]+)/.exec(source.slice(end, end + 100))
      if (macro) yield { kind: 'macro', text: macro[1], line, end }
    }
  }
}
