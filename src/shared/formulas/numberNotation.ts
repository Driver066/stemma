import type { Token } from './latex'

export interface MixedNumber {
  from: number
  to: number
  whole: string
  top: string
  bottom: string
}

const digit = (token?: Token): boolean => !!token && /^[0-9]$/.test(token.text)

function digits(tokens: Token[], start: number): string {
  let text = ''
  while (digit(tokens[start])) text += tokens[start++].text
  return text
}

/** An integer group, including the implied braces of \frac12 or \dot3. */
function group(tokens: Token[], start: number): string | null {
  if (tokens[start]?.text !== '{') return null
  const number = digits(tokens, start + 1)
  return number && tokens[start + number.length + 1]?.text === '}' ? number : null
}

/**
 * A whole number and a proper numeric fraction could be a product or a mixed number.
 * Keep algebraic factors such as 2\frac{x}{3}, 2\frac12 mv^2 and x^2\frac12 as products.
 * Do this before TeX spaces in 2 1/3 disappear into 21/3.
 */
export function mixedNumberAt(source: string, tokens: Token[], start: number): MixedNumber | 'gap' | null {
  if (!digit(tokens[start])) return null
  let at = start + 1
  let gap = -1
  while (digit(tokens[at])) {
    if (tokens[at].from > tokens[at - 1].to) gap = at
    at++
  }
  let top: string | null
  let bottom: string | null
  let wholeEnd = at
  if (/^\\[dt]?frac$/.test(tokens[at]?.text)) {
    const previous = tokens[start - 1]?.text
    if (previous && !/^[=+\-*/<>{([|]$/.test(previous) && !/^\\(?:approx|pm|mp|times|cdot|div|leq?|geq?|l?[vV]ert|[|{]|lparen|lbrack)$/.test(previous)) return null
    top = group(tokens, at + 1)
    if (!top) return null
    bottom = group(tokens, at + 3 + top.length)
    if (!bottom) return null
    at += 5 + top.length + bottom.length
    const next = tokens[at]?.text
    if (next && !/^(?:[=+\-*/<>,;)}\]|]|\\(?:r?[vV]ert|[|}]|rparen|rbrack|approx|pm|mp|times|cdot|div|leq?|geq?|mathrm|text|%|implies))$/.test(next)) return null
  } else if (gap > start && tokens[at]?.text === '/') {
    wholeEnd = gap
    top = digits(tokens, gap)
    // Keep explicitly grouped thousands in e.g. 1\,234/567. Malformed slash
    // fractions must not fall through to concatenation (2 3/2 becoming 23/2).
    if (top.length === 3 && /^\d{1,3}(?:\s+\d{3}){2,}$/.test(source.slice(tokens[start].from, tokens[at - 1].to))) return null
    if (top.length === 3 && /\\[, ]/.test(source.slice(tokens[gap - 1].to, tokens[gap].from))) return null
    bottom = digits(tokens, at + 1)
    if (!bottom || /^[.^!]$/.test(tokens[at + 1 + bottom.length]?.text)) return 'gap'
    at += 1 + bottom.length
  } else return null
  const whole = tokens.slice(start, wholeEnd).map((token) => token.text).join('')
  if (Number(whole) === 0 || Number(top) === 0 || !(Number(top) < Number(bottom))) return wholeEnd === gap ? 'gap' : null
  return { from: tokens[start].from, to: tokens[at - 1].to, whole, top, bottom }
}

const accent = (token?: Token): boolean => !!token && /^\\(?:dot|bar|overline)$/.test(token.text)

/** The repeating part of 0.1\overline{6} or 0.\dot1 2\dot3, as an exact reduced quotient. */
export function repeatingDecimal(prefix: string, tokens: Token[], start: number): { numerator: number; denominator: number; end: number } | null | 'invalid' {
  if (!prefix.includes('.') || !accent(tokens[start])) return null
  const first = group(tokens, start + 1)
  if (!first) return digit(tokens[start + 2]) ? 'invalid' : null // \dot x and \overline z remain symbols
  let end = start + 3 + first.length
  let period = first
  if (tokens[start].text === '\\dot') {
    const middle = digits(tokens, end)
    const last = end + middle.length
    if (tokens[last]?.text === '\\dot') {
      const final = group(tokens, last + 1)
      if (final && final.length === 1 && first.length === 1) {
        period += middle + final
        end = last + 4
      }
    }
  }
  if (digit(tokens[end]) || tokens[end]?.text === '.' || (accent(tokens[end]) && group(tokens, end + 1))) return 'invalid'
  // Bound the cost of BigInt on pasted input. The expression tree stores safe integer operands.
  if (prefix.length + period.length > 100) return 'invalid'
  const head = prefix.replace('.', '')
  const numerator = BigInt(head + period) - BigInt(head || '0')
  const denominator = 10n ** BigInt(prefix.length - prefix.indexOf('.') - 1) * (10n ** BigInt(period.length) - 1n)
  let a = numerator
  let b = denominator
  while (b) [a, b] = [b, a % b]
  if (numerator / a > Number.MAX_SAFE_INTEGER || denominator / a > Number.MAX_SAFE_INTEGER) return 'invalid'
  return { numerator: Number(numerator / a), denominator: Number(denominator / a), end }
}
