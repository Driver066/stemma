import { evaluate } from './evaluate'
import type { Value } from './evaluate'
import type { Expr } from './expression'

/**
 * Significant figures, as chemistry and lab courses count them: how many a
 * measured number has, and how many a result worked out from such numbers
 * keeps.
 *
 * - A number written with a decimal point, or with a unit after it, is
 *   measured: `2.50`, `0.0040`, `25\,\mathrm{mL}`. Zeros at the end of a
 *   whole number, as in `2500\,\mathrm{g}`, do not count.
 * - A whole number without a unit, such as the 2 of ½mv², is exact, and so
 *   are constants and units.
 * - Products, quotients, powers and roots keep the fewest figures of what
 *   goes in; sums and differences keep the last decimal place they all
 *   have; a logarithm keeps as many decimal places as its argument has
 *   figures, and a power of ten or of e as many figures as its exponent has
 *   decimal places, which is how pH is counted.
 */

export interface Significance {
  /** How many figures are significant; Infinity for an exact number. */
  figures: number
  /** The power of ten of the last significant figure: -2 for 2.50; -Infinity for an exact number. */
  place: number
}

export const EXACT: Significance = { figures: Infinity, place: -Infinity }

/** The significance of a measured number as written: `2.50`, `0.0040`, `2500`. */
export function writtenSignificance(text: string): Significance {
  const plain = text.trim().replace(/^[+-]/, '')
  const point = plain.indexOf('.')
  const decimals = point < 0 ? 0 : plain.length - point - 1
  const digits = plain.replace('.', '')
  const leading = digits.replace(/^0+/, '')
  if (leading === '') {
    // Zero: what is after the point is all that can be said.
    return { figures: Math.max(1, decimals), place: 0 - decimals }
  }
  if (point < 0) {
    // A whole number: zeros at its end only hold the place.
    const kept = leading.replace(/0+$/, '')
    return { figures: kept.length, place: leading.length - kept.length }
  }
  return { figures: leading.length, place: 0 - decimals }
}

function magnitude(value: number): number {
  return value === 0 || !Number.isFinite(value) ? 0 : Math.floor(Math.log10(Math.abs(value)))
}

function fromPlace(value: number, place: number): Significance {
  if (place === -Infinity) return EXACT
  return { figures: Math.max(1, magnitude(value) - place + 1), place }
}

/** A value's significance when it keeps so many figures. */
export function withFigures(value: number, figures: number): Significance {
  return fromFigures(value, figures)
}

function fromFigures(value: number, figures: number): Significance {
  if (figures === Infinity) return EXACT
  return { figures, place: magnitude(value) - figures + 1 }
}

const isExact = (significance: Significance): boolean => significance.figures === Infinity

/**
 * How many figures the value of an expression keeps. `known` holds the
 * significance of symbols given values earlier; those without one are
 * taken as exact.
 */
export function significanceOf(
  expr: Expr,
  values: ReadonlyMap<string, Value>,
  known: ReadonlyMap<string, Significance>
): Significance {
  const valueOf = (part: Expr): number => {
    try {
      return evaluate(part, values)
    } catch {
      return NaN
    }
  }

  const walk = (part: Expr, measured: boolean): Significance => {
    switch (part.kind) {
      case 'number':
        return measured || (part.text ?? '').includes('.') ? writtenSignificance(part.text ?? String(part.value)) : EXACT
      case 'symbol':
        return known.get(part.name) ?? EXACT
      case 'constant':
      case 'unit':
        return EXACT
      case 'negate':
        return walk(part.operand, measured)
      case 'add':
      case 'subtract': {
        const place = Math.max(walk(part.left, false).place, walk(part.right, false).place)
        return fromPlace(valueOf(part), place)
      }
      case 'multiply':
      case 'divide': {
        // A number with a unit is a measurement: in `25\,\mathrm{mL}` the 25 is.
        const unitAfter = part.kind === 'multiply' && startsWithUnit(part.right)
        const figures = Math.min(walk(part.left, unitAfter).figures, walk(part.right, false).figures)
        return fromFigures(valueOf(part), figures)
      }
      case 'power': {
        const base = walk(part.base, measured)
        const exponent = walk(part.exponent, false)
        if (isExact(exponent)) return fromFigures(valueOf(part), base.figures)
        // 10^{-4.74}: the decimal places of the exponent are the figures of the result.
        if (isExact(base)) return fromFigures(valueOf(part), Math.max(1, -exponent.place))
        return fromFigures(valueOf(part), Math.min(base.figures, exponent.figures))
      }
      case 'call': {
        const argument = walk(part.argument, false)
        if (isExact(argument)) return EXACT
        if (part.fn === 'log' || part.fn === 'ln') return fromPlace(valueOf(part), -argument.figures)
        if (part.fn === 'exp') return fromFigures(valueOf(part), Math.max(1, -argument.place))
        return fromFigures(valueOf(part), argument.figures)
      }
      case 'root':
        return fromFigures(valueOf(part), walk(part.radicand, false).figures)
      case 'factorial':
        return isExact(walk(part.operand, false)) ? EXACT : fromFigures(valueOf(part), walk(part.operand, false).figures)
      case 'sum': {
        // A sum keeps the last decimal place all its terms have, a product the fewest figures of its factors, as
        // written out term by term; the index is exact.
        const { index, lower, upper } = part
        if (index?.kind !== 'symbol' || !lower || !upper) return EXACT
        const [from, to] = [valueOf(lower), valueOf(upper)]
        if (!Number.isInteger(from) || !Number.isInteger(to) || to < from) return EXACT
        const each = (k: number): Significance =>
          significanceOf(part.term, new Map(values).set(index.name, k), new Map(known).set(index.name, EXACT))
        // Those of many terms from the first and the last few, which say as much for the usual terms.
        const ks = to - from <= 200 ? Array.from({ length: to - from + 1 }, (_, i) => from + i) : [from, from + 1, to - 1, to]
        const terms = ks.map(each)
        return part.product
          ? fromFigures(valueOf(part), Math.min(...terms.map((term) => term.figures)))
          : fromPlace(valueOf(part), Math.max(...terms.map((term) => term.place)))
      }
      default:
        return EXACT
    }
  }

  return walk(expr, false)
}

