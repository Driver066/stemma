import type { Table } from './tableFormat'

const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/
export function numberOf(value: string): number | null {
  return numeric.test(value) && Number.isFinite(Number(value)) ? Number(value) : null
}

/** Stable, whole-row sort. Empty values stay at the end in either direction. */
export function sortBody(table: Table, column: number, descending: boolean, locale: string): void {
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' })
  const rows = table.rows.slice(1)
  const numbers = rows.every((row) => !row[column] || numberOf(row[column]) !== null)
  rows.sort((a, b) => {
    const left = a[column], right = b[column]
    if (!left || !right) return Number(!left) - Number(!right)
    const order = numbers ? Number(left) - Number(right) : collator.compare(left, right)
    return descending ? -order : order
  })
  table.rows = [table.rows[0], ...rows]
}

export function moveAxis(table: Table, column: boolean, from: number, to: number): void {
  function move<T>(values: T[]): void {
    values.splice(to, 0, values.splice(from, 1)[0])
  }
  if (column) {
    move(table.aligns)
    for (const row of table.rows) move(row)
  } else if (from && to) move(table.rows)
}

const digits = '零一二三四五六七八九'
const chinese = Array.from({ length: 100 }, (_, i) => {
  if (i < 10) return digits[i]
  return (i >= 20 ? digits[Math.floor(i / 10)] : '') + '十' + (i % 10 ? digits[i % 10] : '')
})

/** Extrapolate only when every seed agrees. Otherwise repeat the block. */
export function series(seed: string[]): (index: number) => string {
  const repeat = (i: number) => seed[i % seed.length]
  if (seed.length < 2) return repeat
  if (seed.every((s) => /^\d{4}-\d\d-\d\d$/.test(s))) {
    const times = seed.map(Date.parse)
    const step = times[1] - times[0]
    if (times.every((time, i) => time === times[0] + step * i && new Date(time).toISOString().startsWith(seed[i]))) {
      return (i) => new Date(times[0] + step * i).toISOString().slice(0, 10)
    }
    return repeat
  }
  const fields = seed.map((s) => /^([^\d.]*?)([+-]?\d+(?:\.\d+)?|[零一二三四五六七八九十]+)([^\d.]*)$/.exec(s))
  const first = fields[0]
  if (!first || fields.some((m) => !m || first[1] !== m[1] || first[3] !== m[3])) return repeat
  const han = chinese.includes(first[2])
  const parts = fields.map((m) => m![2])
  const values = parts.map((s) => han ? chinese.indexOf(s) : Number(s))
  const step = values[1] - values[0]
  if (values.some((n, i) => !Number.isFinite(n) || (han && n < 0) ||
    Math.abs(values[0] + i * step - n) > 1e-10 * Math.max(1, Math.abs(n)))) return repeat
  const decimals = Math.max(...parts.map((s) => s.split('.')[1]?.length ?? 0))
  const pad = /^0\d/.test(parts[0]) ? parts[0].length : 0
  if (decimals > 14 || values.some((n) => Math.abs(n) > Number.MAX_SAFE_INTEGER)) return repeat
  return (i) => {
    const n = values[0] + i * step
    const text = han ? chinese[n] ?? String(n) : n.toFixed(decimals).padStart(pad, '0')
    return first[1] + text + first[3]
  }
}

export function fillSeries(lines: string[][], start: number, end: number, copy: boolean): void {
  for (const line of lines) {
    const seed = line.slice(start, end + 1)
    const value = copy ? (i: number) => seed[i % seed.length] : series(seed)
    for (let i = end + 1; i < line.length; i++) line[i] = value(i - start)
  }
}

export interface Summary {
  count: number
  empty: number
  unique: number
  sum?: number
  mean?: number
  min?: number
  max?: number
}

export function summarize(cells: string[]): Summary {
  const values = cells.filter(Boolean)
  const result = { count: values.length, empty: cells.length - values.length, unique: new Set(values).size }
  const numbers = values.map(numberOf)
  if (!numbers.length || !numbers.every((n): n is number => n !== null)) return result
  const sum = numbers.reduce((a, b) => a + b, 0)
  if (!Number.isFinite(sum)) return result
  return {
    ...result, sum, mean: sum / numbers.length,
    min: numbers.reduce((a, b) => Math.min(a, b)), max: numbers.reduce((a, b) => Math.max(a, b))
  }
}
