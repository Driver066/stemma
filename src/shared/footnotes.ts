/**
 * Footnotes as Obsidian writes them: a reference `[^label]` in the text, its
 * definition `[^label]: text` on a line of its own, and inline footnotes
 * `^[text]` that carry their text with them. Footnotes are numbered in the
 * order they are first referred to, as Obsidian's reading view and the
 * exported PDF number them.
 */

import { maskCode, maskMath } from './links'

export interface FootnoteDefinition {
  label: string
  /** Where `[^label]:` starts and where the definition's last line ends. */
  from: number
  to: number
  /** Where the definition's text starts, after `[^label]:` and its space. */
  textFrom: number
  /** The definition's text, its lines joined. */
  text: string
}

export interface FootnoteReference {
  label: string
  /** Where `[^` starts and `]` ends. */
  from: number
  to: number
}

export interface InlineFootnote {
  /** Where `^[` starts and `]` ends. */
  from: number
  to: number
  /** The text between the brackets. */
  text: string
}

export interface Footnotes {
  /** The first definition of each label. */
  definitions: Map<string, FootnoteDefinition>
  references: FootnoteReference[]
  inline: InlineFootnote[]
  /** The number each defined label is shown with. */
  numbers: Map<string, number>
  /** The number of each inline footnote, by where it starts. */
  inlineNumbers: Map<number, number>
}

/** `[^label]:` at the start of a line, possibly inside a quote or callout. */
const DEFINITION = /^((?:[ \t]{0,3}>)*[ \t]{0,3})\[\^([^\]\s]+)\]:/
const REFERENCE = /\[\^([^\]\s]+)\]/g

/** Where the `]` that closes the bracket opened just before `start` is, or -1. */
function closingBracket(text: string, start: number): number {
  let depth = 1
  for (let at = start; at < text.length; at++) {
    const char = text[at]
    if (char === '\\') at++
    else if (char === '[') depth++
    else if (char === ']' && --depth === 0) return at
    else if (char === '\n' && text[at + 1] === '\n') return -1
  }
  return -1
}

/** Keep positions in the original source. Search for markers outside
 * literals and comments, but test for blank lines outside comments alone. */
export function scanFootnotes(source: string, text: string, visible = source) {
  const definitions: FootnoteDefinition[] = []
  /** Where each definition's label is written, so that it is not taken for a reference. */
  const labelsAt = new Set<number>()
  const lines = text.split('\n')
  let offset = 0
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    const match = DEFINITION.exec(line)
    if (match) {
      const from = offset + match[1].length
      labelsAt.add(from)
      const afterLabel = offset + match[0].length
      const textFrom = afterLabel + (/[ \t]/.test(source[afterLabel] ?? '') ? 1 : 0)
      const parts = [source.slice(textFrom, offset + line.length)]
      let end = offset + line.length
      // The lines that follow, up to a blank line or the next definition.
      let next = offset + line.length + 1
      while (index + 1 < lines.length) {
        const following = lines[index + 1]
        if (visible.slice(next, next + following.length).trim() === '' || DEFINITION.test(following)) break
        parts.push(source.slice(next, next + following.length).replace(/^(?:[ \t]{0,3}>)*[ \t]*/, ''))
        end = next + following.length
        next += following.length + 1
        index++
      }
      definitions.push({ label: match[2], from, to: end, textFrom, text: parts.join('\n').trim() })
      offset = next
      continue
    }
    offset += line.length + 1
  }

  const found: Array<FootnoteReference | (InlineFootnote & { label?: undefined })> = []
  for (const match of text.matchAll(REFERENCE)) {
    if (labelsAt.has(match.index)) continue
    found.push({ label: match[1], from: match.index, to: match.index + match[0].length })
  }
  for (let at = text.indexOf('^['); at !== -1; at = text.indexOf('^[', at + 1)) {
    const close = closingBracket(text, at + 2)
    if (close === -1) continue
    found.push({ from: at, to: close + 1, text: source.slice(at + 2, close) })
    at = close
  }
  return { definitions, found }
}

/** The footnotes of a note, outside code, math and comments. */
export function findFootnotes(source: string): Footnotes {
  // Masking only blanks text, so it cannot create a missing footnote opener.
  if (!source.includes('[^') && !source.includes('^[')) {
    return { definitions: new Map(), references: [], inline: [], numbers: new Map(), inlineNumbers: new Map() }
  }
  // Mask comments in both views. Keep code and math in the one that
  // decides whether a line is empty, even when no prose remains.
  let visible = ''
  let at = 0
  const uncommented = maskCode(source).replace(/%%[\s\S]*?%%/g, (comment, start: number) => {
    const blank = comment.replace(/[^\n]/g, ' ')
    visible += source.slice(at, start) + blank
    at = start + comment.length
    return blank
  })
  const { definitions: all, found } = scanFootnotes(source, maskMath(uncommented), visible + source.slice(at))
  const definitions = new Map<string, FootnoteDefinition>()
  for (const note of all) if (!definitions.has(note.label)) definitions.set(note.label, note)
  found.sort((a, b) => a.from - b.from)
  const references: FootnoteReference[] = []
  const inline: InlineFootnote[] = []
  const numbers = new Map<string, number>()
  const inlineNumbers = new Map<number, number>()
  let count = 0
  for (const item of found) {
    if (item.label !== undefined) {
      references.push(item as FootnoteReference)
      if (definitions.has(item.label) && !numbers.has(item.label)) numbers.set(item.label, ++count)
    } else {
      const note = item as InlineFootnote
      inline.push(note)
      inlineNumbers.set(note.from, ++count)
    }
  }
  // Definitions nobody refers to still get a number, after the rest.
  for (const label of definitions.keys()) if (!numbers.has(label)) numbers.set(label, ++count)
  return { definitions, references, inline, numbers, inlineNumbers }
}
