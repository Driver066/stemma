import { parseUnitValue, sameDimension } from './formulas/unitTable'
import type { UnitValue } from './formulas/unitTable'
import type { Table } from './tableFormat'

const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/
export function numberOf(value: string): number | null {
  return numeric.test(value) && Number.isFinite(Number(value)) ? Number(value) : null
}

function unit(text: string): UnitValue | null {
  if (!text || text.length > 80 || /[a-zA-Z]\s+[a-zA-Z]/.test(text)) return null
  try {
    const result = parseUnitValue(text.replace(/[μµ]/g, 'u').replace(/·/g, '*').replace(/²/g, '^2').replace(/³/g, '^3'))
    return result.factor > 0 && Number.isFinite(result.factor) ? result : null
  } catch {
    return null
  }
}

function unwrapped(raw: string): string {
  // Highlight matches can wrap a reading that already contains bold or math.
  let text = raw.trim()
  for (;;) {
    const marker = /^(\*\*|==|\$)/.exec(text)?.[0]
    if (!marker || text.length <= 2 * marker.length || !text.endsWith(marker)) break
    text = text.slice(marker.length, -marker.length).trim()
  }
  return text
}

function quantity(raw: string) {
  const text = unwrapped(raw)
  const match = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s*(.*)$/.exec(text)
  if (!match || numberOf(match[1]) === null) return null
  const suffix = match[2]
  const parsed = unit(suffix)
  if (suffix && !parsed) return null
  return { number: match[1], suffix, parsed }
}

export interface Measurements {
  values: number[]
  unit: string
}

export function headerHint(header: string): string {
  return /[（(\[]([^（）()\[\]]+)[）)\]]$/.exec(header)?.[1]?.trim() ?? ''
}

/** Fits require a value at every position. Report the first offending cell
 * rather than dropping a blank and pairing readings from different rows. */
export function fitColumn(header: string, cells: string[]): Measurements | 'header' | number {
  const hint = headerHint(header)
  if (hint && !unit(hint)) return 'header'
  const missing = cells.indexOf('')
  if (missing >= 0) return missing
  const data = measurements(header, cells)
  if (data) return data
  // A bad dimension or a missing unit can only conflict with the header
  // or with the first reading, which supplies the fallback unit.
  return cells.findIndex(value => !measurements(header, [cells[0], value]))
}

/** Display a voltage/current slope in ohms alongside its table units. */
export function slopeUnits(slope: number, x: string, y: string): string {
  const group = (s: string) => /[*/·]/.test(s) ? '(' + s + ')' : s
  const units = x ? (group(y) || '1') + '/' + group(x) : y
  const a = unit(x), b = unit(y)
  if (a && b && sameDimension(a.dimension, parseUnitValue('A').dimension) && sameDimension(b.dimension, parseUnitValue('V').dimension)) {
    const ohms = slope * (b.factor / a.factor)
    if (Number.isFinite(ohms)) return units + ' = ' + Number(ohms.toPrecision(8)) + ' Ω'
  }
  return units
}

/** For a horizontal series, each bare reading uses its own column's
 * unit first, then the row label's. Never carry a unit across a gap. */
export function measurements(header: string, cells: string[], columnHeaders?: string[]): Measurements | null {
  const hint = headerHint(header)
  const headerUnit = unit(hint)
  let reference = headerUnit
  let label = reference ? hint : ''
  const values: number[] = []
  for (const [i, text] of cells.entries()) {
    if (!text) continue
    const item = quantity(text)
    if (!item) return null
    const columnHint = columnHeaders ? headerHint(columnHeaders[i]) : ''
    const columnUnit = unit(columnHint)
    if (item.parsed && columnUnit && !sameDimension(columnUnit.dimension, item.parsed.dimension)) return null
    const source = item.parsed ?? columnUnit ?? headerUnit
    if (!source) {
      if (reference) return null
      values.push(Number(item.number))
      continue
    }
    if (!reference) {
      if (values.length) return null
      reference = columnUnit ?? source
      label = columnUnit ? columnHint : item.suffix
    }
    if (!sameDimension(reference.dimension, source.dimension)) return null
    const converted = Number(item.number) * (source.factor / reference.factor)
    if (!Number.isFinite(converted)) return null
    values.push(converted)
  }
  return values.length ? { values, unit: label } : null
}

/** Keep a numeric first cell, including a formatted one. A number with
 * an unknown unit must not silently disappear as if it were a row name. */
