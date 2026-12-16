import type { EditorView } from '@codemirror/view'
import type { Table } from '../../../shared/tableFormat'
import { measurements, rowReadings, type Measurements } from '../../../shared/tableAnalysis'
import { fillSeries, moveAxis, sortBody, summarize } from '../../../shared/tableSeries'
import type { Summary } from '../../../shared/tableSeries'
import { getLocale, t } from '../i18n'
import { bounds, contains, gridEdit, readGrid, selectedColumns, selectedRow } from './tableRanges'
import type { GridRange, Point } from './tableRanges'
import { editCells } from './tableCells'

export function columnName(index: number): string {
  let name = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name
  return name
}

export function button(label: string, text: string, click: (event: MouseEvent) => void): HTMLButtonElement {
  const item = document.createElement('button')
  item.type = 'button'
  item.title = label
  item.setAttribute('aria-label', label)
  item.textContent = text
  item.onclick = click
  return item
}

function at(range: GridRange, anchor: Point, head = anchor): GridRange {
  return { ...range, anchor, head, extra: [] }
}

export function summaryBox(view: EditorView, range: GridRange): HTMLElement | null {
  const table = readGrid(view.state, range)
  if (!table) return null
  const box = document.createElement('div')
  box.className = 'grid-summary'
  const columns = selectedColumns(range)
  const add = (name: string, values: string[], data: Measurements | null): void => {
    const info = summarize(values, data)
    const line = document.createElement('div')
    const heading = document.createElement('b')
    heading.textContent = name + (data?.unit ? ' · ' + data.unit : '')
    line.append(heading)
    for (const key of Object.keys(info) as (keyof Summary)[]) {
      if (key === 'empty' && !info[key]) continue
      const value = String(Number(info[key]!.toPrecision(12)))
      const item = button(t(`grid.${key}`) + ' · ' + t('grid.copyStat'), '', () => {
        void navigator.clipboard.writeText(value)
      })
      const label = document.createElement('span')
      label.textContent = t(`grid.${key}`)
      item.append(label, value)
      line.append(item)
    }
    box.append(line)
  }
  const row = selectedRow(range, columns)
  if (row !== null) {
    const { values, data } = rowReadings(table, row, columns)
    add(t('grid.rowName', { n: String(row + 1) }), values, data)
  } else {
    for (const c of columns) {
      const values = table.rows.slice(1).flatMap((row, i) => contains(range, i + 1, c) ? [row[c]] : [])
      if (values.length) add(columnName(c), values, measurements(table.rows[0][c], values))
    }
  }
  return box.childElementCount ? box : null
}

/** Manages only the gesture in progress. Releasing outside the grid cancels it. */
export class GridActions {
  private gesture?: AbortController
  private marked: Element[] = []

  constructor(private readonly view: EditorView) {}

  cancel = (): void => {
    this.gesture?.abort()
    this.gesture = undefined
    this.unmark()
  }

  private unmark(): void {
    for (const cell of this.marked) cell.classList.remove('grid-target')
    this.marked = []
  }

  private drag(grid: HTMLTableElement, preview: (point: Point, release: boolean, copy: boolean) => void): void {
    this.cancel()
    this.gesture = new AbortController()
    const { signal } = this.gesture
    const state = this.view.state
    const track = (event: MouseEvent): void => {
      const done = event.type === 'mouseup'
      this.unmark()
      if (done || state.doc !== this.view.state.doc || !grid.isConnected) this.cancel()
      if (signal.aborted && !done) return
      if (state.doc !== this.view.state.doc || !grid.isConnected) return
      const x = event.clientX, y = event.clientY
      const rect = grid.getBoundingClientRect()
      if (x < rect.left - 15 || y < rect.top - 15 || x > rect.right || y > rect.bottom) return
      const row = [...grid.rows].findIndex((r) => r.getBoundingClientRect().bottom >= y)
      const column = [...grid.rows[0].cells].findIndex((c) => c.getBoundingClientRect().right >= x)
      if (row >= 0 && column >= 0) preview({ row, column }, done, event.altKey)
    }
    window.addEventListener('mousemove', track, { signal, capture: true })
    window.addEventListener('mouseup', track, { signal, capture: true })
    window.addEventListener('blur', this.cancel, { signal })
    window.addEventListener('keydown', (event) => { if (event.key === 'Escape') this.cancel() }, { signal })
  }

