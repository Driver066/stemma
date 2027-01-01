import { EditorView, ViewPlugin } from '@codemirror/view'
import type { ViewUpdate } from '@codemirror/view'
import type { TransactionSpec } from '@codemirror/state'
import { columnName, type Align } from '../../../shared/tableFormat'
import { GridAnalysis } from './gridAnalysis'
import { button, GridActions, summaryBox } from './gridActions'
import { TABLE_LINK } from './linkClick'
import { t } from '../i18n'
import { cellTable, editCells, isTableInput, revealCell, startCell } from './tableCells'
import { cellAt, cellOfTable } from './tablePlaces'
import {
  alignGrid, bounds, contains, copyGrid, formatGrid, gridRange, parseClipboard, pasteGrid,
  readGrid, selectedColumns, selectedRow, selectGrid
} from './tableRanges'
import type { GridRange } from './tableRanges'
import './tableControls.css'

export const gridSources = new WeakMap<HTMLElement, () => { from: number; text: string }[]>()

const gridType = 'application/x-stemma-grid'

const arrows: Record<string, [number, number]> = {
  ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0]
}

function stop(event: Event): void {
  event.preventDefault()
  event.stopImmediatePropagation()
}

function hit(target: EventTarget | null): GridRange | null {
  const cell = target instanceof Element && target.closest<HTMLTableCellElement>('th, td')
  if (!cell || !(cell.parentElement instanceof HTMLTableRowElement)) return null
  const holder = cell.closest<HTMLElement>('.cm-table-preview')
  const lines = holder && gridSources.get(holder)?.()
  if (!lines?.length || cell.closest('table') !== holder?.querySelector('table')) return null
  const last = lines.at(-1)!
  const anchor = { row: cell.parentElement.rowIndex, column: cell.cellIndex }
  return { from: lines[0].from, to: last.from + last.text.length, anchor, head: anchor, extra: [] }
}

class TableControls {
  private readonly overlay = document.createElement('div')
  private readonly events = new AbortController()
  private frame = 0
  private readonly actions: GridActions
  private readonly analysis: GridAnalysis
  private drag: GridRange | null = null
  private hover: GridRange | null = null
  private painted: Element[] = []

  constructor(readonly view: EditorView) {
    this.analysis = new GridAnalysis(view)
    this.actions = new GridActions(view)
    this.overlay.className = 'table-tools'
    this.overlay.onmousedown = (event) => event.preventDefault()
    const options = { capture: true, signal: this.events.signal }
    view.dom.addEventListener('mousedown', this.down, options)
    view.dom.addEventListener('keydown', this.key, options)
    view.dom.addEventListener('copy', this.copy, options)
    view.dom.addEventListener('cut', this.copy, options)
    view.dom.addEventListener('paste', this.paste, options)
    view.dom.addEventListener('contextmenu', this.context, options)
    view.dom.addEventListener('mousemove', this.move, options)
    view.dom.addEventListener('mouseleave', this.leave, options)
    this.overlay.addEventListener('mouseleave', this.leave, options)
    window.addEventListener('mouseup', () => { this.drag = null }, options)
    window.addEventListener('blur', () => { this.drag = null }, { signal: this.events.signal })
    window.addEventListener('scroll', (event) => {
      // Scrolling a long summary or the analysis preview must not rebuild it.
      if (event.target instanceof Node && this.overlay.contains(event.target)) return
      if (this.hover || this.view.state.field(cellTable, false)) this.schedule()
    }, options)
    view.dom.addEventListener('focusout', this.schedule, options)
    view.dom.addEventListener('focusin', this.schedule, options)
    window.addEventListener('resize', this.schedule, options)
    this.schedule()
  }

  destroy(): void {
    this.analysis.close()
    this.actions.cancel()
    this.events.abort()
    cancelAnimationFrame(this.frame)
    this.overlay.remove()
    this.clearPaint()
  }

  update(update: ViewUpdate): void {
    if (update.docChanged || update.viewportChanged) this.hover = null
    if (update.docChanged || update.selectionSet || update.geometryChanged || update.focusChanged ||
        update.startState.field(gridRange) !== update.state.field(gridRange)) this.schedule()
  }

