import type { VectorNotation } from './model'

/**
 * Just enough reading of LaTeX math to find the symbols of a formula in its
 * text, so that they can become places to type over, and to change how
 * vectors are written.
 */

export interface Token {
  text: string
  from: number
  to: number
  /** A brace that is not written but understood, as in `x_1` for `x_{1}`. */
  implied?: boolean
}

/** Commands that take one argument, which may be written without braces. */
const ONE_ARGUMENT = new Set([
  '\\vec',
  '\\hat',
  '\\bar',
  '\\dot',
  '\\ddot',
  '\\tilde',
  '\\overline',
  '\\underline',
  '\\widehat',
  '\\widetilde',
  '\\overrightarrow',
  '\\mathbf',
  '\\boldsymbol',
  '\\bm',
  '\\mathcal',
  '\\mathbb',
  '\\mathrm',
  '\\mathsf',
  '\\mathit',
  '\\text',
  '\\textrm',
  '\\operatorname'
])

/**
 * Commands whose argument is a name, words or a unit vector, never a symbol
 * to replace, unless the whole is a symbol itself: `\\hat{r}` is not `r`.
 */
const NOT_SYMBOLS = new Set([
  '\\mathrm',
  '\\text',
  '\\textrm',
  '\\operatorname',
  '\\begin',
  '\\end',
  '\\hat'
])

/** Splits math into commands and single characters, leaving out spaces. */
export function tokenize(latex: string): Token[] {
  const tokens: Token[] = []
  let index = 0
  while (index < latex.length) {
    const char = latex[index]
    if (/\s/.test(char)) {
      index++
      continue
    }
    if (char === '\\') {
      const name = /^\\(?:[a-zA-Z]+|.)/su.exec(latex.slice(index))
      const text = name ? name[0] : '\\'
      tokens.push({ text, from: index, to: index + text.length })
      index += text.length
      continue
    }
    const codePoint = String.fromCodePoint(latex.codePointAt(index) as number)
    tokens.push({ text: codePoint, from: index, to: index + codePoint.length })
    index += codePoint.length
  }
  return tokens
}

/** The index after the argument that starts at `start`: a brace group, or one token. */
function argumentEnd(tokens: readonly Token[], start: number): number {
  if (start >= tokens.length) return start
  if (tokens[start].text !== '{') return start + 1
  let depth = 0
  for (let index = start; index < tokens.length; index++) {
    if (tokens[index].text === '{') depth++
    else if (tokens[index].text === '}' && --depth === 0) return index + 1
  }
  return tokens.length
}

/** Fractions, whose two arguments may be written without braces, as `\frac12`. */
const FRACTIONS = new Set(['\\frac', '\\dfrac', '\\tfrac'])

/** The tokens from `start` to `end`, an argument written without braces, in implied braces. */
function braced(tokens: readonly Token[], start: number, end: number): Token[] {
  const first = tokens[start]
  const last = tokens[end - 1]
  return [
    { text: '{', from: first.from, to: first.from, implied: true },
    ...canonicalize(tokens.slice(start, end)),
    { text: '}', from: last.to, to: last.to, implied: true }
  ]
}

/**
 * Writes every argument in braces, so that `x_1`, `x_{1}` and `x_{ 1 }`
 * read the same, and so do `\vec a` and `\vec{a}`.
 */
export function canonicalize(tokens: readonly Token[]): Token[] {
  const out: Token[] = []
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]
    out.push(token)
    if (FRACTIONS.has(token.text)) {
      // `\frac12` is `\frac{1}{2}`: both arguments may be written without braces.
      let at = index + 1
      for (let argument = 0; argument < 2 && at < tokens.length; argument++) {
        const end = argumentEnd(tokens, at)
        if (tokens[at].text === '{') out.push(...canonicalize(tokens.slice(at, end)))
        else out.push(...braced(tokens, at, end))
        at = end
      }
      index = at - 1
      continue
    }
    const next = tokens[index + 1]
    // `\sqrt5` is `\sqrt{5}`; `\sqrt[3]{x}` is left as it is.
    const takesArgument =
      token.text === '_' || token.text === '^' || ONE_ARGUMENT.has(token.text) || (token.text === '\\sqrt' && next?.text !== '[')
    if (!takesArgument || !next || next.text === '{' || next.text === '}') continue
    const end = argumentEnd(tokens, index + 1)
    out.push(...braced(tokens, index + 1, end))
    index = end - 1
  }
  return out
}

/** The canonical tokens of a piece of math, as one string for comparing. */
export function canonicalText(latex: string): string {
  return canonicalize(tokenize(latex))
    .map((token) => token.text)
    .join(' ')
}

export interface Occurrence {
  /** Which of the symbols it is. */
  symbol: number
  from: number
  to: number
}

