/**
 * Spaces between Chinese (or Japanese, Korean) and Latin letters or
 * digits, as Chinese style guides ask for: 「用 Python 算 3 次」 rather than
 * 「用Python算3次」. Only the prose of a note gets them: code, math, links,
 * tags, HTML and front matter are left as written.
 */

import { maskIndentedCode } from './links'

const CJK = /[⺀-⻿⼀-⿟぀-ゟ゠-ヺー-ヿ㄀-ㄯ㈀-㋿㐀-䶿一-鿿豈-﫿]/

/** Latin letters (with their accented forms), Greek letters and digits. */
const LATIN = /[A-Za-z0-9À-ɏͰ-Ͽ]/

/** Marks that end a Latin word before Chinese: 100%, C++, C#. */
const LATIN_TAIL = /[%+#]/

/** Runs of these mark emphasis; spaces go outside them, never between them and their text. */
const EMPHASIS = /[*~=]/
const EMPHASIS_RUN = /^(?:\*{1,3}|~~|==)$/

function isCjk(char: string | undefined): boolean {
  return char !== undefined && CJK.test(char)
}

function isLatin(char: string | undefined): boolean {
  return char !== undefined && LATIN.test(char)
}

/** Whether the text ending at `index` ends a Latin word: a letter or digit, or a tail such as `%` or `++` right after one. */
function endsLatin(text: string, index: number, open: (i: number) => boolean): boolean {
  let at = index
  while (at >= 0 && open(at) && LATIN_TAIL.test(text[at])) at--
  return at >= 0 && open(at) && isLatin(text[at])
}

/**
 * A line of a block with the containers of the block's opening line taken
 * off: each quote mark, and as much indentation as each list marker is wide.
 */
function withoutContainers(prefix: string, line: string): string {
  let text = line
  for (const part of prefix.match(/[ \t]*>[ \t]?|[ \t]*(?:(?:[-*+]|\d{1,9}[.)])(?=[ \t]|$))?[ \t]*/g) ?? []) {
    if (part === '') continue
    if (part.includes('>')) {
      text = text.replace(/^[ \t]*>[ \t]?/, '')
      continue
    }
    let removed = 0
    while (removed < part.length && (text[removed] === ' ' || text[removed] === '\t')) removed++
    text = text.slice(removed)
  }
  return text
}

