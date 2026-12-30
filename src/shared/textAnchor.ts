/** Keep a short local anchor for a paragraph summary or task, never a copy of the note. */
export function fingerprint(text: string): string {
  let n = 0
  for (let i = 0; i < text.length; i++) n = (Math.imul(n, 31) + text.charCodeAt(i)) | 0
  return text.length + '.' + n
}

/** Recover an unchanged line after edits above it. Never guess between multiple matches. */
export function anchoredLine(doc: { lines: number; line(n: number): { text: string } }, line: number, anchor: string): number | null {
  // Even the old line number might now belong to a different, identical question.
  if (anchor === fingerprint('')) return line <= doc.lines && !doc.line(line).text ? line : null
  let found: number | null = null
  for (let i = 1; i <= doc.lines; i++) {
    const text = doc.line(i).text
    if (fingerprint(text) !== anchor || !text.trim()) continue
    if (found !== null) return null
    found = i
  }
  return found
}