/**
 * Finds where the symbols are written in a formula. A longer symbol wins
 * over a shorter one that it starts with, so `v_0` is found as itself and
 * not as `v`. The names in `\mathrm{d}` or `\text{net}` are never symbols.
 */
export function findSymbols(latex: string, symbols: readonly string[]): Occurrence[] {
  const tokens = canonicalize(tokenize(latex))
  const patterns = symbols
    .map((symbol, index) => ({ index, texts: canonicalize(tokenize(symbol)).map((t) => t.text) }))
    .filter((pattern) => pattern.texts.length > 0)
    .sort((a, b) => b.texts.length - a.texts.length)

  const occurrences: Occurrence[] = []
  let index = 0
  while (index < tokens.length) {
    const token = tokens[index]
    const found = patterns.find(({ texts }) =>
      texts.every((text, offset) => tokens[index + offset]?.text === text)
    )
    if (!found) {
      index = NOT_SYMBOLS.has(token.text) ? argumentEnd(tokens, index + 1) : index + 1
      continue
    }
    const matched = tokens.slice(index, index + found.texts.length)
    const written = matched.filter((t) => !t.implied)
    occurrences.push({
      symbol: found.index,
      from: Math.min(...written.map((t) => t.from)),
      to: Math.max(...written.map((t) => t.to))
    })
    index += found.texts.length
  }
  return occurrences
}

/**
 * Writes the vectors of a formula in the chosen way. Formulas are stored
 * with arrows; in bold, a letter is set in `\mathbf` and a Greek letter or
 * other command in `\boldsymbol`, which `\mathbf` would leave upright.
 */
export function applyNotation(latex: string, notation: VectorNotation): string {
  if (notation === 'arrow') return latex
  const tokens = tokenize(latex)
  let out = ''
  let copied = 0
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]
    if (token.text !== '\\vec') continue
    const end = argumentEnd(tokens, index + 1)
    if (end === index + 1) continue
    const argumentTokens = tokens.slice(index + 1, end)
    const braced = argumentTokens[0].text === '{'
    const inner = braced ? argumentTokens.slice(1, -1) : argumentTokens
    const innerText =
      inner.length === 0 ? '' : latex.slice(inner[0].from, inner[inner.length - 1].to)
    const command = /^[A-Za-z0-9]+$/.test(innerText) ? '\\mathbf' : '\\boldsymbol'
    out += latex.slice(copied, token.from) + `${command}{${innerText}}`
    copied = tokens[end - 1].to
    index = end - 1
  }
  return out + latex.slice(copied)
}

export interface Stop {
  number: number
  from: number
  to: number
}

/** Text to insert, with the places Tab visits, numbered from 0. */
export interface FormulaExpansion {
  text: string
  stops: Stop[]
}

/**
 * The formula with each of its symbols made a stop that holds the symbol,
 * numbered in the order the symbols first appear. A symbol written more
 * than once is one stop, so that typing over it changes every copy.
 * `before` and `after` go around the formula, such as dollars, and a last
 * stop follows them.
 */
export function formulaExpansion(
  latex: string,
  symbols: readonly string[],
  before = '',
  after = ''
): FormulaExpansion {
  const numbers = new Map<number, number>()
  const stops: Stop[] = []
  for (const occurrence of findSymbols(latex, symbols)) {
    if (!numbers.has(occurrence.symbol)) numbers.set(occurrence.symbol, numbers.size)
    stops.push({
      number: numbers.get(occurrence.symbol) as number,
      from: before.length + occurrence.from,
      to: before.length + occurrence.to
    })
  }
  const text = before + latex + after
  if (stops.length > 0) stops.push({ number: numbers.size, from: text.length, to: text.length })
  return { text, stops }
}

/**
 * The expansion with `prefix`, such as the `> ` of a quote, put at the start
 * of each of its lines after the first, so that it stays inside its quote
 * or list item. The stops move with the text.
 */
export function withLinePrefix(expansion: FormulaExpansion, prefix: string): FormulaExpansion {
  if (prefix === '' || !expansion.text.includes('\n')) return expansion
  const shift = (at: number): number => at + prefix.length * (expansion.text.slice(0, at).split('\n').length - 1)
  return {
    text: expansion.text.replaceAll('\n', '\n' + prefix),
    stops: expansion.stops.map((stop) => ({ ...stop, from: shift(stop.from), to: shift(stop.to) }))
  }
}

/**
 * Math as it is typeset: a definition written `:=` shows as `≔`, with the
 * colon centred on the equals sign as in print. The source keeps `:=`.
 */
export function typesetDefinitions(tex: string): string {
  return tex.replace(/(?<!\\):=/g, '\\coloneqq ')
}
