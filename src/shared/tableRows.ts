/**
 * Where a table row divides into cells. As in GitHub Markdown, every `|`
 * that is not escaped divides cells, also inside code, with these
 * exceptions, which Obsidian does not make: a bar inside math, as in
 * `$|x|$` or `$\{x \mid |x| < 1\}$`, and the bar of a wiki link's alias, as
 * in `[[note|shown text]]`, belong to the cell.
 *
 * The editor (mathTables.ts), printing and LaTeX export (noteMarkdown.ts)
 * and table editing (tableEditing.ts) all divide rows here, so that they
 * agree on the cells.
 */

const DOLLAR = 0x24
const BACKSLASH = 0x5c
const BACKTICK = 0x60
const BAR = 0x7c

const isSpace = (code: number): boolean => code === 32 || code === 9 || code === 10 || code === 13
const isDigit = (code: number): boolean => code >= 48 && code <= 57

/**
 * The end of the math that opens with the dollar at `pos`, by the rules of
 * inline math (mathSyntax.ts), or -1 if no math opens there.
 */
export function mathEnd(text: string, pos: number, to = text.length): number {
  if (text.charCodeAt(pos) !== DOLLAR) return -1
  const width = text.charCodeAt(pos + 1) === DOLLAR ? 2 : 1
  const start = pos + width
  if (start >= to || (width === 1 && isSpace(text.charCodeAt(start)))) return -1
  for (let index = start; index < to; index++) {
    const code = text.charCodeAt(index)
    if (code === BACKSLASH) {
      index++
      continue
    }
    if (code !== DOLLAR) continue
    if (index === start) return -1
    if (width === 2) {
      if (text.charCodeAt(index + 1) !== DOLLAR) continue
    } else if (isDigit(text.charCodeAt(index + 1))) {
      continue
    }
    return index + width
  }
  return -1
}

/** The end of the code span that opens with the backticks at `pos`, or -1. */
function codeEnd(text: string, pos: number, to: number): number {
  let width = 0
  while (text.charCodeAt(pos + width) === BACKTICK) width++
  for (let index = pos + width; index < to; index++) {
    if (text.charCodeAt(index) !== BACKTICK) continue
    let run = 0
    while (text.charCodeAt(index + run) === BACKTICK) run++
    if (run === width) return index + run
    index += run - 1
  }
  return -1
}

/** The end of the wiki link that opens at `pos`, or -1. */
function wikiLinkEnd(text: string, pos: number, to: number): number {
  if (!text.startsWith('[[', pos)) return -1
  for (let index = pos + 2; index < to; index++) {
    const code = text[index]
    if (code === ']') return text.startsWith(']]', index) && index > pos + 2 ? index + 2 : -1
    if (code === '[' || code === '\n') return -1
  }
  return -1
}

/**
 * The bars of a table row between `from` and `to`: those that divide it into
 * cells, and those inside math or a wiki link, escaped or not, which GitHub
 * Markdown would take for dividers or for escaped bars.
 */
function scan(text: string, from: number, to: number): { dividing: number[]; kept: number[] } {
  const dividing: number[] = []
  const kept: number[] = []
  const keep = (start: number, end: number): void => {
    for (let inner = start; inner < end; inner++) if (text.charCodeAt(inner) === BAR) kept.push(inner)
  }
  for (let index = from; index < to; index++) {
    const code = text.charCodeAt(index)
    if (code === BACKSLASH) {
      index++
    } else if (code === BAR) {
      dividing.push(index)
    } else if (code === BACKTICK) {
      // Code: no math inside, but its bars divide cells unless escaped.
      const end = codeEnd(text, index, to)
      if (end === -1) {
        while (text.charCodeAt(index + 1) === BACKTICK) index++
        continue
      }
      for (let inner = index; inner < end; inner++) {
        if (text.charCodeAt(inner) === BACKSLASH) inner++
        else if (text.charCodeAt(inner) === BAR) dividing.push(inner)
      }
      index = end - 1
    } else if (code === DOLLAR) {
      const end = mathEnd(text, index, to)
      if (end !== -1) {
        keep(index, end)
        index = end - 1
      } else if (text.charCodeAt(index + 1) === DOLLAR) {
        index++
      }
    } else if (code === 0x5b) {
      const end = wikiLinkEnd(text, index, to)
      if (end !== -1) {
        keep(index, end)
        index = end - 1
      }
    }
  }
  return { dividing, kept }
}

/** Positions in `text`, between `from` and `to`, of the bars that divide a table row into cells. */
export function cellBars(text: string, from = 0, to = text.length): number[] {
  return scan(text, from, to).dividing
}

/**
 * Positions of the bars inside math or a wiki link, escaped or not: what
 * GitHub Markdown would take for dividers or for escaped bars.
 */
export function keptBars(text: string, from = 0, to = text.length): number[] {
  return scan(text, from, to).kept
}
