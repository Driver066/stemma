/**
 * Numbers for display math, and references to them, as LaTeX gives them.
 *
 * A note's display formulas (`$$ … $$`) are numbered in order. Which of them
 * get a number follows a setting:
 *
 * - `latex`: as in LaTeX, every row of an `equation`, `align`, `gather` or
 *   `alignat` (not their starred forms) is numbered, and so is any other
 *   formula that has a `\label{…}`, so that it can be referred to;
 * - `all`: besides those, every other display formula too;
 * - `off`: none.
 *
 * `\notag` and `\nonumber` take a row's number away, and `\tag{…}` gives it
 * a text of its own, which a reference to its label then shows. Elsewhere
 * in the note, in math or in the text, `\eqref{name}` shows the number as
 * "(3)" and `\ref{name}` as "3"; a name no formula has shows "??", as LaTeX
 * shows it.
 *
 * KaTeX knows neither `\label` nor the references, and numbers the rows of
 * `align` and the like with a counter of the page, which is wrong in an
 * editor that only lays out what is on the screen. So each formula is
 * typeset from TeX made here: the labels taken out, each row given its
 * number as `\tag{…}` or `\notag`, and the references written as text.
 * The editor (mathPreview.ts) and the PDF (renderNote.ts) both do this, and
 * LaTeX export (texExport.ts) keeps the labels and references as they are.
 */

export type EquationNumbering = 'latex' | 'all' | 'off'

export const EQUATION_NUMBERING_CHOICES: readonly EquationNumbering[] = ['latex', 'all', 'off']

let numbering: EquationNumbering = 'latex'
let version = 0

/** Makes `choice` the way display math is numbered. */
export function setEquationNumbering(choice: EquationNumbering): void {
  if (choice === numbering) return
  numbering = choice
  version++
}

/** The way display math is numbered now. */
export function equationNumbering(): EquationNumbering {
  return numbering
}

/** Changes each time the way of numbering changes, for caches of typeset math. */
export function equationNumberingVersion(): number {
  return version
}

/** Environments whose rows LaTeX numbers. */
const NUMBERED = new Set(['equation', 'align', 'gather', 'alignat'])
/** Environments of their own that are never numbered, even when every formula is. */
const UNNUMBERED = new Set(['equation*', 'align*', 'gather*', 'alignat*', 'tikzcd'])

