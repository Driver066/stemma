/** Exact fractions, for balancing equations without rounding. */

export interface Rational {
  num: bigint
  den: bigint
}

function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a
  b = b < 0n ? -b : b
  while (b !== 0n) [a, b] = [b, a % b]
  return a
}

export function rational(num: bigint | number, den: bigint | number = 1n): Rational {
  let n = BigInt(num)
  let d = BigInt(den)
  if (d === 0n) throw new RangeError('division by zero')
  if (d < 0n) {
    n = -n
    d = -d
  }
  const g = gcd(n, d) || 1n
  return { num: n / g, den: d / g }
}

export const ZERO = rational(0)
export const ONE = rational(1)

export function add(a: Rational, b: Rational): Rational {
  return rational(a.num * b.den + b.num * a.den, a.den * b.den)
}

export function sub(a: Rational, b: Rational): Rational {
  return rational(a.num * b.den - b.num * a.den, a.den * b.den)
}

export function mul(a: Rational, b: Rational): Rational {
  return rational(a.num * b.num, a.den * b.den)
}

export function div(a: Rational, b: Rational): Rational {
  return rational(a.num * b.den, a.den * b.num)
}

export function isZero(a: Rational): boolean {
  return a.num === 0n
}

export function toNumber(a: Rational): number {
  return Number(a.num) / Number(a.den)
}

/** Reads `2`, `1/2` or `0.5`; null for anything else. */
export function parseRational(text: string): Rational | null {
  const fraction = /^(\d+)\/(\d+)$/.exec(text)
  if (fraction) return Number(fraction[2]) === 0 ? null : rational(BigInt(fraction[1]), BigInt(fraction[2]))
  const decimal = /^(\d*)\.(\d+)$/.exec(text)
  if (decimal) {
    const scale = 10n ** BigInt(decimal[2].length)
    return rational(BigInt((decimal[1] || '0') + decimal[2]), scale)
  }
  return /^\d+$/.test(text) ? rational(BigInt(text)) : null
}

export function rationalText(a: Rational): string {
  return a.den === 1n ? String(a.num) : `${a.num}/${a.den}`
}

/**
 * The vectors that `matrix` sends to zero, worked out exactly: a basis of
 * its null space, one vector for each free column.
 */
export function nullSpace(matrix: readonly (readonly Rational[])[], columns: number): Rational[][] {
  const rows = matrix.map((row) => [...row])
  const pivots: number[] = []
  let rank = 0
  for (let column = 0; column < columns && rank < rows.length; column++) {
    const pivot = rows.findIndex((row, index) => index >= rank && !isZero(row[column]))
    if (pivot < 0) continue
    ;[rows[rank], rows[pivot]] = [rows[pivot], rows[rank]]
    const lead = rows[rank][column]
    rows[rank] = rows[rank].map((value) => div(value, lead))
    for (let index = 0; index < rows.length; index++) {
      if (index === rank || isZero(rows[index][column])) continue
      const factor = rows[index][column]
      rows[index] = rows[index].map((value, at) => sub(value, mul(factor, rows[rank][at])))
    }
    pivots.push(column)
    rank++
  }
  const basis: Rational[][] = []
  for (let free = 0; free < columns; free++) {
    if (pivots.includes(free)) continue
    const vector = Array.from({ length: columns }, () => ZERO)
    vector[free] = ONE
    pivots.forEach((column, row) => {
      vector[column] = sub(ZERO, rows[row][free])
    })
    basis.push(vector)
  }
  return basis
}

/** The smallest whole numbers in the same proportion as `vector`. */
export function wholeNumbers(vector: readonly Rational[]): bigint[] {
  const lcm = vector.reduce((acc, value) => (acc * value.den) / gcd(acc, value.den), 1n)
  const whole = vector.map((value) => (value.num * lcm) / value.den)
  const common = whole.reduce((acc, value) => gcd(acc, value), 0n) || 1n
  return whole.map((value) => value / common)
}
