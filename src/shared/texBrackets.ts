/**
 * The brackets of a piece of TeX, as math in a note holds it, each paired
 * with the one that closes it and given its depth: for coloring nested
 * brackets by level and for showing which bracket the cursor's closes.
 *
 * Braces group in TeX, so they pair strictly: `{` only with `}`, and a
 * bracket left open inside braces is closed with them. Round and square
 * brackets pair with each other, so that a half-open interval such as
 * `[0, 1)` counts as a pair. `\{ \}`, `\langle \rangle`, `\lvert \rvert`,
 * `\lVert \rVert`, `\lfloor \rfloor` and `\lceil \rceil` pair by name.
 * An escaped character, such as `\(` or `\%`, is no bracket, and neither
 * is what a `%` comments out.
 */

export interface TexBracket {
  /** Offsets into the source. */
  from: number
  to: number
  open: boolean
  /** How many brackets around it are still open, counted from 0. */
  depth: number
  /** The index of the bracket it pairs with, or -1. */
  partner: number
  /** True for `{` and `}`, which TeX needs paired: one left alone is a mistake. */
  strict: boolean
}

/** What pairs with what: brackets of one family pair. */
type Family = 'brace' | 'round' | 'cbrace' | 'angle' | 'vert' | 'Vert' | 'floor' | 'ceil'

const OPEN_COMMANDS: Record<string, Family> = { langle: 'angle', lvert: 'vert', lVert: 'Vert', lfloor: 'floor', lceil: 'ceil' }
const CLOSE_COMMANDS: Record<string, Family> = { rangle: 'angle', rvert: 'vert', rVert: 'Vert', rfloor: 'floor', rceil: 'ceil' }

/** Longer sources are not read: a formula is far shorter. */
export const MAX_BRACKET_SOURCE = 50_000

export function texBrackets(source: string): TexBracket[] {
  const brackets: TexBracket[] = []
  // Open brackets, as indices into `brackets`, with their families.
  const stack: { index: number; family: Family }[] = []
  const end = Math.min(source.length, MAX_BRACKET_SOURCE)

  const open = (from: number, to: number, family: Family): void => {
    stack.push({ index: brackets.length, family })
    brackets.push({ from, to, open: true, depth: stack.length - 1, partner: -1, strict: family === 'brace' })
  }

  const close = (from: number, to: number, family: Family): void => {
    // The nearest open bracket of the family; others are not looked past a brace.
    let found = -1
    for (let at = stack.length - 1; at >= 0; at--) {
      if (stack[at].family === family) {
        found = at
        break
      }
      if (family !== 'brace' && stack[at].family === 'brace') break
    }
    const strict = family === 'brace'
    if (found === -1) {
      brackets.push({ from, to, open: false, depth: stack.length, partner: -1, strict })
      return
    }
    // What was opened after it and not closed stays without a partner.
    const opener = stack[found].index
    stack.length = found
    brackets[opener].partner = brackets.length
    brackets.push({ from, to, open: false, depth: brackets[opener].depth, partner: opener, strict })
  }

  for (let at = 0; at < end; at++) {
    const char = source[at]
    if (char === '%') {
      const line = source.indexOf('\n', at)
      if (line === -1) break
      at = line
    } else if (char === '\\') {
      const next = source[at + 1]
      if (next !== undefined && /[A-Za-z]/.test(next)) {
        let stop = at + 2
        while (stop < end && /[A-Za-z]/.test(source[stop])) stop++
        const name = source.slice(at + 1, stop)
        if (name in OPEN_COMMANDS) open(at, stop, OPEN_COMMANDS[name])
        else if (name in CLOSE_COMMANDS) close(at, stop, CLOSE_COMMANDS[name])
        at = stop - 1
      } else {
        if (next === '{') open(at, at + 2, 'cbrace')
        else if (next === '}') close(at, at + 2, 'cbrace')
        at++ // whatever else is escaped is no bracket
      }
    } else if (char === '{') open(at, at + 1, 'brace')
    else if (char === '}') close(at, at + 1, 'brace')
    else if (char === '(' || char === '[') open(at, at + 1, 'round')
    else if (char === ')' || char === ']') close(at, at + 1, 'round')
  }
  return brackets
}

/**
 * The bracket next to `pos` that a cursor there belongs to: the one just
 * before it, else the one just after, as CodeMirror's own bracket matching
 * picks. Its index, or -1.
 */
export function bracketAt(brackets: readonly TexBracket[], pos: number): number {
  const before = brackets.findIndex((bracket) => bracket.to === pos)
  if (before !== -1) return before
  return brackets.findIndex((bracket) => bracket.from === pos)
}
