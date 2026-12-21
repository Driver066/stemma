const DOLLAR = 0x24
const BACKSLASH = 0x5c

const isSpace = (char: string): boolean => /\s/.test(char)
const isDigit = (code: number): boolean => code >= 48 && code <= 57

/**
 * In "$5. Find $x$" the second dollar starts a formula. Only favor that
 * reading after an amount and a word boundary, with another dollar ahead.
 * A trailing space alone is allowed in a formula while it is being edited.
 */
function priceBeforeMath(text: string, start: number, end: number, to: number): boolean {
  if (!isDigit(text.charCodeAt(start)) && text[start] !== '.') return false
  if (/[\s,.;:!?，。；：！？]/.test(text[end + 1])) return false
  const before = text[end - 1]
  if (!/[\s,;:，。；：|]/.test(before)) return false
  const body = text.slice(start, end)
  // A bar can be a table separator, but an absolute value can also end in one.
  const amount = before === '|' ? /^[\d,.]+\|$/ : /^\.?\d[\d,.]*[\s,;:，。；：]/
  if (!amount.test(body)) return false
  const next = text.indexOf('$', end + 1)
  return next !== -1 && next < to
}

/**
 * The end of the math that opens with the dollar at `pos`, by the rules of
 * inline math (mathSyntax.ts), or -1 if no math opens there.
 */
export function mathEnd(text: string, pos: number, to = text.length): number {
  if (text.charCodeAt(pos) !== DOLLAR) return -1
  const width = text.charCodeAt(pos + 1) === DOLLAR ? 2 : 1
  const start = pos + width
  if (start >= to || (width === 1 && isSpace(text[start]))) return -1
  for (let index = start; index < to; index++) {
    const code = text.charCodeAt(index)
    if (code === BACKSLASH) {
      index++
      continue
    }
    if (code !== DOLLAR) continue
    if (index === start) return -1
    if (width === 2) {
      if (index + 1 >= to || text.charCodeAt(index + 1) !== DOLLAR) continue
    } else if (index + 1 < to) {
      // A single dollar before a digit cannot close math. Do not scan past
      // it into the following price or formula to find another closing mark.
      if (isDigit(text.charCodeAt(index + 1))) return -1
      if (priceBeforeMath(text, start, index, to)) return -1
    }
    return index + width
  }
  return -1
}
