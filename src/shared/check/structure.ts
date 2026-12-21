import { endsInDecimal, unitText } from '../formulas/expression'
import { tokenize } from '../formulas/latex'
import type { Token } from '../formulas/latex'
import { parseUnitValue } from '../formulas/unitTable'

/**
 * Splits a piece of math into what it states, for checking the working:
 * statements such as `a = b = c`, each made of sides joined by relations,
 * and how one statement leads to the next (`\Rightarrow` and the like).
 * Marks that only decorate the math, such as `\boxed`, `\cancel`,
 * `\underbrace{…}_{note}`, `&` and `\tag`, are seen through.
 */

/** A side of a statement: where it is in the math, and its text. */
export interface Side {
  text: string
  from: number
  to: number
}

/** `=`, `:=` for a definition, `\approx`, `<`, `\le`, `>`, `\ge`, or `?` for a relation that is not checked. */
export type Relation = '=' | ':=' | '\\approx' | '<' | '\\le' | '>' | '\\ge' | '?'

export interface Statement {
  sides: Side[]
  /** `relations[i]` joins `sides[i]` and `sides[i + 1]`; when `continues`, `relations[0]` comes first. */
  relations: Relation[]
  relationRanges: { from: number; to: number }[]
  /**
   * The statement starts with a relation, as the second line of an aligned
   * block or a display that starts with `=`: it goes on from the last side
   * of what came before.
   */
  continues: boolean
}

/** How a statement leads to the next. */
export type Link = 'implies' | 'iff' | 'none'

export interface MathStructure {
  statements: Statement[]
  /** `links[i]` joins `statements[i]` and `statements[i + 1]`. */
  links: Link[]
}

const RELATIONS = new Map<string, Relation>([
  ['=', '='],
  [':=', ':='],
  ['\\coloneqq', ':='],
  ['\\equiv', ':='],
  ['\\approx', '\\approx'],
  ['\\simeq', '\\approx'],
  ['<', '<'],
  ['>', '>'],
  ['\\le', '\\le'],
  ['\\leq', '\\le'],
  ['\\leqslant', '\\le'],
  ['\\ge', '\\ge'],
  ['\\geq', '\\ge'],
  ['\\geqslant', '\\ge'],
  ['\\ne', '?'],
  ['\\neq', '?'],
  ['\\propto', '?'],
  ['\\sim', '?'],
  ['\\in', '?'],
  ['\\subset', '?'],
  ['\\subseteq', '?'],
  ['\\to', '?'],
  ['\\mapsto', '?'],
  ['\\gg', '?'],
  ['\\ll', '?']
])

const IMPLIES = new Map<string, Link>([
  ['\\Rightarrow', 'implies'],
  ['\\implies', 'implies'],
  ['\\Longrightarrow', 'implies'],
  ['\\therefore', 'implies'],
  ['\\iff', 'iff'],
  ['\\Leftrightarrow', 'iff'],
  ['\\Longleftrightarrow', 'iff']
])

/** Separate one statement from the next without saying that one follows from the other. */
const SEPARATORS = new Set([',', ';', '\\quad', '\\qquad', '\\text', '\\textrm', '\\textnormal', '\\mbox', '\\Leftarrow', '\\Longleftarrow', '\\forall', '\\because'])

/** Commands for words in math, which may hold a unit, as `\text{m/s}`. */
const UNIT_WORDS = new Set(['\\text', '\\textrm', '\\mbox'])

/** The index of the brace that closes the one at `open`, or -1. */
function closingBrace(tokens: readonly Token[], open: number): number {
  let depth = 0
  for (let i = open; i < tokens.length; i++) {
    if (tokens[i].text === '{') depth++
    else if (tokens[i].text === '}' && --depth === 0) return i
  }
  return -1
}

/** Whether words in math are a unit, as `m`, `eV s` or `kg\cdot m/s^2`. */
function isUnit(words: string): boolean {
  const text = unitText(words, true)
  if (text === '' || text === '1') return false
  try {
    parseUnitValue(text)
    return true
  } catch {
    return false
  }
}

/** Environments whose lines are lined up, but are otherwise read as one piece of math. */
const ALIGNED = /\\(begin|end)\{(aligned|align\*?|gathered|gather\*?|split|equation\*?|alignedat|alignat\*?|eqnarray\*?)\}(\{[^}]*\})?/g

/** Commands whose one argument is the math itself, shown boxed, crossed out or in colour. */
const SEE_THROUGH = new Set(['\\boxed', '\\cancel', '\\bcancel', '\\xcancel', '\\underline', '\\overline', '\\mathbf', '\\bm', '\\boldsymbol', '\\displaystyle'])

/** Tokens dropped from the math before it is split: they say nothing about its value. */
/** Separators that are words or punctuation, not space. */
const WORDS = new Set([',', ';', '\\text', '\\textrm', '\\textnormal', '\\mbox'])

const DROPPED = new Set(['&', '\\nonumber', '\\notag', '\\displaystyle', '\\left', '\\right', '\\middle', '\\,', '\\;', '\\:', '\\!', '\\ '])

