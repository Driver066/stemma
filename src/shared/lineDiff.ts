/**
 * The lines two texts differ by, for showing a snapshot against the text
 * as it is now in File History.
 */

export interface DiffLine {
  kind: 'same' | 'added' | 'removed'
  text: string
}

/** Beyond this many lines in the part that differs, it shows as all removed and all added. */
const MAX_COMPARED = 3000

/**
 * The lines of `after` against those of `before`: kept, added and removed
 * lines in order, by the longest run of lines the two share.
 */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before.split('\n')
  const b = after.split('\n')
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
  }
  const head = a.slice(0, start).map((text): DiffLine => ({ kind: 'same', text }))
  const tail = a.slice(endA).map((text): DiffLine => ({ kind: 'same', text }))
  const midA = a.slice(start, endA)
  const midB = b.slice(start, endB)
  if (midA.length * midB.length > MAX_COMPARED * MAX_COMPARED || midA.length > MAX_COMPARED || midB.length > MAX_COMPARED) {
    return [
      ...head,
      ...midA.map((text): DiffLine => ({ kind: 'removed', text })),
      ...midB.map((text): DiffLine => ({ kind: 'added', text })),
      ...tail
    ]
  }
  // lengths[i][j]: the longest common run of midA from i and midB from j.
  const width = midB.length + 1
  const lengths = new Uint32Array((midA.length + 1) * width)
  for (let i = midA.length - 1; i >= 0; i--) {
    for (let j = midB.length - 1; j >= 0; j--) {
      lengths[i * width + j] =
        midA[i] === midB[j] ? lengths[(i + 1) * width + j + 1] + 1 : Math.max(lengths[(i + 1) * width + j], lengths[i * width + j + 1])
    }
  }
  const middle: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < midA.length && j < midB.length) {
    if (midA[i] === midB[j]) {
      middle.push({ kind: 'same', text: midA[i] })
      i++
      j++
    } else if (lengths[(i + 1) * width + j] >= lengths[i * width + j + 1]) middle.push({ kind: 'removed', text: midA[i++] })
    else middle.push({ kind: 'added', text: midB[j++] })
  }
  while (i < midA.length) middle.push({ kind: 'removed', text: midA[i++] })
  while (j < midB.length) middle.push({ kind: 'added', text: midB[j++] })
  return [...head, ...middle, ...tail]
}

/** How many lines were added and removed. */
export function diffCounts(lines: DiffLine[]): { added: number; removed: number } {
  let added = 0
  let removed = 0
  for (const line of lines) {
    if (line.kind === 'added') added++
    else if (line.kind === 'removed') removed++
  }
  return { added, removed }
}

/** Minimal line range that applies one displayed group, in the current document's coordinates. */
export function restoreChange(lines: DiffLine[], start: number): { from: number; to: number; insert: string } {
  let from = 0
  for (let i = 0; i < start; i++) if (lines[i].kind !== 'added') from += lines[i].text.length + 1
  let to = from
  const restored: string[] = []
  let end = start
  while (end < lines.length && lines[end].kind !== 'same') {
    const line = lines[end++]
    if (line.kind === 'added') restored.push(line.text)
    else to += line.text.length + 1
  }
  // Include a following newline, or the preceding one at EOF (including
  // the case where the only change is the final newline).
  if (end < lines.length) return { from, to, insert: restored.map((s) => s + '\n').join('') }
  return {
    from: Math.max(0, from - 1),
    to: Math.max(0, to - 1),
    insert: (from && restored.length ? '\n' : '') + restored.join('\n')
  }
}
