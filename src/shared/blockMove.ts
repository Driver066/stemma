/**
 * Moving a block of a note to another place, as its drag handle does in the
 * editor (blockDrag.ts): a block of the note's top level (a paragraph, a
 * heading, a whole list, a quote, a code block, a formula, a table) between
 * other such blocks, or an item of a list (with what is indented under it)
 * before or after another item, at that item's depth.
 *
 * Lines are counted from 0. A block keeps a blank line around it at the top
 * level; an item takes the indentation of its new place, and numbered lists
 * that the move touches are numbered again from their first number.
 */

export type BlockKind = 'block' | 'item'

export interface MovedBlock {
  kind: BlockKind
  /** Its first and last lines. */
  first: number
  last: number
  /** For an item, how far in its marker is, in characters. */
  indent: number
}

export interface DropPlace {
  /** The line it goes in front of; the number of lines for the end of the note. */
  line: number
  /** For an item, how far in it goes. */
  indent: number
  /** For an item, the blank before the items it goes among, as written (with any tabs); spaces if not given. */
  prefix?: string
  /** For an item, true at the end of a list (after its last item), where another list may start on the same line. */
  end?: boolean
}

const ORDERED_ITEM = /^([ \t]*)(\d{1,9})([.)])(?=[ \t]|$)/
/** Any item, bullet or numbered, at any depth. */
const ANY_ITEM = /^[ \t]*(?:[-*+]|\d{1,9}[.)])(?=[ \t]|$)/
/** A line that starts a block of its own: a heading, a quote, a fence, a table row or a rule. */
const BLOCK_START = /^[ \t]*(?:#{1,6}(?:[ \t]|$)|>|```|~~~|\||(?:[-*_][ \t]*){3,}$)/
/** An item's marker: its blank (1), the marker (2), and for a number, its digits (3) and `.` or `)` (4). */
const MARKER = /^([ \t]*)([-*+]|(\d{1,9})([.)]))(?=[ \t]|$)/

const blank = (line: string | undefined): boolean => line === undefined || line.trim() === ''
const indentOf = (line: string): number => /^[ \t]*/.exec(line)?.[0].length ?? 0

/** True if dropping `block` at `place` leaves the note as it is, or puts the block inside itself. */
export function isNoMove(lines: readonly string[], block: MovedBlock, place: DropPlace): boolean {
  if (place.line > block.first && place.line <= block.last) return true
  if (block.kind === 'item') {
    // Just after it, deeper in, is the end of its own sublist.
    if (place.line === block.last + 1 && place.indent > block.indent) return true
    return (place.line === block.first || place.line === block.last + 1) && place.indent === block.indent
  }
  if (place.line === block.first) return true
  // Right after the block, past the blank lines that follow it, is where it already is.
  let after = block.last + 1
  while (after < lines.length && blank(lines[after])) after++
  return place.line >= block.last + 1 && place.line <= after
}

/** Lines moved `by` characters in, or out as far as they have blank to lose. */
function reindent(lines: string[], by: number): string[] {
  if (by === 0) return lines
  return lines.map((line) => {
    if (blank(line)) return line
    if (by > 0) return ' '.repeat(by) + line
    const lead = indentOf(line)
    return line.slice(Math.min(lead, -by))
  })
}

/** The lines of the list whose items at `indent` are on or around line `at`: from its first line, and its items there. */
function listAround(
  lines: readonly string[],
  at: number,
  indent: number
): { start: number; end: number; items: RegExpExecArray[]; at: number[] } {
  const isItem = (index: number): RegExpExecArray | null => {
    const match = ORDERED_ITEM.exec(lines[index] ?? '')
    return match && match[1].length === indent ? match : null
  }
  // An item's kind of marker: its bullet, or the `.` or `)` after its number.
  // Another kind at the same depth starts another list.
  const markerOf = (index: number): string | null => {
    const match = new RegExp(`^[ \\t]{${indent}}([-*+]|\\d{1,9}([.)]))(?=[ \\t]|$)`).exec(lines[index] ?? '')
    return match ? (match[2] ?? match[1]) : null
  }
  // A line right under an item's text that starts nothing of its own goes on
  // with that text, however far in it is ("lazy" continuation).
  const lazy = (index: number): boolean => {
    const line = lines[index]
    if (line === undefined || index === 0 || blank(line) || blank(lines[index - 1])) return false
    return !ANY_ITEM.test(line) && !BLOCK_START.test(line)
  }
  const near = (index: number): boolean => blank(lines[index]) || indentOf(lines[index] ?? '') > indent || lazy(index)
  const from = Math.min(at, lines.length - 1)
  let marker: string | null = null
  for (let index = from; index >= 0 && marker === null; index--) {
    marker = markerOf(index)
    if (marker === null && !near(index)) break
  }
  for (let index = from + 1; index < lines.length && marker === null; index++) {
    marker = markerOf(index)
    if (marker === null && !near(index)) break
  }
  // A line of the list: one of its items, a blank line, or a line further in.
  const inList = (index: number): boolean => {
    const own = markerOf(index)
    return own !== null ? marker === null || own === marker : near(index)
  }
  let start = from
  while (start > 0 && inList(start - 1)) start--
  // A list starts with its first item, not with the text above it.
  while (marker !== null && start < from && markerOf(start) !== marker) start++
  const items: RegExpExecArray[] = []
  const places: number[] = []
  let end = start
  for (; end < lines.length && inList(end); end++) {
    const match = isItem(end)
    if (match) {
      items.push(match)
      places.push(end)
    }
  }
  return { start, end, items, at: places }
}