  private mark(cell: Element): void {
    cell.classList.add('grid-target')
    this.marked.push(cell)
  }

  private commit(range: GridRange, table: Table, next: GridRange): void {
    const spec = gridEdit(this.view.state, range, table, next)
    if (!spec) return
    // Supply the new end explicitly when a handle acts on an inactive table.
    const changes = this.view.state.changes(spec.changes ?? [])
    const to = changes.mapPos(range.to, 1)
    this.view.dispatch(spec, { effects: editCells.of({ from: range.from, to }), sequential: true })
    this.view.focus()
  }

  append(range: GridRange, column: boolean): void {
    const table = readGrid(this.view.state, range)
    if (!table) return
    const point = { row: column ? 0 : table.rows.length, column: column ? table.aligns.length : 0 }
    if (column) {
      table.aligns.push(null)
      for (const row of table.rows) row.push('')
    } else table.rows.push(Array<string>(table.aligns.length).fill(''))
    this.commit(range, table, at(range, point))
  }

  move(grid: HTMLTableElement, range: GridRange, column: boolean, from: number): void {
    if (!column && from === 0) return
    this.drag(grid, (point, release) => {
      const to = column ? point.column : point.row
      if (to === from || (!column && to === 0)) return
      if (!release) {
        if (column) for (const row of grid.rows) this.mark(row.cells[to])
        else this.mark(grid.rows[to])
        return
      }
      const table = readGrid(this.view.state, range)
      if (!table) return
      moveAxis(table, column, from, to)
      this.commit(range, table, column
        ? at(range, { row: 0, column: to }, { row: table.rows.length - 1, column: to })
        : at(range, { row: to, column: 0 }, { row: to, column: table.aligns.length - 1 }))
    })
  }

  sort(range: GridRange, descending: boolean): void {
    const table = readGrid(this.view.state, range)
    if (!table) return
    const column = range.anchor.column
    sortBody(table, column, descending, getLocale())
    this.commit(range, table, at(range, { row: 0, column }, { row: table.rows.length - 1, column }))
  }

  fillHandle(grid: HTMLTableElement, range: GridRange): void {
    const { bottom, right } = bounds(range)
    this.drag(grid, (point, release, copy) => {
      if (point.row <= bottom && point.column <= right) return
      const down = point.row - bottom >= point.column - right
      const to = down ? point.row : point.column
      if (release) this.fill(range, down, to, copy)
      else {
        const { left, top } = bounds(range)
        for (let r = down ? bottom + 1 : top; r <= (down ? to : bottom); r++) {
          for (let c = down ? left : right + 1; c <= (down ? right : to); c++) this.mark(grid.rows[r].cells[c])
        }
      }
    })
  }

  fill(range: GridRange, down: boolean, to: number, copy: boolean): void {
    const table = readGrid(this.view.state, range)
    if (!table) return
    const { top, left, bottom, right } = bounds(range)
    const start = down ? top : left
    const end = down ? bottom : right
    const lines = down
      ? table.aligns.slice(left, right + 1).map((_, i) => table.rows.slice(0, to + 1).map((row) => row[left + i]))
      : table.rows.slice(top, bottom + 1).map((row) => row.slice(0, to + 1))
    const count = lines.reduce((n, line) => n + line.slice(end + 1).filter(Boolean).length, 0)
    if (count && !window.confirm(t('grid.fillReplace', { count: String(count) }))) return
    fillSeries(lines, start, end, copy)
    lines.forEach((line, i) => line.forEach((value, j) => {
      if (down) table.rows[j][left + i] = value
      else table.rows[top + i][j] = value
    }))
    this.commit(range, table, at(range, { row: top, column: left }, { row: down ? to : bottom, column: down ? right : to }))
  }
}
