/**
 * The user's own math commands, written once in the settings as in a LaTeX
 * preamble:
 *
 *     \newcommand{\R}{\mathbb{R}}
 *     \newcommand{\abs}[1]{\left\lvert #1 \right\rvert}
 *     \DeclareMathOperator{\Hom}{Hom}
 *     \DeclareMathOperator*{\argmax}{arg\,max}
 *
 * KaTeX typesets them, the step check and the other readers of math see
 * what they stand for, and an export to LaTeX writes them in its preamble.
 */

export interface MathMacro {
  /** The command, as `\R`. */
  name: string
  /** How many arguments it takes, from 0 to 9. */
  params: number
  /** What it stands for, with `#1` to `#9` for its arguments. */
  body: string
}

export interface MathMacros {
  macros: MathMacro[]
  /** What could not be read, as the text written, for the settings to show. */
  errors: string[]
}

const NAME = /^\\[a-zA-Z]+$/

/** Reads a brace group that starts at `at`, or null: its text inside, and the index after it. */
function group(text: string, at: number): { inside: string; end: number } | null {
  if (text[at] !== '{') return null
  let depth = 0
  for (let index = at; index < text.length; index++) {
    const char = text[index]
    if (char === '\\') {
      index++
      continue
    }
    if (char === '{') depth++
    else if (char === '}' && --depth === 0) return { inside: text.slice(at + 1, index), end: index + 1 }
  }
  return null
}

function skipSpace(text: string, at: number): number {
  while (at < text.length && /\s/.test(text[at])) at++
  return at
}

/** A command name, braced as `{\R}` or bare as `\R`, at `at`. */
function commandName(text: string, at: number): { name: string; end: number } | null {
  at = skipSpace(text, at)
  const braced = group(text, at)
  if (braced) {
    const name = braced.inside.trim()
    return NAME.test(name) ? { name, end: braced.end } : null
  }
  const bare = /^\\[a-zA-Z]+/.exec(text.slice(at))
  return bare ? { name: bare[0], end: at + bare[0].length } : null
}

/** Text without `%` comments. */
function withoutComments(text: string): string {
  return text.replace(/(?<!\\)%.*$/gm, '')
}