/** The number the numbered list around line `at` starts with, or null if there is none there. */
function listStart(lines: readonly string[], at: number, indent: number): number | null {
  const [first] = listAround(lines, at, indent).items
  return first ? Number(first[2]) : null
}

/** Numbers again the numbered list whose items at `indent` are on or around line `at`, from `start` (its first item's number if not given). */
function renumber(lines: string[], at: number, indent: number, start: number | null): void {
  const list = listAround(lines, at, indent)
  let number = start ?? (list.items[0] ? Number(list.items[0][2]) : 1)
  list.items.forEach((match, index) => {
    const line = list.at[index]
    const written = String(number)
    lines[line] = match[1] + written + lines[line].slice(match[1].length + match[2].length)
    // A number of another width moves what is indented under the item with it.
    const by = written.length - match[2].length
    const next = list.at[index + 1] ?? list.end
    if (by !== 0) {
      for (let under = line + 1; under < next; under++) {
        if (indentOf(lines[under]) > indent) lines[under] = reindent([lines[under]], by)[0]
      }
    }
    number++
  })
}

/**
 * The note's lines with `block` moved to `place`, and the line it now starts
 * on; null if the move changes nothing.
 */
export function moveBlock(source: readonly string[], block: MovedBlock, place: DropPlace): { lines: string[]; first: number } | null {
  if (isNoMove(source, block, place)) return null
  const lines = [...source]
  let moved = lines.slice(block.first, block.last + 1)
  if (block.kind === 'item') {
    const own = moved[0].slice(0, block.indent)
    moved =
      place.prefix !== undefined && place.prefix.length === place.indent && /^[ \t]*$/.test(place.prefix)
        ? moved.map((line) => (line.startsWith(own) && !blank(line) ? place.prefix + line.slice(own.length) : line))
        : reindent(moved, place.indent - block.indent)
    // Numbered lists keep the number they start with.
    const leftStart = listStart(lines, block.first, block.indent)
    // Whether the list it leaves keeps an item of its own (at its depth).
    const left = listAround(lines, block.first, block.indent)
    const kept = left.at.find((line) => line < block.first || line > block.last)
    // The list it joins, found before anything moves: the one whose item is
    // at the place, or, at the end of a list, the one just above it.
    const itemAt = (line: number): boolean =>
      new RegExp(`^[ \\t]{${place.indent}}(?:[-*+]|\\d{1,9}[.)])(?=[ \\t]|$)`).test(source[line] ?? '')
    const target = !place.end && itemAt(place.line) ? place.line : Math.max(0, place.line - 1)
    // It takes the kind of marker of the list it joins: its bullet, or the `.` or `)` after its number.
    let markerLine = target
    while (markerLine > 0 && !itemAt(markerLine) && (blank(source[markerLine]) || indentOf(source[markerLine]) > place.indent)) markerLine--
    const theirs = itemAt(markerLine) ? MARKER.exec(source[markerLine]) : null
    const ours = MARKER.exec(moved[0])
    if (theirs && ours && ours[1].length === place.indent) {
      const bullet = (match: RegExpExecArray): boolean => /^[-*+]$/.test(match[2])
      if (bullet(theirs) && bullet(ours)) moved[0] = ours[1] + theirs[2] + moved[0].slice(ours[0].length)
      else if (!bullet(theirs) && !bullet(ours)) moved[0] = ours[1] + ours[3] + theirs[4] + moved[0].slice(ours[0].length)
    }
    const sameList = place.indent === block.indent && listAround(source, target, place.indent).start === left.start
    const joinedStart = sameList ? leftStart : listStart(source, target, place.indent)
    lines.splice(block.first, moved.length)
    const at = place.line > block.last ? place.line - moved.length : place.line
    lines.splice(at, 0, ...moved)
    // The list it left, found by an item it kept, and the list it is in now.
    if (kept !== undefined) {
      let anchor = kept > block.last ? kept - moved.length : kept
      if (anchor >= at) anchor += moved.length
      renumber(lines, anchor, block.indent, leftStart)
    }
    // Numbering the list it left can move the list it is in now, under a
    // number that changed width: its depth is where its marker is now.
    renumber(lines, at, indentOf(lines[at]), joinedStart)
    return { lines, first: at }
  }

  // Out of its place, with the blank lines after it, or before it at the end.
  let from = block.first
  let to = block.last + 1
  while (to < lines.length && blank(lines[to])) to++
  if (to >= lines.length) {
    to = lines.length
    while (from > 0 && blank(lines[from - 1])) from--
  }
  // The note's own blank lines at its very end stay there.
  const trailing: string[] = []
  if (to === lines.length) {
    for (let index = lines.length - 1; index > block.last && blank(lines[index]); index--) trailing.push(lines[index])
  }
  lines.splice(from, to - from, ...trailing)
  let at = place.line >= to ? place.line - (to - from) + trailing.length : place.line
  if (place.line >= source.length) {
    // At the end, after the last line that is not blank.
    at = lines.length
    while (at > 0 && blank(lines[at - 1])) at--
    const inserted = at > 0 ? ['', ...moved] : moved
    lines.splice(at, 0, ...inserted)
    return { lines, first: at + inserted.length - moved.length }
  }
  const inserted = [...(at > 0 && !blank(lines[at - 1]) ? [''] : []), ...moved, ...(blank(lines[at]) ? [] : [''])]
  lines.splice(at, 0, ...inserted)
  return { lines, first: at + (inserted[0] === '' && moved[0] !== '' ? 1 : 0) }
}