/**
 * The fewest figures of the measured numbers and symbols in an expression:
 * what a value solved for from an equation keeps.
 */
export function leastFigures(expr: Expr, known: ReadonlyMap<string, Significance>, measured = false): number {
  switch (expr.kind) {
    case 'number':
      return measured || (expr.text ?? '').includes('.') ? writtenSignificance(expr.text ?? String(expr.value)).figures : Infinity
    case 'symbol':
      return known.get(expr.name)?.figures ?? Infinity
    case 'multiply':
      return Math.min(leastFigures(expr.left, known, startsWithUnit(expr.right)), leastFigures(expr.right, known))
    default: {
      let least = Infinity
      for (const part of Object.values(expr)) {
        if (typeof part === 'object' && part !== null && 'kind' in part) least = Math.min(least, leastFigures(part as Expr, known))
      }
      return least
    }
  }
}

/** Whether an expression begins with a unit: `\mathrm{g}` or `\mathrm{g}/\mathrm{mol}`. */
function startsWithUnit(expr: Expr): boolean {
  if (expr.kind === 'unit') return true
  if (expr.kind === 'multiply' || expr.kind === 'divide') return startsWithUnit(expr.left)
  if (expr.kind === 'power') return startsWithUnit(expr.base)
  return false
}

/**
 * A number with as many significant figures as given, as LaTeX, keeping
 * zeros at its end: `0.500`, `1.50 \times 10^{3}`. A whole number whose
 * last figures would be zeros that hold the place is written with a power
 * of ten, so that they are not taken for significant.
 */
export function formatSignificant(value: number, figures: number): string {
  if (!Number.isFinite(value)) return String(value)
  const kept = Math.min(15, Math.max(1, Math.round(figures)))
  let exponent = value === 0 ? 0 : Math.floor(Math.log10(Math.abs(value)))
  let mantissa = Number((value / 10 ** exponent).toPrecision(kept))
  if (Math.abs(mantissa) >= 10) {
    mantissa /= 10
    exponent++
  }
  const scientific = exponent < -3 || exponent >= 6 || exponent >= kept
  if (!scientific) return value === 0 ? (0).toFixed(Math.max(0, kept - 1)) : (mantissa * 10 ** exponent).toFixed(Math.max(0, kept - 1 - exponent))
  const text = mantissa.toFixed(kept - 1)
  return exponent === 0 ? text : `${text} \\times 10^{${exponent}}`
}

/**
 * A value and its uncertainty as LaTeX: the uncertainty to one figure, or
 * two when its first is 1, and the value to the same decimal place, as
 * `2.48 \pm 0.05` or `(1.23 \pm 0.04) \times 10^{-3}`.
 */
export function formatUncertain(value: number, uncertainty: number): { text: string; grouped: boolean } {
  if (!(uncertainty > 0) || !Number.isFinite(uncertainty)) return { text: formatSignificant(value, 4), grouped: false }
  let place = magnitude(uncertainty)
  if (Math.round(uncertainty / 10 ** place) === 1 || uncertainty / 10 ** place < 2) place--
  const exponent = magnitude(value === 0 ? uncertainty : value)
  const shift = exponent < -3 || exponent >= 6 ? exponent : 0
  const decimals = Math.max(0, shift - place)
  // Both are rounded to the uncertainty's last figure, which may be left of the point: 24800 ± 500.
  const show = (number: number): string => ((Math.round(number / 10 ** place) * 10 ** place) / 10 ** shift).toFixed(decimals)
  const pair = `${show(value)} \\pm ${show(uncertainty)}`
  return shift === 0 ? { text: pair, grouped: false } : { text: `\\left(${pair}\\right) \\times 10^{${shift}}`, grouped: true }
}
