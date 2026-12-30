import { isolateHistory, redo, undo } from '@codemirror/commands'
import { openSearchPanel } from '@codemirror/search'
import type { EditorView } from '@codemirror/view'
import { Columns3, Rows3 } from 'lucide-react'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import { appendColumn, appendRow, editField, maxTableCells, maxTableLength, parseDelimited } from '../editor/delimited'
import { notices } from '../fileOps'
import './DelimitedTable.css'

const labels = {
  en: {
    row: 'Add row',
    column: 'Add column',
    keys: 'Tab moves across · Enter moves down · Shift+Enter inserts a line break',
    large: 'This table is too large to display. Opened the source instead.',
    invalid: 'Check the double quotes in this file. Opened the source to keep your data intact.'
  },
  'zh-CN': {
    row: '添加行',
    column: '添加列',
    keys: 'Tab 移到下一格 · Enter 向下 · Shift+Enter 在格内换行',
    large: '表格过大，已切换到源码。',
    invalid: '字段的双引号格式有误，已切换到源码，请检查引号。'
  }
}

function columnName(index: number): string {
  let name = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + (n - 1) % 26) + name
  }
  return name
}

interface CellProps {
  row: number
  column: number
  value: string
  readOnly: boolean
  edit: (row: number, column: number, value: string) => void
}

// Only the changed field needs to update its textarea on each keystroke.
const Cell = memo(function Cell({ row, column, value, readOnly, edit }: CellProps) {
  return (
    <td>
      <textarea
        aria-label={columnName(column) + (row + 1)}
        rows={1}
        spellCheck={false}
        readOnly={readOnly}
        value={value}
        onChange={(event) => edit(row, column, event.target.value)}
      />
    </td>
  )
})

interface Props {
  view: EditorView
  path: string
  locale: keyof typeof labels
  revision: number
  onSource: () => void
}

/** A second view of the open document, sharing its history, save state and split panes. */
export function DelimitedTable({ view, path, locale, revision, onSource }: Props) {
  const { doc, readOnly } = view.state
  const text = labels[locale]
  const grid = useRef<HTMLTableElement>(null)
  const table = useMemo(() => doc.length > maxTableLength
    ? 'large'
    : parseDelimited(doc.toString(), /\.tsv$/i.test(path) ? '\t' : ','), [doc, path, revision])

  useEffect(() => {
    if (typeof table !== 'string') return
    notices.publish(text[table])
    onSource()
  }, [table, onSource, text])

  const rendered = useRef({ doc, table })
  useLayoutEffect(() => {
    rendered.current = { doc, table }
  }, [doc, table])

  const edit = useCallback((row: number, column: number, value: string) => {
    const { doc, table } = rendered.current
    // An external change invalidates offsets until the next render.
    if (view.state.readOnly || doc !== view.state.doc || typeof table === 'string') return
    const changes = editField(table, row, column, value)
    view.dispatch({ changes, selection: { anchor: changes.from + changes.insert.length }, userEvent: 'input.type' })
  }, [view])

  // Removing the row or column with the focus must leave keyboard redo
  // available. Pick the nearest remaining field if React removes the old one.
  const history = useCallback((forward: boolean) => {
    const field = document.activeElement
    const cell = field?.closest('td')
    const row = cell?.closest('tr')?.sectionRowIndex
    if (forward) redo(view)
    else undo(view)
    if (!field || !cell || row === undefined) return
    const column = cell.cellIndex
    requestAnimationFrame(() => {
      if (field.isConnected || document.activeElement !== document.body) return
      const rows = grid.current?.tBodies[0].rows
      if (!rows?.length) return
      const cells = rows[Math.min(row, rows.length - 1)].cells
      cells[Math.min(column, cells.length - 1)]?.querySelector('textarea')?.focus()
    })
  }, [view])

  // Native menu Undo/Redo may arrive without a keyboard event.
  useEffect(() => {
    const element = grid.current
    if (!element) return
    const beforeInput = (event: InputEvent): void => {
      if (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo') return
      event.preventDefault()
      history(event.inputType === 'historyRedo')
    }
    element.addEventListener('beforeinput', beforeInput)
    return () => element.removeEventListener('beforeinput', beforeInput)
  }, [history])

  if (typeof table === 'string') return null
  const columns = Array.from({ length: table.width }, (_, index) => index)
  const height = table.rows.length

  function focusCell(row: number, column: number): void {
    const field = grid.current?.tBodies[0].rows[row]?.cells[column + 1]?.querySelector('textarea')
    field?.focus()
    field?.select()
  }

  const keyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.nativeEvent.isComposing || event.altKey) return
    if (event.metaKey || event.ctrlKey) {
      const key = event.key.toLowerCase()
      if (key === 'f' && !event.shiftKey) {
        event.preventDefault()
        onSource()
        requestAnimationFrame(() => { if (view.dom.isConnected) openSearchPanel(view) })
        return
      }
      if (key !== 'z' && key !== 'y') return
      event.preventDefault()
      history(event.shiftKey || key === 'y')
      return
    }
    if (event.key !== 'Enter' || event.shiftKey || !(event.target instanceof HTMLTextAreaElement)) return
    const cell = event.target.closest('td')
    if (!cell) return
    event.preventDefault()
    // The header offsets the row and column indices by one.
    focusCell(cell.closest('tr')!.rowIndex, cell.cellIndex - 1)
  }

  const add = (row: boolean): void => {
    if (view.state.readOnly || doc !== view.state.doc) return
    view.dispatch({
      changes: row ? appendRow(table) : appendColumn(table),
      userEvent: 'input.table',
      annotations: isolateHistory.of('full')
    })
    requestAnimationFrame(() => focusCell(row ? height : 0, row ? 0 : table.width))
  }

  return (
    <div className="delimited-table" onKeyDown={keyDown}>
      <div className="delimited-table-scroll">
        <table ref={grid} aria-label={path} style={{ minWidth: `calc(48px + ${table.width * 10}rem)` }}>
          <thead>
            <tr>
              <th aria-hidden="true" />
              {columns.map((column) => <th key={column} scope="col">{columnName(column)}</th>)}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((fields, row) => (
              <tr key={row}>
                <th scope="row">{row + 1}</th>
                {columns.map((column) => (
                  <Cell key={column} row={row} column={column} value={fields[column]?.value ?? ''} readOnly={readOnly} edit={edit} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="delimited-table-actions">
        <button type="button" disabled={readOnly || (height + 1) * table.width > maxTableCells} onClick={() => add(true)}>
          <Rows3 size={14} />{text.row}
        </button>
        <button type="button" disabled={readOnly || height * (table.width + 1) > maxTableCells} onClick={() => add(false)}>
          <Columns3 size={14} />{text.column}
        </button>
        <span>{text.keys}</span>
      </div>
    </div>
  )
}
