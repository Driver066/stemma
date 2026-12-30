import { leastSquares } from './plot/stats'
import { fitColumn, headerHint } from './tableAnalysis'
import { columnName, type Table } from './tableFormat'

/** Columns count from zero. Body rows count from one, with null for all
 * rows through the end of the table, including new ones. */
export interface FitRange {
  x: number
  y: number
  first: number
  last: number | null
}

interface Source extends FitRange {
  headers: string[]
  units: string[]
  stamp: string
}

type Problem = { problem: 'range' | 'constant' | 'numeric' }
  | { problem: 'cell'; row: number; column: number }

export interface Fit {
  source: Source
  points: string
  count: number
  slope: number
  intercept: number
  r2: number
}

const marker = '% table-fit '

// Recognize hand-edited coordinates without storing another copy of the
// data. Refresh touches only the comment and this one line.
function stamp(line: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < line.length; i++) hash = Math.imul(hash ^ line.charCodeAt(i), 0x01000193)
  return (hash >>> 0).toString(36)
}

/** In a plot, e is Euler's number. Keep the decimal literal exact. */
function literal(n: number): string {
  const [mantissa, power] = Math.abs(n).toString().split('e')
  if (!power) return String(n)
  const digits = mantissa.replace('.', '')
  const at = Number(power) + 1
  return (n < 0 ? '-' : '') + (at <= 0 ? '0.' + '0'.repeat(-at) + digits : digits.padEnd(at, '0'))
}

export function tableFit(table: Table, range: FitRange): Fit | Problem {
  const { x, y, first, last } = range
  const end = last ?? table.rows.length - 1
  if (end >= table.rows.length || end <= first || first < 1 || x === y ||
      ![x, y].every(c => c >= 0 && c < table.aligns.length)) return { problem: 'range' }
  const headers = [table.rows[0][x], table.rows[0][y]]
  const rows = table.rows.slice(first, end + 1)
  const column = (c: number) => fitColumn(table.rows[0][c], rows.map(row => row[c]))
  const a = column(x), b = column(y)
  if (typeof a !== 'object') return { problem: 'cell', column: x, row: a === 'header' ? 0 : first + a }
  if (typeof b !== 'object') return { problem: 'cell', column: y, row: b === 'header' ? 0 : first + b }
  for (const { values } of [a, b]) {
    const lo = values.reduce((u, v) => Math.min(u, v))
    const hi = values.reduce((u, v) => Math.max(u, v))
    if (lo === hi) return { problem: 'constant' }
    // With a large common offset both the mean and the plotted line can
    // lose the variation between readings to floating-point rounding.
    if (hi - lo < 1e-12 * Math.abs(lo)) return { problem: 'numeric' }
  }
  const pairs = a.values.map((v, i): [number, number] => [v, b.values[i]])
  const { slope, intercept, r } = leastSquares(pairs)
  if (![slope, intercept, r].every(Number.isFinite)) return { problem: 'numeric' }
  const points = 'S = \\{' + pairs.map(([u, v]) => '(' + literal(u) + ', ' + literal(v) + ')').join(', ') + '\\}'
  const source = { x, y, first, last, headers, units: [a.unit, b.unit], stamp: stamp(points) }
  return { source, points, count: pairs.length, slope, intercept, r2: r * r }
}

export function fitLines(fit: Fit): string[] {
  return [marker + JSON.stringify(fit.source), fit.points, '\\operatorname{scatter}(S), \\text{fit}']
}

/** Only this first-line plot comment creates a link. Treat it as note
 * content, including after a user has edited or pasted it. */
export function fitSource(line: string): Source | null {
  if (!line.startsWith(marker)) return null
  try {
    const src = JSON.parse(line.slice(marker.length)) as Source
    const pair = (value: unknown) => Array.isArray(value) && value.length === 2 && value.every(v => typeof v === 'string')
    if (!src || !pair(src.headers) || !pair(src.units) || typeof src.stamp !== 'string' ||
        ![src.x, src.y, src.first].every(n => Number.isSafeInteger(n) && n >= 0) ||
        src.x === src.y || src.first < 1 ||
        (src.last !== null && (!Number.isSafeInteger(src.last) || src.last <= src.first))) return null
    return src
  } catch {
    return null
  }
}

export function fitCaption(src: Source): string {
  return src.headers.map((name, i) => {
    const unit = src.units[i]
    const label = name || columnName(i ? src.y : src.x)
    return (i ? 'y' : 'x') + ' · ' + label + (unit && headerHint(name) !== unit ? ' (' + unit + ')' : '')
  }).join(' / ')
}

/** Resolve only the adjacent, matching table. Never rebind silently when
 * a column has moved, even if both columns are numeric. */
export function checkFit(src: Source, points: string, table: Table | null): 'detached' | 'edited' | 'invalid' | 'current' | Fit {
  if (stamp(points) !== src.stamp) return 'edited'
  if (!table || src.headers[0] !== table.rows[0][src.x] || src.headers[1] !== table.rows[0][src.y]) return 'detached'
  const result = tableFit(table, src)
  if ('problem' in result) return 'invalid'
  return points === result.points && src.units.every((u, i) => u === result.source.units[i]) ? 'current' : result
}