const OPENING = new Set(['{', '(', '[', '\\{', '\\langle', '\\lbrace', '\\begin'])
const CLOSING = new Set(['}', ')', ']', '\\}', '\\rangle', '\\rbrace', '\\end'])

/** Circled numbers that label equations, as ① or ②. */
const CIRCLED = /^[①-⑳❶-❿⓫-⓴]$/u

/** Blanks out `text` from `from` to `to`, keeping every offset. */
function blank(text: string, from: number, to: number): string {
  return text.slice(0, from) + ' '.repeat(to - from) + text.slice(to)
}

/** The index after the brace group that starts at `start`, or -1. */
function groupEnd(text: string, start: number): number {
  if (text[start] !== '{') return -1
  let depth = 0
  for (let i = start; i < text.length; i++) {
    if (text[i] === '\\') {
      i++
      continue
    }
    if (text[i] === '{') depth++
    else if (text[i] === '}' && --depth === 0) return i + 1
  }
  return -1
}

/**
 * The math with decorations blanked out, at the same offsets: `\boxed{x}`
 * reads as `x`, `\underbrace{x}_{\text{note}}` as `x`, `\overset{a}{=}` as
 * `=`, `\textcolor{red}{x}` as `x`, `\tag{1}` and `\label{…}` as nothing.
 */
export function plainMath(source: string): string {
  let text = source.replace(ALIGNED, (match) => ' '.repeat(match.length))
  for (let changed = true; changed; ) {
    changed = false
    const pattern = /\\([a-zA-Z]+)\s*/g
    for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
      const command = '\\' + match[1]
      const start = match.index
      const after = start + match[0].length
      // A bar on the digits after a decimal point denotes a recurring decimal.
      if (command === '\\overline' && endsInDecimal(text.slice(0, start))) continue
      if (SEE_THROUGH.has(command) && text[after] === '{') {
        const end = groupEnd(text, after)
        if (end < 0) continue
        text = blank(blank(text, end - 1, end), start, after + 1)
        changed = true
        break
      }
      if ((command === '\\underbrace' || command === '\\overbrace') && text[after] === '{') {
        const end = groupEnd(text, after)
        if (end < 0) continue
        text = blank(blank(text, end - 1, end), start, after + 1)
        // The note under or over the brace.
        const note = /^\s*[_^]\s*/.exec(text.slice(end))
        if (note) {
          const noteStart = end + note[0].length
          const noteEnd = text[noteStart] === '{' ? groupEnd(text, noteStart) : noteStart + 1
          if (noteEnd > 0) text = blank(text, end, noteEnd)
        }
        changed = true
        break
      }
      if ((command === '\\textcolor' || command === '\\colorbox') && text[after] === '{') {
        const colorEnd = groupEnd(text, after)
        const bodyEnd = colorEnd > 0 ? groupEnd(text, colorEnd) : -1
        if (bodyEnd < 0) continue
        text = blank(blank(text, bodyEnd - 1, bodyEnd), start, colorEnd + 1)
        changed = true
        break
      }
      if ((command === '\\color' || command === '\\tag' || command === '\\label') && text[after] === '{') {
        const end = groupEnd(text, after)
        if (end < 0) continue
        text = blank(text, start, end)
        changed = true
        break
      }
      if ((command === '\\overset' || command === '\\underset' || command === '\\stackrel') && text[after] === '{') {
        // A relation with a note over it, as `\overset{\text{LHR}}{=}`, is the relation.
        const noteEnd = groupEnd(text, after)
        if (noteEnd < 0 || text[noteEnd] !== '{') continue
        const end = groupEnd(text, noteEnd)
        if (end < 0) continue
        text = blank(blank(text, end - 1, end), start, noteEnd + 1)
        changed = true
        break
      }
    }
  }
  return text
}

function isRelationStart(tokens: readonly Token[], index: number): boolean {
  return relationAt(tokens, index) !== null
}

/** The relation at `index`, and how many tokens it takes: `:=` and `=>` are two. */
function relationAt(tokens: readonly Token[], index: number): { relation: Relation; length: number } | null {
  const text = tokens[index]?.text
  if (text === undefined) return null
  if (text === ':' && tokens[index + 1]?.text === '=') return { relation: ':=', length: 2 }
  if (text === '=' && tokens[index + 1]?.text === '>') return null
  const relation = RELATIONS.get(text)
  return relation === undefined ? null : { relation, length: 1 }
}

function implicationAt(tokens: readonly Token[], index: number): { link: Link; length: number } | null {
  const text = tokens[index]?.text
  if (text === '=' && tokens[index + 1]?.text === '>') return { link: 'implies', length: 2 }
  const link = text === undefined ? undefined : IMPLIES.get(text)
  return link === undefined ? null : { link, length: 1 }
}