/** Reads the definitions written in the settings. Later definitions of a name win. */
export function parseMathMacros(text: string): MathMacros {
  const source = withoutComments(text)
  const found = new Map<string, MathMacro>()
  const errors: string[] = []
  const DEFINITION = /\\(newcommand|renewcommand|providecommand|DeclareMathOperator|def)(\*?)/g
  let last = 0
  for (let match = DEFINITION.exec(source); match; match = DEFINITION.exec(source)) {
    const between = source.slice(last, match.index).trim()
    if (between) errors.push(between)
    const start = match.index
    const kind = match[1]
    let at = match.index + match[0].length
    const fail = (): void => {
      // What is left of the line could not be read.
      const end = source.indexOf('\n', start)
      errors.push(source.slice(start, end === -1 ? undefined : end).trim())
      last = end === -1 ? source.length : end
      DEFINITION.lastIndex = last
    }
    const named = commandName(source, at)
    if (!named) {
      fail()
      continue
    }
    at = named.end
    let params = 0
    if (kind !== 'DeclareMathOperator' && kind !== 'def') {
      at = skipSpace(source, at)
      const count = /^\[\s*(\d)\s*\]/.exec(source.slice(at))
      if (count) {
        params = Number(count[1])
        at += count[0].length
        // A default for the first argument, as `[2][0]`, is not something KaTeX knows.
        if (/^\s*\[/.test(source.slice(at))) {
          fail()
          continue
        }
      }
    }
    at = skipSpace(source, at)
    const body = group(source, at)
    if (!body) {
      fail()
      continue
    }
    let definition = body.inside.trim()
    if (kind === 'DeclareMathOperator') definition = `\\operatorname${match[2]}{${definition}}`
    // `\providecommand` gives way to a definition already made.
    if (!(kind === 'providecommand' && found.has(named.name))) {
      found.set(named.name, { name: named.name, params, body: definition })
    }
    last = body.end
    DEFINITION.lastIndex = last
  }
  const rest = source.slice(last).trim()
  if (rest) errors.push(rest)
  return { macros: [...found.values()], errors }
}

/** The definitions as KaTeX takes them, in a new object each time, since KaTeX adds to it. */
export function katexMacros(macros: readonly MathMacro[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const macro of macros) out[macro.name] = macro.body
  return out
}

/**
 * The definitions as lines of a LaTeX preamble. Each is made with
 * `\renewcommand` after an empty `\providecommand`, so that one LaTeX
 * already has, as `\Re`, is made over rather than an error; operators too,
 * as `\operatorname{Hom}`, which amsmath gives.
 */
export function preambleLines(macros: readonly MathMacro[]): string {
  return macros
    .map((macro) => {
      return `\\providecommand{${macro.name}}{}\n\\renewcommand{${macro.name}}${macro.params > 0 ? `[${macro.params}]` : ''}{${macro.body}}`
    })
    .join('\n')
}

// ------------------------------------------------------------ The definitions in use

let active = new Map<string, MathMacro>()
let activeText = ''
let version = 0

/** Makes the definitions in `text` the ones that math is read with. */
export function setMathMacros(text: string): void {
  if (text === activeText) return
  activeText = text
  active = new Map(parseMathMacros(text).macros.map((macro) => [macro.name, macro]))
  version++
}

/** The definitions in use. */
export function activeMacros(): MathMacro[] {
  return [...active.values()]
}

/** Changes each time the definitions in use change, for caches of what math was read as. */
export function macrosVersion(): number {
  return version
}

/** An argument of a command at `at`: a brace group, or one command or character. */
function argument(text: string, at: number): { text: string; end: number } | null {
  at = skipSpace(text, at)
  if (at >= text.length) return null
  const braced = group(text, at)
  if (braced) return { text: braced.inside, end: braced.end }
  if (text[at] === '}') return null
  const command = /^\\(?:[a-zA-Z]+|.)/s.exec(text.slice(at))
  const one = command ? command[0] : String.fromCodePoint(text.codePointAt(at) as number)
  return { text: one, end: at + one.length }
}

const MAX_ROUNDS = 10
const MAX_LENGTH = 100_000

/**
 * The math with the commands in use written out, as `\Hom(V, W)` for
 * `\operatorname{Hom}(V, W)`. Math with none of them comes back as it is.
 */
export function expandMacros(latex: string, macros: ReadonlyMap<string, MathMacro> = active): string {
  if (macros.size === 0 || !latex.includes('\\')) return latex
  let text = latex
  for (let round = 0; round < MAX_ROUNDS; round++) {
    let changed = false
    let out = ''
    let index = 0
    const COMMAND = /\\(?:[a-zA-Z]+|.)/gs
    for (let match = COMMAND.exec(text); match; match = COMMAND.exec(text)) {
      const macro = macros.get(match[0])
      if (!macro) continue
      let end = match.index + match[0].length
      const args: string[] = []
      for (let n = 0; n < macro.params; n++) {
        const arg = argument(text, end)
        if (!arg) break
        args.push(arg.text)
        end = arg.end
      }
      if (args.length < macro.params) continue
      // An argument keeps its own tokens: `\sin#1` of `x` is `\sin x`, not `\sinx`.
      const body = macro.body.replace(/#(\d)/g, (written: string, digit: string, offset: number) => {
        const arg = args[Number(digit) - 1] ?? ''
        const before = /\\[a-zA-Z]+$/.test(macro.body.slice(0, offset)) && /^[a-zA-Z]/.test(arg) ? ' ' : ''
        const after = /\\[a-zA-Z]+$/.test(arg) && /^[a-zA-Z]/.test(macro.body.slice(offset + written.length)) ? ' ' : ''
        return before + arg + after
      })
      // A space keeps `\R x` from running together as `\mathbb{R}x`, which reads the same anyway.
      out += text.slice(index, match.index) + (/[a-zA-Z]$/.test(body) && /^[a-zA-Z]/.test(text.slice(end)) ? `${body} ` : body)
      index = end
      COMMAND.lastIndex = end
      changed = true
    }
    if (!changed) return text
    text = out + text.slice(index)
    if (text.length > MAX_LENGTH) return latex
  }
  return text
}
