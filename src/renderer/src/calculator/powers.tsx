import type { ReactNode } from 'react'

/**
 * In show()'s history text, binary operators other than ^ have spaces around
 * them. Keep calls, parenthesized expressions and chained powers together.
 */
function endOfPower(text: string, start: number): number {
  let level = 0
  let at = start
  for (; at < text.length; at++) {
    const char = text[at]
    if (level === 0 && ' ,)×'.includes(char)) break
    if (char === '(') level++
    if (char === ')') level--
  }
  return at
}

/**
 * History keeps carets, while results and units use superscript characters.
 * Raise ordinary digits together so that each doesn't take a full mono cell.
 */
export function withPowers(text: string, depth = 0): ReactNode {
  // Keep further powers readable when the exponent is already a superscript of a superscript.
  if (!text || depth >= 2) return text
  const parts: ReactNode[] = []
  let start = 0
  for (const match of text.matchAll(/\^|⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+(?:·[⁰¹²³⁴⁵⁶⁷⁸⁹]+)?/g)) {
    const at = match.index
    if (at < start) continue
    const caret = match[0] === '^'
    const end = caret ? endOfPower(text, at + 1) : at + match[0].length
    const power = caret ? text.slice(at + 1, end) : match[0].normalize('NFKC').replace('·', '.')
    if (!power) continue
    parts.push(text.slice(start, at))
    parts.push(
      <sup key={at} className={caret ? undefined : 'calc-numeric-power'}>
        {caret ? withPowers(power, depth + 1) : power}
      </sup>
    )
    start = end
  }
  if (!start) return text
  parts.push(text.slice(start))
  return parts
}