/** The stretches of the text that are not prose, as [from, to) pairs in order. */
export function protectedRanges(text: string): [number, number][] {
  const ranges: [number, number][] = []
  let offset = 0
  // Front matter.
  const front = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  if (front) {
    ranges.push([0, front[0].length])
    offset = front[0].length
  }
  // Code in HTML elements: the `$$` in it is not math, and it stays as written.
  const blank = (span: string): string => span.replace(/[^\n]/g, ' ')
  const htmlCode = /<(pre|code|kbd|samp|script|style|textarea|tt)\b[^>]*>[\s\S]*?<\/\1\s*>/gi
  for (const match of text.slice(offset).matchAll(htmlCode)) {
    ranges.push([offset + match.index, offset + match.index + match[0].length])
  }
  const unmathed = text.replace(htmlCode, blank)
  // Fenced code and block math, line by line; the rest is searched for inline marks.
  const lines = text.slice(offset).split('\n')
  let fence: string | null = null
  let fencePrefix = ''
  let fenceStart = 0
  let mathStart = -1
  let proseStart = offset
  let position = offset
  const inline = (from: number, to: number): void => {
    if (to <= from) return
    const part = text.slice(from, to)
    const pattern =
      /^(?:[ \t]*>[ \t]?)*[ \t]{0,3}\[[^\]\n]+\]:[ \t]*(?:<[^>\n]*>|\S+)|%%[\s\S]*?%%|(`+)[\s\S]*?\1|(?<!\\)\$(?=[^\s$])(?:\\.|[^$\\\n])*?(?<=[^\s\\])\$|<(?<code>pre|code|kbd|samp|script|style|textarea|tt)\b[^>]*>[\s\S]*?<\/\k<code>\s*>|<[A-Za-z/!][^>\n]*>|!?\[\[[^\]\n]*\]\]|\]\((?:[^()\n\\]|\\.|\([^()\n]*\))*\)|[a-z][a-z0-9+.-]*:\/\/[^\s<>()]+|www\.[^\s<>()]+|\[\^[^\]\n]*\]|\[![^\]\n]*\]|(?<![^\s(（])#[^\s#]+|\^[A-Za-z0-9-]+(?=\s*$)/gim
    for (let match = pattern.exec(part); match; match = pattern.exec(part)) {
      ranges.push([from + match.index, from + match.index + match[0].length])
    }
  }
  for (const line of lines) {
    const end = position + line.length
    // A fence can follow quote marks and list markers in any order: `> - ```python`, `- > ```python`.
    const body = line.replace(/^(?:[ \t]*>[ \t]?|[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+)*[ \t]*/, '')
    if (fence !== null) {
      // Inside the block only the containers of its opening line come off: `- ```` in the code is code.
      const inner = withoutContainers(fencePrefix, line).replace(/^ {0,3}/, '')
      if (inner.startsWith(fence) && inner.slice(fence.length).trim() === '') {
        ranges.push([fenceStart, end])
        fence = null
        proseStart = end
      }
    } else if (mathStart !== -1) {
      if (body.includes('$$')) {
        const close = position + line.indexOf('$$') + 2
        ranges.push([mathStart, close])
        mathStart = -1
        proseStart = close
        // What follows `$$` on its closing line is prose again, searched with the next stretch.
      }
    } else {
      const opening = /^(`{3,}|~{3,})/.exec(body)
      if (opening) {
        inline(proseStart, position)
        fence = opening[1]
        fencePrefix = line.slice(0, line.length - body.length)
        fenceStart = position
      } else {
        // `$$` that opens block math and does not close on the same line;
        // `$$` inside inline code is not math.
        const plain = unmathed.slice(position, end).replace(/(`+)[^`]*?\1/g, blank)
        const at = plain.indexOf('$$')
        if (at !== -1 && !plain.slice(at + 2).includes('$$')) {
          inline(proseStart, position + at)
          mathStart = position + at
        } else if (at !== -1) {
          // Block math on one line.
          const close = plain.indexOf('$$', at + 2) + 2
          inline(proseStart, position + at)
          ranges.push([position + at, position + close])
          proseStart = position + close
        }
      }
    }
    position = end + 1
  }
  const textEnd = text.length
  if (fence !== null) ranges.push([fenceStart, textEnd])
  else if (mathStart !== -1) ranges.push([mathStart, textEnd])
  else inline(proseStart, textEnd)
  // Code indented by four spaces or a tab after a blank line, outside a list.
  const masked = maskIndentedCode(text)
  let lineStart = 0
  for (const line of text.split('\n')) {
    const lineEnd = lineStart + line.length
    if (line.trim() !== '' && masked.slice(lineStart, lineEnd).trim() === '') ranges.push([lineStart, lineEnd])
    lineStart = lineEnd + 1
  }
  return ranges.sort((a, b) => a[0] - b[0])
}

/**
 * Where spaces belong between Chinese and Latin text, as positions in
 * `text` to insert one at, in order. Only positions from `from` to `to`
 * are given, though the whole text is read to tell prose from code.
 */
export function cjkSpacePositions(text: string, from = 0, to = text.length): number[] {
  const ranges = protectedRanges(text)
  const closed = new Uint8Array(text.length)
  for (const [start, end] of ranges) closed.fill(1, start, end)
  const open = (index: number): boolean => index >= 0 && index < text.length && closed[index] === 0

  const positions: number[] = []
  const add = (at: number): void => {
    if (at >= from && at <= to) positions.push(at)
  }
  // Whether each kind of emphasis run (such as `**`) is open, per paragraph.
  let emphasis = new Map<string, boolean>()
  for (let index = 0; index < text.length; index++) {
    if (text[index] === '\n' && text[index + 1] === '\n') emphasis = new Map()
    if (!open(index)) continue
    const char = text[index]
    if (EMPHASIS.test(char)) {
      let end = index
      while (end < text.length && open(end) && EMPHASIS.test(text[end])) end++
      const run = text.slice(index, end)
      const before = open(index - 1) ? text[index - 1] : undefined
      const after = open(end) ? text[end] : undefined
      index = end - 1
      if (!EMPHASIS_RUN.test(run)) continue
      const spaceBefore = before === undefined || /\s/.test(before)
      const spaceAfter = after === undefined || /\s/.test(after)
      if (spaceBefore && spaceAfter) continue
      // A run before a word opens emphasis and one after a word closes it; between two, it takes turns.
      const opening = spaceBefore ? true : spaceAfter ? false : !(emphasis.get(run) ?? false)
      emphasis.set(run, opening)
      if (spaceBefore || spaceAfter) continue
      const pair = (isCjk(before) && isLatin(after)) || (endsLatin(text, index - run.length, open) && isCjk(after))
      // Opening marks belong to what follows, closing marks to what comes before.
      if (pair) add(opening ? end - run.length : end)
      continue
    }
    if (!open(index + 1)) continue
    const after = text[index + 1]
    if ((isCjk(char) && isLatin(after)) || (isCjk(after) && endsLatin(text, index, open))) add(index + 1)
  }
  return positions
}

/** The text with the spaces of `cjkSpacePositions` put in. */
export function addCjkSpaces(text: string): string {
  const positions = cjkSpacePositions(text)
  let result = ''
  let last = 0
  for (const at of positions) {
    result += text.slice(last, at) + ' '
    last = at
  }
  return result + text.slice(last)
}
