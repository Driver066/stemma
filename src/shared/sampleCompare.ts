import type { SampleCheck } from './samples'

// Only whole numbers or decimal literals, including signs and exponents. A
// tolerance must never turn a changed label, identifier or separator into a match.
const NUMBER = /(?<![\p{L}\p{N}_.+-])[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?(?![\p{L}\p{N}_.+-])/gu

/** Keep decimal boundaries exact (e.g. |1.1 - 1| <= 0.1) and large integers distinct. */
function decimal(token: string): { units: bigint; power: number } | null {
  // Unusually long numbers still match literally. Bound the size of all arithmetic.
  if (token.length > 128) return null
  const [digits, exponent] = token.toLowerCase().split('e')
  const point = digits.indexOf('.')
  const power = Number(exponent ?? 0) - (point < 0 ? 0 : digits.length - point - 1)
  if (!Number.isInteger(power) || Math.abs(power) > 512) return null
  return { units: BigInt(digits.replace('.', '')), power }
}

/** Numeric tokens may differ in width. Track the two offsets separately. */
function difference(expected: string, actual: string, tolerance?: number): { i: number; j: number } | null {
  if (expected === actual) return null
  let i = 0
  let j = 0
  if (tolerance !== undefined && Number.isFinite(tolerance)) {
    const error = decimal(String(tolerance))
    const values = actual.matchAll(NUMBER)
    for (const left of expected.matchAll(NUMBER)) {
      const right = values.next().value
      if (!right || expected.slice(i, left.index) !== actual.slice(j, right.index)) break
      if (left[0] !== right[0]) {
        const a = decimal(left[0])
        const b = decimal(right[0])
        if (!a || !b || !error) break
        const scale = Math.min(a.power, b.power, error.power)
        const delta = a.units * 10n ** BigInt(a.power - scale) - b.units * 10n ** BigInt(b.power - scale)
        if ((delta < 0n ? -delta : delta) > error.units * 10n ** BigInt(error.power - scale)) break
      }
      i = left.index + left[0].length
      j = right.index + right[0].length
    }
  }
  while (i < expected.length && expected.codePointAt(i) === actual.codePointAt(j)) {
    const width = actual.codePointAt(j)! > 0xffff ? 2 : 1
    i += width
    j += width
  }
  return i === expected.length && j === actual.length ? null : { i, j }
}

/** Allow one terminal newline for a nonempty answer. Empty means exactly zero bytes. */
export function compareText(expected: string, actual: string, tolerance?: number): Omit<SampleCheck, 'path'> {
  const left = expected.replace(/\r\n?/g, '\n')
  const right = actual.replace(/\r\n?/g, '\n')
  const offsets = difference(left, right, tolerance)
  // Keep the trailing newline while locating differences: an extra blank line
  // starts *after* the common newline, not at the end of the preceding line.
  const optionalEnding = offsets && left && right && (
    (offsets.i === left.length && !left.endsWith('\n') && right.slice(offsets.j) === '\n') ||
    (offsets.j === right.length && !right.endsWith('\n') && left.slice(offsets.i) === '\n')
  )
  if (!offsets || optionalEnding) return { expected, actual, verdict: 'pass' }

  const prefix = right.slice(0, offsets.j).split('\n')
  const column = Array.from(prefix.at(-1)!).length + 1
  const expectedColumn = Array.from(left.slice(0, offsets.i).split('\n').at(-1)!).length + 1
  return {
    expected, actual, verdict: 'different', line: prefix.length, column,
    ...(expectedColumn === column ? {} : { expectedColumn })
  }
}