/** Splits math into statements and the links between them. */
export function splitMath(source: string): MathStructure {
  const text = plainMath(source)
  const tokens = tokenize(text).filter((token) => !DROPPED.has(token.text) && !CIRCLED.test(token.text))
  const statements: Statement[] = []
  const links: Link[] = []
  let current: Statement = { sides: [], relations: [], relationRanges: [], continues: false }
  let sideStart = -1
  let sideEnd = -1
  let depth = 0
  let pending: Link = 'none'

  const endSide = (): void => {
    if (sideStart < 0) return
    current.sides.push({ text: text.slice(sideStart, sideEnd), from: sideStart, to: sideEnd })
    sideStart = -1
  }
  /** `words`: what ends it is words or a comma, which end what `\Rightarrow` was waiting for. */
  const endStatement = (link: Link, words = false): void => {
    endSide()
    if (current.sides.length > 0) {
      if (statements.length > 0) links.push(pending)
      statements.push(current)
      pending = link
    } else if (link !== 'none') {
      pending = link
    } else if (words) {
      // `x > 0 \Rightarrow \text{it grows}, \quad x < 0`: what follows is not led to.
      pending = 'none'
    }
    current = { sides: [], relations: [], relationRanges: [], continues: false }
  }

  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]
    // Matrices and cases are environments of their own, read as one piece.
    if (OPENING.has(token.text)) depth++
    else if (CLOSING.has(token.text)) depth--
    if (depth > 0 || CLOSING.has(token.text)) {
      if (sideStart < 0) sideStart = token.from
      sideEnd = token.to
      continue
    }
    if (token.text === '\\\\') {
      // A new line goes on with the statement when it starts with a relation.
      if (isRelationStart(tokens, index + 1)) continue
      const implication = implicationAt(tokens, index + 1)
      if (implication) {
        endStatement(implication.link)
        index += implication.length
      } else {
        endStatement('none')
      }
      continue
    }
    const implication = implicationAt(tokens, index)
    if (implication) {
      endStatement(implication.link)
      index += implication.length - 1
      continue
    }
    // A unit after a number, as `6.00\ \text{mm}`, is part of the side, as `\mathrm{mm}` is.
    if (UNIT_WORDS.has(token.text) && sideStart >= 0 && tokens[index + 1]?.text === '{') {
      const close = closingBrace(tokens, index + 1)
      if (close > 0 && isUnit(text.slice(tokens[index + 1].to, tokens[close].from))) {
        sideEnd = tokens[close].to
        index = close
        continue
      }
    }
    if (SEPARATORS.has(token.text)) {
      endStatement('none', WORDS.has(token.text))
      // The words of `\text{where}` go with it.
      if (tokens[index + 1]?.text === '{') {
        let inner = 0
        for (index++; index < tokens.length; index++) {
          if (tokens[index].text === '{') inner++
          else if (tokens[index].text === '}' && --inner === 0) break
        }
      }
      continue
    }
    const relation = relationAt(tokens, index)
    if (relation) {
      endSide()
      if (current.sides.length === 0) {
        if (current.relations.length > 0) {
          // Two relations in a row, as `= \le`: not something to check.
          current.relations.push('?')
        } else {
          current.continues = true
          current.relations.push(relation.relation)
        }
      } else {
        current.relations.push(relation.relation)
      }
      const last = tokens[index + relation.length - 1]
      current.relationRanges.push({ from: token.from, to: last.to })
      index += relation.length - 1
      continue
    }
    if (sideStart < 0) sideStart = token.from
    sideEnd = token.to
  }
  endStatement('none')
  // A statement that ends with a relation and no side, as `F = ma =`, is not checked past it.
  for (const statement of statements) {
    const expected = statement.sides.length - 1 + (statement.continues ? 1 : 0)
    while (statement.relations.length > expected) {
      statement.relations.pop()
      statement.relationRanges.pop()
    }
  }
  return { statements, links }
}

/**
 * What a statement's writer says a relation is, by a note over it or how
 * it is written: `define`, a value or a definition, as `E := V(x)`,
 * `\coloneqq`, `\equiv` or `\overset{\text{def}}{=}`; `equation`, to be
 * solved, as `E \overset{!}{=} V(x)`; `check`, to be seen to hold, as
 * `V(x_0) \overset{?}{\le} E` or `a \stackrel{?}{=} b`. Null when it does not
 * say, as plain `=`: then the math around it tells (see `quantitiesIn`).
 * `source` is the math `splitMath` read, and `range` the relation in it.
 */
export type Intent = 'define' | 'equation' | 'check'

export function relationIntent(source: string, range: { from: number; to: number }, relation: Relation): Intent | null {
  if (relation === ':=') return 'define'
  const note = /\\(?:overset|stackrel)\s*\{((?:[^{}]|\{[^{}]*\})*)\}\s*\{\s*$/.exec(source.slice(0, range.from))
  if (!note) return null
  const said = note[1].replace(/\\(?:text|textrm|mathrm|operatorname)(?![a-zA-Z])/g, '').replace(/[{}\s]/g, '')
  if (said === '!') return 'equation'
  if (said === '?') return 'check'
  if (/^(?:def|defn|definition|定义)\.?$/i.test(said)) return 'define'
  return null
}

/** Whether math is written as a function at a point, as `V(x_0)` or `f\left(2\right)`: a name with brackets after it. `(x)` alone is not. */
export function writtenAsCall(text: string): boolean {
  return /[A-Za-z0-9}]\s*\(/.test(text.replace(/\\(?:left|right)(?![a-zA-Z])/g, ''))
}