  private schedule = (): void => {
    if (this.frame) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.draw()
    })
  }

  private current(): GridRange | null {
    const { state } = this.view
    const selected = state.field(gridRange)
    if (selected) return selected
    const table = state.field(cellTable)
    const place = table && cellAt(state.doc, table, state.selection.main.head)
    if (!place || !table) return null
    const anchor = { row: place.row, column: place.column }
    return { ...table, anchor, head: anchor, extra: [] }
  }

  private select(range: GridRange, edit = false): void {
    const { view } = this
    const { row, column } = range.anchor
    if (edit) {
      if (!view.state.readOnly) startCell(view, range, row, column, 'all')
      return
    }
    const place = cellOfTable(view.state.doc, range, row, column)
    if (!place) return
    view.dispatch({
      selection: { anchor: place.from },
      effects: [editCells.of({ from: range.from, to: range.to }), selectGrid.of(range)],
      userEvent: 'select'
    })
    view.focus()
  }

  private holderAt(from: number): HTMLElement | undefined {
    return [...this.view.dom.querySelectorAll<HTMLElement>('.cm-table-preview')]
      .find((el) => gridSources.get(el)?.()[0]?.from === from)
  }

  private apply(spec: TransactionSpec | null): void {
    if (!spec) return
    this.view.dispatch(spec)
    if (this.view.state.field(gridRange)) this.view.focus()
  }

  private down = (event: MouseEvent): void => {
    this.drag = null
    const target = event.target as HTMLElement
    const next = hit(target)
    if (!next || (!event.shiftKey && target.closest(`${TABLE_LINK}, .cm-link-rendered`))) return
    if (!readGrid(this.view.state, next)) return
    const current = this.current()
    const selected = this.view.state.field(gridRange)
    if (event.button === 2 && selected?.from === next.from && contains(selected, next.head.row, next.head.column)) {
      stop(event)
      return
    }
    if (event.button !== 0) return
    if (current?.from === next.from && (event.shiftKey || event.metaKey || event.ctrlKey)) {
      stop(event)
      if (event.shiftKey) this.drag = { ...current, head: next.head }
      else this.drag = { ...next, extra: [...current.extra, { anchor: current.anchor, head: current.head }] }
      this.select(this.drag)
    } else {
      // Let CellHost place the text caret. Only a move into another cell
      // promotes this press to a grid selection.
      this.drag = next
    }
  }

  private move = (event: MouseEvent): void => {
    const next = hit(event.target)
    if (this.drag && event.buttons === 1 && next?.from === this.drag.from) {
      const { row, column } = next.head
      if (row === this.drag.head.row && column === this.drag.head.column) return
      stop(event)
      this.drag = { ...this.drag, head: next.head }
      this.select(this.drag)
      return
    }
    if (this.hover?.from !== next?.from) {
      this.hover = next
      this.schedule()
    }
  }

  private leave = (event: MouseEvent): void => {
    const target = event.relatedTarget
    if (target instanceof Node && (this.overlay.contains(target) || this.view.dom.contains(target))) return
    this.hover = null
    this.schedule()
  }

  private key = (event: KeyboardEvent): void => {
    if (!isTableInput(this.view, event)) return
    const { state } = this.view
    const current = this.current()
    if (!current || event.isComposing) return
    const selected = state.field(gridRange)
    const { key } = event
    const delta = arrows[key]
    const mod = event.metaKey || event.ctrlKey
    if (delta && !mod && !event.altKey && (selected || event.shiftKey)) {
      const { head } = current
      if (!selected) {
        const place = cellAt(state.doc, current, state.selection.main.head)
        const caret = state.selection.main
        if (!place || !caret.empty || (delta[1] && caret.head !== (delta[1] > 0 ? place.to : place.from))) return
      }
      const table = readGrid(state, current)
      if (!table) return
      const row = Math.max(0, Math.min(table.rows.length - 1, head.row + delta[0]))
      const column = Math.max(0, Math.min(table.aligns.length - 1, head.column + delta[1]))
      stop(event)
      this.select(event.shiftKey ? { ...current, head: { row, column } }
        : { ...current, anchor: { row, column }, head: { row, column }, extra: [] }, !event.shiftKey)
      const cell = this.holderAt(current.from)?.querySelector('table')?.rows[row]?.cells[column]
      if (cell && event.shiftKey) revealCell(this.view, cell)
      return
    }
    if (!selected) return
    if (mod && key.toLowerCase() === 'a') {
      const table = readGrid(state, selected)
      if (!table) return
      stop(event)
      this.select({ ...selected, anchor: { row: 0, column: 0 },
        head: { row: table.rows.length - 1, column: table.aligns.length - 1 }, extra: [] })
    } else if (mod && ['b', 'i'].includes(key.toLowerCase())) {
      stop(event)
      this.apply(formatGrid(state, selected, key.toLowerCase() === 'b' ? '**' : '*'))
    } else if (key === 'Backspace' || key === 'Delete') {
      stop(event)
      this.apply(formatGrid(state, selected, ''))
    } else if (key === 'Enter' || key === 'Escape' || key === 'Tab') {
      stop(event)
      this.select(selected, true)
    } else if (!mod && !event.altKey && key.length === 1) {
      this.select(selected, true)
    }
  }

  private copy = (event: ClipboardEvent): void => {
    if (!isTableInput(this.view, event)) return
    const { state } = this.view
    const range = state.field(gridRange)
    const table = range && readGrid(state, range)
    if (!range || !table || !event.clipboardData) return
    stop(event)
    event.clipboardData.setData('text/plain', copyGrid(table, range))
    event.clipboardData.setData(gridType, '1')
    if (event.type === 'cut') this.apply(formatGrid(state, range, ''))
  }

  private paste = (event: ClipboardEvent): void => {
    if (!isTableInput(this.view, event)) return
    const range = this.current()
    const text = event.clipboardData?.getData('text/plain')
    if (!range || text === undefined || !text || event.clipboardData?.files.length) return
    const sheet = /<table\b/i.test(event.clipboardData?.getData('text/html') ?? '')
    if (!this.view.state.field(gridRange) && !text.includes('\t') && !sheet && !event.clipboardData?.types.includes(gridType)) return
    stop(event)
    this.put(range, parseClipboard(text))
  }

  private put(range: GridRange, data: string[][]): void {
    const { state } = this.view
    const table = readGrid(state, range)
    if (!table) return
    if (range.extra.length && (data.length > 1 || data[0].length > 1)) {
      window.alert(t('grid.pasteArea'))
      return
    }
    const { top, left } = bounds(range)
    let count = 0
    data.forEach((row, r) => row.forEach((_, c) => {
      if (!contains(range, top + r, left + c) && table.rows[top + r]?.[left + c]) count++
    }))
    if (count && !window.confirm(t('grid.overwrite', { count: String(count) }))) return
    const spec = pasteGrid(state, range, data)
    if (spec) this.apply(spec)
    else window.alert(t('grid.calcFailed'))
  }

  private context = (event: MouseEvent): void => {
    const { view } = this
    const range = view.state.field(gridRange)
    if (!range || !hit(event.target)) return
    stop(event)
    void window.stemma.showContextMenu([
      { role: 'cut', label: t('menu.cut') }, { role: 'copy', label: t('menu.copy') },
      { role: 'paste', label: t('menu.paste') },
      { id: 'markdown', label: t('grid.copyMd') }, { id: 'transpose', label: t('grid.transpose') }, { id: 'clear', label: t('grid.clear') }
    ]).then((id) => {
      if (view.state.field(gridRange, false) !== range || !id) return
      const table = readGrid(view.state, range)
      if (id === 'markdown' && table) void navigator.clipboard.writeText(copyGrid(table, range, true))
      if (id === 'transpose') void navigator.clipboard.readText().then((text) => {
        if (!text || view.state.field(gridRange, false) !== range) return
        const data = parseClipboard(text)
        const width = Math.max(...data.map((row) => row.length))
        this.put(range, Array.from({ length: width }, (_, c) => data.map((row) => row[c] ?? '')))
      })
      if (id === 'clear') this.apply(formatGrid(view.state, range, ''))
    })
  }

  private clearPaint(): void {
    for (const el of this.painted) el.classList.remove('grid-selected', 'grid-top', 'grid-bottom', 'grid-left', 'grid-right')
    this.painted = []
  }

  private draw(): void {
    this.clearPaint()
    this.overlay.replaceChildren()
    const { view } = this
    const range = this.current()
    const active = view.hasFocus || view.dom.contains(document.activeElement)
    const visible = active && range ? range : this.hover
    if (!visible || !view.dom.isConnected || view.state.readOnly) return
    const holder = this.holderAt(visible.from)
    const grid = holder?.querySelector('table')
    if (!grid || !holder || !grid.rows.length || !grid.rows[0].cells.length) return
    const area = grid.getBoundingClientRect()
    const clip = view.scrollDOM.getBoundingClientRect()
    if (!area.width || area.top >= clip.bottom || area.bottom <= clip.top) return
    const selected = view.state.field(gridRange)
    if (selected && selected.from === visible.from) {
      for (const row of grid.rows) for (const cell of row.cells) {
        const r = row.rowIndex, c = cell.cellIndex
        if (!contains(selected, r, c)) continue
        cell.classList.add('grid-selected')
        if (!contains(selected, r - 1, c)) cell.classList.add('grid-top')
        if (!contains(selected, r + 1, c)) cell.classList.add('grid-bottom')
        if (!contains(selected, r, c - 1)) cell.classList.add('grid-left')
        if (!contains(selected, r, c + 1)) cell.classList.add('grid-right')
        this.painted.push(cell)
      }
    }
    if (!this.overlay.isConnected) document.body.append(this.overlay)
    const box = holder.getBoundingClientRect()
    const last = { row: grid.rows.length - 1, column: grid.rows[0].cells.length - 1 }
    const axis = (column: boolean, i: number, rect: DOMRect): void => {
      const left = column ? Math.max(rect.left, box.left) : area.left - 14
      const top = column ? area.top - 14 : Math.max(rect.top, clip.top)
      const width = column ? Math.min(rect.right, box.right) - left : 14
      const height = column ? 14 : Math.min(rect.bottom, clip.bottom) - top
      if (width < 8 || height < 8 || left < clip.left || top < clip.top || left > clip.right || top > clip.bottom) return
      const name = column ? columnName(i) : String(i + 1)
      const item = button(t(column ? 'grid.selectColumn' : 'grid.selectRow', { name }), '', (event) => {
        const anchor = column ? { row: 0, column: i } : { row: i, column: 0 }
        const head = column ? { ...last, column: i } : { ...last, row: i }
        const extra = column && selected?.from === visible.from && (event.metaKey || event.ctrlKey)
          ? [...selected.extra, { anchor: selected.anchor, head: selected.head }] : []
        this.select({ ...visible, anchor, head, extra })
      })
      item.onmousedown = (event) => {
        if (event.button === 0) this.actions.move(grid, visible, column, i)
      }
      item.className = column ? 'grid-column' : 'grid-row'
      Object.assign(item.style, { left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px' })
      this.overlay.append(item)
    }
    // The formula tooltip occupies the same strip as a column handle.
    // A handle over the formula looks like a strikethrough.
    if (!grid.querySelector('th.cm-table-cell-active .cm-math-tooltip')) {
      for (const cell of grid.rows[0].cells) axis(true, cell.cellIndex, cell.getBoundingClientRect())
    }
    if (area.left >= box.left) for (const row of grid.rows) axis(false, row.rowIndex, row.getBoundingClientRect())
    const edgeButton = (item: HTMLButtonElement, name: string, x: number, y: number): void => {
      if (x < clip.left || x > clip.right || y < clip.top || y > clip.bottom) return
      item.className = name
      item.style.left = x + 'px'
      item.style.top = y + 'px'
      this.overlay.append(item)
    }
    if (area.right <= box.right + 1) edgeButton(
      button(t('grid.appendColumn'), '+', () => this.actions.append(visible, true)),
      'grid-plus column', area.right + 11, area.top + 16
    )
    edgeButton(button(t('grid.appendRow'), '+', () => this.actions.append(visible, false)),
      'grid-plus row', Math.max(area.left, box.left) + 16, area.bottom + 11)
    if (!range || !active) return
    const { bottom, right, top } = bounds(range)
    const corner = grid.rows[bottom]?.cells[right]?.getBoundingClientRect()
    if (!range.extra.length && top > 0 && corner && corner.right <= box.right + 1 && corner.right > box.left) {
      const fill = button(t('grid.fill'), '', () => {})
      fill.onmousedown = (event) => {
        if (event.button === 0) this.actions.fillHandle(grid, range)
      }
      edgeButton(fill, 'grid-fill', corner.right, corner.bottom)
    }
    const bar = this.toolbar(range, !!selected)
    this.overlay.append(bar)
    bar.style.maxWidth = Math.min(clip.width, window.innerWidth - 12) + 'px'
    bar.style.left = Math.max(clip.left, Math.min(area.left, clip.right - bar.offsetWidth)) + 'px'
    const summary = selected && summaryBox(view, selected)
    if (summary) {
      this.overlay.append(summary)
      summary.style.maxWidth = bar.style.maxWidth
      summary.style.left = Math.max(clip.left, Math.min(area.left, clip.right - summary.offsetWidth)) + 'px'
    }
    const below = area.bottom + 24
    const combined = bar.offsetHeight + (summary ? summary.offsetHeight + 4 : 0)
    const width = Math.max(bar.offsetWidth, summary?.offsetWidth ?? 0)
    // Two consecutive tables may have just one quoted line between them.
    // Keep the next heading and the first row clickable when space permits.
    const block = holder.closest('.cm-callout-frame, .cm-quote-frame') ?? holder
    let next = block.nextElementSibling
    while (next?.matches('.cm-line') && !next.textContent?.trim()) next = next.nextElementSibling
    const room = Math.min(clip.bottom, next?.getBoundingClientRect().top ?? clip.bottom)
    let y = below
    if (below + combined > room) {
      if (area.right + 28 + width < clip.right) {
        bar.style.left = area.right + 28 + 'px'
        if (summary) summary.style.left = bar.style.left
        y = Math.max(clip.top, Math.min(area.top, clip.bottom - combined))
      } else if (area.top - combined - 17 > clip.top) {
        y = area.top - combined - 17
      } else {
        // A tall table in a narrow pane: keep the tools away from the active row.
        const row = grid.rows[range.head.row]?.getBoundingClientRect()
        y = row && row.top < clip.top + combined ? clip.bottom - combined : clip.top
      }
    }
    bar.style.top = y + 'px'
    if (summary) summary.style.top = y + bar.offsetHeight + 4 + 'px'
    this.analysis.place(this.overlay, grid, clip)
  }

  private toolbar(range: GridRange, selected: boolean): HTMLElement {
    const bar = document.createElement('div')
    bar.className = 'grid-bar'
    const columns = selectedColumns(range)
    const names = columns.map(columnName)
    const label = document.createElement('span')
    label.textContent = t('grid.scope', { names: columns.length > 1 && columns.at(-1)! - columns[0] + 1 === columns.length
      ? names[0] + '–' + names.at(-1) : names.join(', ') })
    label.title = label.textContent
    bar.append(label)
    const table = readGrid(this.view.state, range)
    const alignments: Align[] = ['left', 'center', 'right', null]
    for (const align of alignments) {
      const b = button(t(`langMenu.md.table.align-${align ?? 'none'}`), align ? '' : t('grid.default'), () =>
        this.apply(alignGrid(this.view.state, range, align, selected)))
      if (align) {
        b.className = 'grid-align ' + align
        for (let i = 0; i < 4; i++) b.append(document.createElement('i'))
      }
      b.setAttribute('aria-pressed', String(columns.every((c) => table?.aligns[c] === align)))
      bar.append(b)
    }
    if (selected) {
      for (const [label, text, marker] of [
        [t('grid.bold'), 'B', '**'], [t('grid.italic'), 'I', '*'], [t('grid.highlight'), 'H', '=='], [t('grid.clear'), t('grid.clear'), '']
      ]) {
        const b = button(label, text, () => this.apply(formatGrid(this.view.state, range, marker)))
        if (marker) b.className = 'grid-style-' + text
        bar.append(b)
      }
    }
    if (columns.length === 1 && table && table.rows.length > 2) {
      bar.append(button(t('grid.ascending'), '↑', () => this.actions.sort(range, false)),
        button(t('grid.descending'), '↓', () => this.actions.sort(range, true)))
    }
    if (table && !range.extra.length && bounds(range).top > 0 && bounds(range).bottom < table.rows.length - 1) {
      bar.append(button(t('grid.fillDown'), t('grid.fillDown'), (event) =>
        this.actions.fill(range, true, table.rows.length - 1, event.altKey)))
    }
    const row = selectedRow(range, columns)
    if (selected && (columns.length <= 2 || row !== null)) {
      const analyze = t(row !== null ? 'grid.analyzeRow' : columns.length === 2 ? 'grid.fit' : 'grid.analyze')
      const action = button(analyze, analyze, () => {
        this.analysis.toggle(range)
        this.schedule()
      })
      action.className = 'grid-analyze'
      bar.append(action)
    }
    return bar
  }
}

export const gridControls = ViewPlugin.fromClass(TableControls)