const LABEL = /\\label\s*\{([^{}]*)\}/g
const NO_NUMBER = /\\(?:notag|nonumber)(?![a-zA-Z])/
const TAG = /\\tag\*?\s*\{/g

/** The text of the first `\tag{…}` (or `\tag*{…}`) in `code`, braces inside it and all, or null. */
function tagIn(code: string): string | null {
  for (const match of code.matchAll(TAG)) {
    let depth = 1
    for (let at = match.index + match[0].length; at < code.length; at++) {
      const char = code[at]
      if (char === '\\') at++
      else if (char === '{') depth++
      else if (char === '}' && --depth === 0) return code.slice(match.index + match[0].length, at)
    }
  }
  return null
}

/** A `\eqref{name}` or `\ref{name}`: which of the two (group 1) and the name (group 2). */
export const REFERENCE = /\\(eqref|ref)\s*\{([^{}\n]*)\}/g

/** `tex` without its comments, from an unescaped `%` to the end of its line. */
export function withoutComments(tex: string): string {
  return tex.replace(/(^|[^\\])%[^\n]*/g, '$1')
}

/** The labels written in `tex` (not in its comments), in order. */
export function labelsIn(tex: string): string[] {
  return [...withoutComments(tex).matchAll(LABEL)].map((match) => match[1].trim()).filter((name) => name !== '')
}

interface Row {
  /** Where the row's text starts and ends in the formula. */
  from: number
  to: number
}

interface Layout {
  /** The environment the whole formula is, if it is one. */
  environment: string | null
  /** Where the inside of that environment starts and ends. */
  bodyFrom: number
  bodyTo: number
  /** The rows of the environment, split at its own `\\`. */
  rows: Row[]
}

/**
 * How a formula is laid out: whether the whole of it is one environment,
 * and if so its rows. A `\\` inside braces or inside another environment
 * does not end a row; `%` starts a comment up to the end of the line.
 */
function layout(tex: string): Layout {
  // Blank and comments around the environment do not count.
  const start = /^(?:\s|%[^\n]*(?:\n|$))*\\begin\s*\{([a-zA-Z]+\*?)\}/.exec(tex)
  const none: Layout = { environment: null, bodyFrom: 0, bodyTo: tex.length, rows: [{ from: 0, to: tex.length }] }
  if (!start) return none
  const name = start[1]
  const rows: Row[] = []
  let rowFrom = start[0].length
  // Arguments right after `\begin{alignat}`, such as `{2}`, are not part of a row.
  if (name.startsWith('alignat')) {
    const argument = /^\s*\{[^{}]*\}/.exec(tex.slice(rowFrom))
    if (argument) rowFrom += argument[0].length
  }
  const bodyFrom = rowFrom
  let braces = 0
  let environments = 1
  let at = start[0].length
  while (at < tex.length) {
    const char = tex[at]
    if (char === '%') {
      const newline = tex.indexOf('\n', at)
      at = newline === -1 ? tex.length : newline + 1
      continue
    }
    if (char === '{') braces++
    else if (char === '}') braces--
    else if (char === '\\') {
      const command = /^\\(?:[a-zA-Z]+|.)/s.exec(tex.slice(at))?.[0] ?? '\\'
      if (command === '\\\\' && braces === 0 && environments === 1) {
        rows.push({ from: rowFrom, to: at })
        rowFrom = at + 2
      } else if (command === '\\begin') {
        environments++
      } else if (command === '\\end') {
        environments--
        if (environments === 0) {
          // The environment must be the whole formula.
          const end = new RegExp(String.raw`^\\end\s*\{${name.replace('*', '\\*')}\}(?:\s|%[^\n]*(?:\n|$))*$`).exec(tex.slice(at))
          if (!end || braces !== 0) return none
          rows.push({ from: rowFrom, to: at })
          return { environment: name, bodyFrom, bodyTo: at, rows }
        }
      }
      at += command.length
      continue
    }
    at++
  }
  return none
}

/** What a row says about its number. */
function rowFacts(text: string): { labels: string[]; noNumber: boolean; tag: string | null } {
  // A comment may hold anything; it says nothing.
  const code = withoutComments(text)
  const tag = tagIn(code)
  return { labels: labelsIn(code), noNumber: NO_NUMBER.test(code), tag: tag === null ? null : tag.trim() }
}

export interface EquationPlan {
  /**
   * Each display formula's TeX, ready to typeset: labels taken out, numbers
   * put in as `\tag{…}` (or `\notag` where a row has none) and references
   * written as their text.
   */
  display: string[]
  /** What a reference to each label shows, as "3", by the label. */
  labels: Map<string, string>
}

/**
 * Numbers the display formulas of a note, given in order, with `choice`
 * (the setting when not given).
 */
export function planEquations(formulas: readonly string[], choice: EquationNumbering = numbering): EquationPlan {
  const labels = new Map<string, string>()
  const label = (names: string[], shown: string | null): void => {
    if (shown === null) return
    for (const name of names) if (!labels.has(name)) labels.set(name, shown)
  }
  let counter = 0
  const numbered: string[] = []
  for (const tex of formulas) {
    const { environment, rows } = layout(tex)
    if (environment !== null && NUMBERED.has(environment)) {
      // `equation` is one row, whatever `\\` an environment inside it has.
      const parts = environment === 'equation' ? [{ from: rows[0].from, to: rows[rows.length - 1].to }] : rows
      let out = tex.slice(0, parts[0].from)
      parts.forEach((row, index) => {
        const text = tex.slice(row.from, row.to)
        const facts = rowFacts(text)
        // An empty row after a last `\\` gets no number.
        const empty = index === parts.length - 1 && index > 0 && withoutComments(text).trim() === ''
        let mark = ''
        if (facts.tag !== null) label(facts.labels, facts.tag)
        else if (facts.noNumber) mark = ''
        else if (empty || choice === 'off') mark = '\\notag'
        else {
          counter++
          label(facts.labels, String(counter))
          mark = `\\tag{${counter}}`
        }
        out += withMark(withoutLabels(text), mark)
        if (index < parts.length - 1) out += tex.slice(row.to, parts[index + 1].from)
      })
      numbered.push(out + tex.slice(parts[parts.length - 1].to))
      continue
    }
    if (environment !== null && environment.endsWith('*') && NUMBERED.has(environment.slice(0, -1))) {
      // A starred environment numbers no row, but each of its rows can have a `\tag` of its own.
      for (const row of rows) {
        const facts = rowFacts(tex.slice(row.from, row.to))
        label(facts.labels, facts.tag)
      }
      numbered.push(withoutLabels(tex))
      continue
    }
    const facts = rowFacts(tex)
    if (facts.tag !== null) {
      label(facts.labels, facts.tag)
      numbered.push(withoutLabels(tex))
      continue
    }
    const wanted =
      !facts.noNumber &&
      (environment === null || !UNNUMBERED.has(environment)) &&
      (choice === 'all' || (choice === 'latex' && facts.labels.length > 0))
    if (!wanted) {
      numbered.push(withoutLabels(tex))
      continue
    }
    counter++
    label(facts.labels, String(counter))
    numbered.push(withMark(withoutLabels(tex), `\\tag{${counter}}`))
  }
  return { display: numbered.map((tex) => resolveReferences(tex, labels)), labels }
}

function withoutLabels(tex: string): string {
  return tex.replace(LABEL, '')
}

/** `text` with `mark` at its end, before the blank there, and on a line of its own if the text ends in a comment. */
function withMark(text: string, mark: string): string {
  if (mark === '') return text
  const body = text.replace(/\s+$/, '')
  const blank = text.slice(body.length)
  const lastLine = body.slice(body.lastIndexOf('\n') + 1)
  const comment = /(^|[^\\])%/.test(lastLine)
  return `${body}${comment ? '\n' : body === '' ? '' : ' '}${mark}${blank}`
}

/** What a reference shows: "(3)" for `\eqref`, "3" for `\ref`, with "??" for a name no formula has. */
export function referenceText(kind: string, name: string, labels: ReadonlyMap<string, string>): string {
  const shown = labels.get(name.trim()) ?? '??'
  return kind === 'eqref' ? `(${shown})` : shown
}

/** True if a reference's text is TeX to typeset (a tag such as `\textbf{A}` or `$*$`), not plain text. */
export function isTexReference(text: string): boolean {
  return /[\\$^_{}]/.test(text)
}

/** Math with its references written as their text and its labels taken out. */
export function resolveReferences(tex: string, labels: ReadonlyMap<string, string>): string {
  if (!tex.includes('\\')) return tex
  return withoutLabels(tex).replace(REFERENCE, (_match, kind: string, name: string) => `\\text{${referenceText(kind, name, labels)}}`)
}

/** Labels that more than one formula has, each once. */
export function repeatedLabels(formulas: readonly string[]): string[] {
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const tex of formulas) {
    for (const name of labelsIn(tex)) {
      if (seen.has(name)) repeated.add(name)
      seen.add(name)
    }
  }
  return [...repeated]
}