export function rowReadings(table: Table, row: number, selected: number[]) {
  const first = unwrapped(table.rows[row][0])
  const label = /^[+-]?(?:\d|\.\d)/.test(first) ? '' : first
  const columns = label ? selected.filter((c) => c !== 0) : selected
  const values = columns.map((c) => table.rows[row][c])
  const data = measurements(label, values, columns.map((c) => table.rows[0][c]))
  return { label, columns, values, data }
}

/** Sample variance (n − 1) and type A standard uncertainty of the mean
 * for independent repeated measurements. One reading is insufficient. */
export function experiment(values: number[]) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const n = values.length
  let mean = 0, m2 = 0
  values.forEach((x, i) => {
    const delta = x - mean
    mean += delta / (i + 1)
    m2 += delta * (x - mean)
  })
  if (!Number.isFinite(mean) || !Number.isFinite(m2)) return null
  const median = n % 2 ? sorted[(n - 1) / 2] : sorted[n / 2 - 1] / 2 + sorted[n / 2] / 2
  const variance = n > 1 ? Math.max(0, m2 / (n - 1)) : null
  const deviation = variance === null ? null : Math.sqrt(variance)
  return { mean, median, variance, deviation, uncertainty: deviation === null ? null : deviation / Math.sqrt(n) }
}

export type Rule = 'high' | 'low' | 'above' | 'duplicate'
export function matching(values: number[], rule: Rule): Set<number> {
  const stats = experiment(values)
  if (!stats) return new Set()
  const max = values.reduce((a, b) => Math.max(a, b)), min = values.reduce((a, b) => Math.min(a, b))
  const seen = new Set<number>(), repeated = new Set<number>()
  for (const x of values) {
    if (seen.has(x)) repeated.add(x)
    seen.add(x)
  }
  return new Set(values.flatMap((x, i) =>
    (rule === 'high' ? x === max : rule === 'low' ? x === min : rule === 'above' ? x > stats.mean : repeated.has(x)) ? [i] : []
  ))
}

export interface Suggestion {
  kind: 'split' | 'example'
  column: number
  insert: boolean
  entries: { row: number; source: string; output: string[] }[]
}

/** A suggestion is a preview only. Never overwrite any existing example. */
export function suggest(table: Table, column: number, rows: number[]): Suggestion | null {
  const source = rows.filter((r) => table.rows[r][column])
  const parts = source.map((r) => quantity(table.rows[r][column]))
  if (source.length && parts.every((part) => part?.suffix)) {
    const entries = source.map((r, i) => ({
      row: r, source: table.rows[r][column], output: [parts[i]!.number, parts[i]!.suffix]
    }))
    const available = table.aligns.length > column + 2 && entries.every(({ row, output }) =>
      output.every((value, i) => !table.rows[row][column + 1 + i] || table.rows[row][column + 1 + i] === value))
    const pending = entries.filter(({ row, output }) =>
      !available || output.some((_, i) => !table.rows[row][column + i + 1]))
    if (pending.length) return { kind: 'split', column: column + 1, insert: !available, entries: pending }
  }
  if (column === 0) return null
  const examples = source.filter((r) => table.rows[r][column - 1])
  const empty = rows.filter((r) => table.rows[r][column - 1] && !table.rows[r][column])
  if (!examples.length || !empty.length) return null
  const fields = (text: string) => text.split(/[\s,，、;；\/:：_–-]+/).filter(Boolean)
  const extractors: ((s: string) => string)[] = [
    (s) => s.match(/\d+(?:\.\d+)?/)?.[0] ?? '',
    (s) => fields(s).at(-1) ?? '',
    ...fields(table.rows[examples[0]][column - 1]).slice(0, 16).map((_, i) => (s: string) => fields(s)[i] ?? '')
  ]
  const extract = extractors.find((fn) => examples.every((r) => fn(table.rows[r][column - 1]) === table.rows[r][column]))
  if (!extract) return null
  const entries = empty.flatMap((row) => {
    const source = table.rows[row][column - 1]
    const value = extract(source)
    return value && !value.includes('|') ? [{ row, source, output: [value] }] : []
  })
  return entries.length ? { kind: 'example', column, entries, insert: false } : null
}

export function applySuggestion(table: Table, suggestion: Suggestion, headers: string[]): void {
  const { column, entries, insert } = suggestion
  if (insert) {
    table.aligns.splice(column, 0, 'right', null)
    table.rows.forEach((row, i) => row.splice(column, 0, ...(i === 0 ? headers : ['', ''])))
  }
  for (const entry of entries) {
    entry.output.forEach((value, i) => {
      if (!table.rows[entry.row][column + i]) table.rows[entry.row][column + i] = value
    })
  }
}
