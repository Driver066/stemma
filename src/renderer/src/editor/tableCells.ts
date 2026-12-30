import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { isolateHistory, redo, undo } from '@codemirror/commands'
import { Language, language, syntaxTree } from '@codemirror/language'
import type { MarkdownParser } from '@lezer/markdown'
import { searchKeymap } from '@codemirror/search'
import { Annotation, EditorSelection, EditorState, MapMode, Prec, StateEffect, StateField, Transaction } from '@codemirror/state'
import type { ChangeSpec, Extension, Text, TransactionSpec } from '@codemirror/state'
import { forEachDiagnostic, setDiagnostics } from '@codemirror/lint'
import type { Diagnostic } from '@codemirror/lint'
import { drawSelection, EditorView, keymap } from '@codemirror/view'
import type { ViewUpdate } from '@codemirror/view'
import { editorKeymap } from './editorKeymap'
import { fromNote, notePath, noteCell, noteChanged } from './notePath'
import { gridRange } from './tableRanges'
import { equationField } from './equationNumbers'
import { moveTableCell, tableLineUp } from './tableEditing'
import { cellAt, cellOfTable, escapeInserted, keepCellWhole, rowAt, rowCount } from './tablePlaces'
import { startedStops } from './snippets/tabstops'
import { mathBrackets } from './mathBrackets'
import type { CellPlace, CellTable } from './tablePlaces'

export type { CellPlace, CellTable }

/**
 * Tables edited as tables in live preview, as in Obsidian: a press on a
 * cell opens a small editor in that cell, while the other cells stay
 * typeset. The small editor is a window on the cell's text in the note:
 * what is typed there goes into the note at once (and into its undo
 * history), and the note's cursor follows the cell's, so that the table
 * commands, the format bar and the formula library act on the cell.
 *
 * Formulas, links and formatting in the cell show as they do in the note,
 * with their source while the cursor is in them; the math snippets and
 * completion work as in the note. Tab and Shift+Tab go from cell to cell,
 * Enter to the cell below (a new row after the last), Shift+Enter breaks
 * the line with `<br>`, the arrow keys leave a cell at its edges and
 * Escape leaves the table. A `|` typed outside math is written `\|`, so
 * that it stays in its cell.
 */

/** Starts editing the cells of a table, or with null stops. */
export const editCells = StateEffect.define<CellTable | null>()

/** The table that the line at `pos` belongs to, from its first line's start to its last line's end. */
export function tableAt(state: EditorState, pos: number): CellTable | null {
  for (let node: ReturnType<typeof syntaxTree>['topNode'] | null = syntaxTree(state).resolveInner(pos, 1); node; node = node.parent) {
    if (node.name === 'Table') return { from: state.doc.lineAt(node.from).from, to: state.doc.lineAt(node.to).to }
    if (node.name === 'FencedCode') return null
  }
  return null
}

/** Marks the note's transactions that come from the cell editor. */
const fromCell = Annotation.define<boolean>()
/** Marks the cell editor's transactions that bring it the note's text or cursor. */

export const cellTable = StateField.define<CellTable | null>({
  create: () => null,
  update(value, transaction) {
    if (value && transaction.docChanged) {
      value = rowsOnly(transaction.state.doc, {
        from: transaction.changes.mapPos(value.from, -1),
        to: transaction.changes.mapPos(value.to, 1)
      })
    }
    for (const effect of transaction.effects) {
      if (effect.is(editCells)) return effect.value
    }
    if (!value) return null
    // The cursor left the table: by a click elsewhere, a search, an undo.
    const { head } = transaction.state.selection.main
    if (transaction.selection && (head < value.from || head > value.to)) return null
    if (value.to <= value.from) return null
    return value
  },
  provide: (field) =>
    EditorView.editorAttributes.from(field, (value): Record<string, string> => (value ? { class: 'cm-table-cells-editing' } : {}))
})

/**
 * The table's rows only: lines put in at its edges, as the tags of a
 * centered block are, are no part of it, though they map into its range.
 */
function rowsOnly(doc: Text, table: CellTable): CellTable | null {
  let { from, to } = table
  while (from < to && !rowAt(doc.lineAt(from))) from = Math.min(doc.lineAt(from).to + 1, to)
  while (to > from && !rowAt(doc.lineAt(to))) to = Math.max(doc.lineAt(to).from - 1, from)
  if (!rowAt(doc.lineAt(from))) return null
  return { from: doc.lineAt(from).from, to: doc.lineAt(to).to }
}

/** Whether a dollar that is not escaped comes at or after `pos`. */
function closesLater(text: string, pos: number): boolean {
  for (let index = 0; index < text.length; index++) {
    if (text[index] === '\\') index++
    else if (text[index] === '$' && index >= pos) return true
  }
  return false
}

/**
 * How many dollars opened the formula that `pos` in a cell's text is in,
 * one or two; 0 when it is in no formula. A single dollar inside `$$…` is
 * part of it, and a `$$` that `pos` splits is not yet one.
 */
function openMath(text: string, pos: number): number {
  let open = 0
  for (let index = 0; index < pos; index++) {
    if (text[index] === '\\') {
      index++
      continue
    }
    if (text[index] !== '$') continue
    const double = text[index + 1] === '$' && index + 1 < pos
    if (open === 0) {
      open = double ? 2 : 1
      if (double) index++
    } else if (open === 1) {
      open = 0
    } else if (double) {
      open = 0
      index++
    }
  }
  return open
}

// ------------------------------------------------------------ The cell editor

/**
 * The extensions of the cell editor beyond its own: snippets, completion,
 * pasted pictures, the look of the note. `start` is where the cell's text
 * begins in the note's editor `main`.
 */
type CellExtensions = (marks: boolean, main: EditorView, start: () => number) => Extension
let cellExtensions: CellExtensions = () => []
/** What the extensions depend on, as the settings that choose them: when it changes, they are made anew. */
let cellExtensionsKey: () => string = () => ''

/**
 * Makes the cell editor of `main`, if a cell is being edited, anew, when
 * what its extensions depend on has changed since it was made.
 */
export function refreshCells(main: EditorView): void {
  const host = hosts.get(main)
  if (host?.editor && host.key !== cellExtensionsKey()) host.refresh()
}

/** Sets the cell editor's extensions; EditorPanel does, as for the editor of a link preview. */
export function setCellExtensions(extensions: CellExtensions, key: () => string): void {
  cellExtensions = extensions
  cellExtensionsKey = key
}

/** Where to put the cursor in the next cell editor of a note: the point of the press that opened it. */
const pendingPoints = new WeakMap<EditorView, { x: number; y: number }>()

/** The table shown with cells to edit in each note, at most one. */
const hosts = new WeakMap<EditorView, CellHost>()

/** The note and its nested cell editor share grid shortcuts, but their panels do not. */
export function isTableInput(view: EditorView, event: Event): boolean {
  // Chromium may target a line inside the editable element for copy and paste.
  if (!(event.target instanceof Element)) return false
  const input = event.target.closest('[contenteditable], input, textarea, select, button')
  return input === view.contentDOM || input === hosts.get(view)?.editor?.contentDOM
}

const inlineLanguages = new WeakMap<Language, Language>()

/**
 * The note's Markdown read as one cell reads it: inline only. A cell that
 * starts with ``` or # is text in the table, not a code block or a heading.
 */
function inlineOnly(lang: Language): Language {
  // The names of the block parsers are there at run time but missing from the types.
  const parser = lang.parser as Partial<MarkdownParser> & { blockNames?: readonly string[] }
  if (!parser.blockNames || !parser.configure) return lang
  let inline = inlineLanguages.get(lang)
  if (!inline) {
    inline = new Language(lang.data, parser.configure({ remove: [...parser.blockNames] }), [], lang.name)
    inlineLanguages.set(lang, inline)
  }
  return inline
}

/**
 * The cell editor of a table shown in a note, in the cell being edited.
 * The table's widget makes it; `syncCells` puts it in the cell that the
 * note's cursor is in.
 */
export class CellHost {
  editor: EditorView | null = null
  /** The note's marks last shown in the cell editor, written out. */
  marksKey = ''
  place: CellPlace | null = null
  element: HTMLElement | null = null
  /** What the cell editor's extensions depended on when it was made (cellExtensionsKey). */
  key = ''
  /** Whether the cell editor had the focus before the table was drawn anew. */
  wantsFocus = false

  constructor(
    readonly main: EditorView,
    /** Whether formatting marks are hidden, as in live preview. */
    readonly marks: boolean,
    /** The element of a cell, by row and column. */
    readonly cellElement: (row: number, column: number) => HTMLElement | null,
    /** Shows a cell typeset again once its editor closes. */
    readonly restore: (element: HTMLElement, row: number, column: number) => void
  ) {
    hosts.set(main, this)
  }

  /** A new cell editor in the same cell, with the extensions as the settings now give them. */
  refresh(): void {
    if (!this.editor) return
    this.detach()
    // An update of the note, with nothing in it, opens the cell again (syncCells).
    this.main.dispatch({})
  }

  /** The cell being edited, if it is (row, column). */
  isEditing(row: number, column: number): boolean {
    return this.editor !== null && this.place?.row === row && this.place.column === column
  }

  open(element: HTMLElement, place: CellPlace, focus: boolean): void {
    // A new editor has none of the note's marks yet.
    this.marksKey = ''
    this.close(true, false)
    this.key = cellExtensionsKey()
    const text = this.main.state.doc.sliceString(place.from, place.to)
    this.place = place
    this.element = element
    element.classList.add('cm-table-cell-active')
    element.replaceChildren()
    const editor = new EditorView({
      parent: element,
      state: EditorState.create({ doc: text, extensions: this.extensions() }),
      dispatchTransactions: (transactions, view) => {
        view.update(transactions)
        for (const transaction of transactions) {
          if (transaction.annotation(fromNote) || (!transaction.docChanged && !transaction.selection)) continue
          this.forward(transaction)
        }
      }
    })
    this.editor = editor
    if (focus) editor.focus()
    const point = pendingPoints.get(this.main)
    pendingPoints.delete(this.main)
    if (point) {
      editor.requestMeasure({
        read: () => editor.posAtCoords(point),
        // Not during the measuring, where the editor cannot take a transaction.
        write: (pos) =>
          queueMicrotask(() => {
            if (pos !== null && this.editor === editor) editor.dispatch({ selection: { anchor: pos }, userEvent: 'select.pointer' })
          })
      })
    }
  }

  /**
   * Closes the cell editor and shows the cell typeset again. With `refocus`,
   * typing goes on in the note if it went on in the cell.
   */
  close(restore = true, refocus = true): void {
    const { editor, element, place } = this
    if (!editor) return
    const focused = editor.hasFocus
    this.editor = null
    this.element = null
    this.place = null
    editor.destroy()
    element?.classList.remove('cm-table-cell-active')
    if (restore && element && place) this.restore(element, place.row, place.column)
    // Unless another cell editor took over, as when a press went to another table.
    if (focused && refocus) {
      queueMicrotask(() => {
        if (!hosts.get(this.main)?.editor) this.main.focus()
      })
    }
  }

  /** The table was drawn anew: the editor's cell is gone, and `syncCells` opens it in the new one. */
  detach(): void {
    // The DOM's focus, since `hasFocus` also asks whether the window has it.
    this.wantsFocus = (this.editor?.hasFocus || this.editor?.dom.contains(document.activeElement)) ?? false
    this.editor?.destroy()
    this.editor = null
    this.element = null
  }

  destroy(): void {
    this.close(false)
    if (hosts.get(this.main) === this) hosts.delete(this.main)
  }

  focus(): void {
    this.editor?.focus()
  }

  /** What was typed or selected in the cell, into the note. */
  private forward(transaction: Transaction): void {
    const { place, editor } = this
    if (!place || !editor) return
    const offset = place.from
    const changes: ChangeSpec[] = []
    transaction.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
      changes.push({ from: fromA + offset, to: toA + offset, insert: inserted.toString() })
    })
    // Every range, for the linked stops of a snippet, which are edited together.
    const { selection } = editor.state
    // Not as a pointer's selection, which the note would put in the DOM, taking the focus from the cell.
    const own = transaction.annotation(Transaction.userEvent)
    const userEvent = own === 'select.pointer' ? 'select' : own
    const isolated = transaction.annotation(isolateHistory)
    this.main.dispatch({
      changes,
      selection: EditorSelection.create(
        selection.ranges.map((range) => EditorSelection.range(range.anchor + offset, range.head + offset)),
        selection.mainIndex
      ),
      // A snippet's expansion stays an undo step of its own, as in the note.
      annotations: [fromCell.of(true), ...(isolated ? [isolateHistory.of(isolated)] : [])],
      ...(userEvent ? { userEvent } : {})
    })
  }

  private extensions(): Extension {
    const main = this.main
    const lang = main.state.facet(language)
    return [
      // The note's snippets, completion and look; the snippets' Tab and Enter come first.
      cellExtensions(this.marks, main, () => this.place?.from ?? main.state.selection.main.from),
      Prec.high(keymap.of(cellKeys(main, this))),
      lang ? inlineOnly(lang).extension : [],
      notePath.of(main.state.facet(notePath)),
      // For what looks through the whole note, as links to its own headings do.
      noteCell.of({ main, start: () => this.place?.from ?? 0 }),
      EditorState.allowMultipleSelections.of(true),
      EditorView.lineWrapping,
      drawSelection(),
      closeBrackets(),
      // Quotes as in the rest of the note: never in math, in text as the setting says.
      mathBrackets,
      keymap.of([...closeBracketsKeymap, ...editorKeymap]),
      EditorView.inputHandler.of((view, from, to, text) => {
        if (view.composing) return false
        const doc = view.state.doc.toString()
        // The closing dollar put in for a bar, typed: stepped over, with or without the math snippets.
        if (text === '$' && from === to && doc[from] === '$' && openMath(doc, from) > 0) {
          view.dispatch({ selection: { anchor: from + 1 }, userEvent: 'select' })
          return true
        }
        if (!text.includes('|')) return false
        // A bar in a formula being typed, whose closing dollar is yet to come:
        // the dollar comes now, so that the bar stays in the formula and the cell.
        const open = openMath(doc, from)
        if (open > 0) {
          if (closesLater(doc, to)) return false
          view.dispatch({
            changes: { from, to, insert: text + '$'.repeat(open) },
            selection: { anchor: from + text.length },
            userEvent: 'input.type'
          })
          return true
        }
        const insert = escapeInserted(doc, from, to, text)
        if (insert === text) return false
        view.dispatch({
          changes: { from, to, insert },
          selection: { anchor: from + insert.length },
          userEvent: 'input.type'
        })
        return true
      }),
      // A cell is one line: pasted lines join with spaces, and their bars stay in the cell.
      EditorView.clipboardInputFilter.of((text, state) => {
        const { from, to } = state.selection.main
        return escapeInserted(state.doc.toString(), from, to, text.replace(/\r?\n/g, ' '))
      }),
      EditorState.transactionFilter.of((transaction) => {
        if (!transaction.docChanged || transaction.newDoc.lines === 1) return transaction
        const changes: ChangeSpec[] = []
        transaction.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
          changes.push({ from: fromA, to: toA, insert: inserted.toString().replace(/\n/g, ' ') })
        })
        // A newline and a space are as long: the effects, as a snippet's stops, keep their places.
        return {
          changes,
          selection: transaction.selection,
          effects: transaction.effects,
          userEvent: transaction.annotation(Transaction.userEvent),
          // A multiline snippet's expansion stays an undo step of its own.
          ...(transaction.annotation(isolateHistory) ? { annotations: isolateHistory.of(transaction.annotation(isolateHistory)!) } : {})
        }
      }),
      // Whatever the edit, the cell stays one cell (last: after the filter above).
      cellEscapes,
      Prec.highest(
        EditorState.transactionFilter.of((transaction) => {
          if (!transaction.docChanged || transaction.annotation(fromNote)) return transaction
          const kept = transaction.state.field(cellEscapes)
          // The rest of the row, from the note, which has yet to get this edit.
          const place = this.place
          const line = place && main.state.doc.lineAt(place.from)
          const before = line ? line.text.slice(0, place.from - line.from) : '|'
          const after = line ? line.text.slice(place.to - line.from) : '|'
          const { changes, escapes, fits } = keepCellWhole(transaction.newDoc.toString(), kept, before, after)
          // An edit that would join the cell to another, past what backslashes can keep apart: not made.
          const start = transaction.startState
          if (!fits && keepCellWhole(start.doc.toString(), start.field(cellEscapes), before, after).fits) return []
          if (changes.length === 0 && escapes.length === kept.length) return transaction
          return [transaction, { changes, effects: setCellEscapes.of(escapes), sequential: true }]
        })
      ),
      // Undo and redo are the note's.
      EditorView.domEventHandlers({
        beforeinput(event) {
          if (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo') return false
          event.preventDefault()
          return (event.inputType === 'historyUndo' ? undo : redo)(main)
        }
      }),
      cellTheme
    ]
  }
}

/** Where keepCellWhole put backslashes in the cell, so that they can go again. */
const setCellEscapes = StateEffect.define<number[]>()
const cellEscapes = StateField.define<number[]>({
  create: () => [],
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(setCellEscapes)) return effect.value
    if (!transaction.docChanged) return value
    return value.flatMap((at) => {
      const mapped = transaction.changes.mapPos(at, 1, MapMode.TrackDel)
      return mapped === null ? [] : [mapped]
    })
  }
})

// The cell editor sits inside the note's editor, whose rules for its own
// content would reach it too: `&.cm-editor` outweighs them.
const cellTheme = EditorView.theme({
  '&.cm-editor': { backgroundColor: 'transparent', fontSize: 'inherit', color: 'inherit', height: 'auto' },
  '&.cm-editor.cm-focused': { outline: 'none' },
  '&.cm-editor .cm-scroller': { fontFamily: 'inherit', lineHeight: 'inherit', overflow: 'visible', justifyContent: 'normal' },
  '&.cm-editor .cm-content': {
    padding: '0',
    flex: '1 1 auto',
    maxWidth: 'none',
    minWidth: '0',
    minHeight: '1lh',
    fontFamily: 'inherit',
    fontSize: 'inherit',
    caretColor: 'var(--accent)'
  },
  '&.cm-editor .cm-line': { padding: '0' },
  '&.cm-editor .cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' }
})

// The header determines the visible width, even for short or overlong rows.
function columnCount(doc: Text, table: CellTable): number {
  return (rowAt(doc.lineAt(table.from))?.bars.length ?? 2) - 1
}

/**
 * The cell at a row and column, adding empty cells to a row that is short
 * of it, which the table shows as empty (GitHub Markdown pads short rows).
 */
function cellMade(main: EditorView, table: CellTable, row: number, column: number): CellPlace | null {
  const { doc } = main.state
  const number = doc.lineAt(table.from).number + (row === 0 ? 0 : row + 1)
  if (number > doc.lineAt(table.to).number) return null
  const line = doc.line(number)
  const parsed = rowAt(line)
  if (!parsed) return null
  const missing = column - (parsed.bars.length - 2)
  if (missing <= 0) return cellOfTable(doc, table, row, column)
  const insert = '  |'.repeat(missing)
  main.dispatch({ changes: { from: parsed.bars[parsed.bars.length - 1] + 1, insert }, userEvent: 'input' })
  return cellOfTable(main.state.doc, { from: table.from, to: table.to + insert.length }, row, column)
}

/**
 * Whether every line of the table has its outer bars, the delimiter row's
 * too: else its rows are not all read as cells here, and it is edited as
 * its source.
 */
function allPiped(doc: Text, table: CellTable): boolean {
  for (let number = doc.lineAt(table.from).number; number <= doc.lineAt(table.to).number; number++) {
    if (!rowAt(doc.line(number))) return false
  }
  return true
}

/** Moves the note's cursor into a cell of the table, which opens the cell editor there. */
function goToCell(main: EditorView, place: CellPlace, select: 'end' | 'start' | 'all' | number, extra: TransactionSpec = {}): void {
  const anchor = typeof select === 'number'
    ? Math.min(place.to, place.from + Math.max(0, select))
    : select === 'end' ? place.to : place.from
  const head = select === 'all' ? place.to : anchor
  main.dispatch({ ...extra, selection: EditorSelection.single(anchor, head), scrollIntoView: false, userEvent: 'select' })
}

const emptyQuote = /^[ \t]*(?:>[ \t]*)+$/

/** Leaves the table, to the line above it or below it, which is added if there is none. */
export function leaveTable(main: EditorView, below: boolean): boolean {
  const table = main.state.field(cellTable, false)
  if (!table) return false
  const { doc } = main.state
  let spec: TransactionSpec
  if (below) {
    const last = doc.lineAt(table.to)
    if (last.number < doc.lines) {
      const next = doc.line(last.number + 1)
      spec = { selection: { anchor: emptyQuote.test(next.text) ? next.to : next.from } }
    } else {
      spec = { changes: { from: last.to, insert: '\n' }, selection: { anchor: last.to + 1 } }
    }
  } else {
    const first = doc.lineAt(table.from)
    spec =
      first.number > 1
        ? { selection: { anchor: doc.line(first.number - 1).to } }
        : { changes: { from: 0, insert: '\n' }, selection: { anchor: 0 } }
  }
  main.dispatch({ ...spec, effects: editCells.of(null), scrollIntoView: true, userEvent: 'select' })
  main.focus()
  return true
}

/** Enter: the cell below, after lining the table up; after the last row, a new row. */
function cellBelow(main: EditorView, host: CellHost): boolean {
  const place = host.place
  if (!place) return false
  tableLineUp(main)
  const table = main.state.field(cellTable, false)
  if (!table) return false
  const { doc } = main.state
  const below = place.row + 1 < rowCount(doc, table) ? cellMade(main, table, place.row + 1, place.column) : null
  if (below) {
    goToCell(main, below, 'end')
    return true
  }
  const last = doc.lineAt(table.to)
  const row = rowAt(last)
  if (!row) return false
  const insert = `\n${row.prefix}|${'  |'.repeat(row.bars.length - 1)}`
  main.dispatch({ changes: { from: last.to, insert }, userEvent: 'input' })
  const grown = main.state.field(cellTable, false)
  const next = grown && cellOfTable(main.state.doc, grown, place.row + 1, place.column)
  if (next) goToCell(main, next, 'end')
  return true
}

/**
 * Tab and Shift+Tab: the next or previous cell the table shows, selected,
 * made if a short row lacks it; past the last, a new row. The table is
 * lined up first, if the settings ask for it.
 */
function cellTab(main: EditorView, host: CellHost, forward: boolean): boolean {
  tableLineUp(main)
  const place = host.place
  const table = main.state.field(cellTable, false)
  if (!place || !table) return moveTableCell(main, forward)
  const { doc } = main.state
  const shown = columnCount(doc, table)
  let row = place.row
  let column = place.column + (forward ? 1 : -1)
  if (column >= shown) {
    row++
    column = 0
  } else if (column < 0) {
    row--
    column = shown - 1
  }
  if (row < 0) return true
  if (row >= rowCount(doc, table)) {
    const last = doc.lineAt(table.to)
    const parsed = rowAt(last)
    if (!parsed) return true
    main.dispatch({ changes: { from: last.to, insert: `\n${parsed.prefix}|${'  |'.repeat(shown)}` }, userEvent: 'input' })
  }
  const now = main.state.field(cellTable, false)
  const next = now && cellMade(main, now, row, column)
  if (next) goToCell(main, next, 'all')
  return true
}

/** A visually empty quote line between two grids contains hidden '>' marks.
 * Cross it by document position, without relying on a visual cursor step
 * over a block widget. Escape still reaches the separator for typing.
 */
function crossTableEdge(main: EditorView, table: CellTable, direction: TableArrow): boolean {
  const { doc } = main.state
  const forward = direction === 'down' || direction === 'right'
  const edge = doc.lineAt(forward ? table.to : table.from)
  const step = forward ? 1 : -1
  const target = edge.number + step * 2
  if (target >= 1 && target <= doc.lines) {
    const separator = doc.line(edge.number + step).text
    const depth = (text: string): number => text.split('>').length - 1
    if (emptyQuote.test(separator)) {
      const row = rowAt(doc.line(target))
      if (row && depth(row.prefix) === depth(separator) && depth(rowAt(edge)?.prefix ?? '') === depth(separator)) {
        if (enterCellsAt(main, row.bars[0] + 1, direction)) return true
      }
    }
  }
  return leaveTable(main, forward)
}

/** Up and Down: the cell above or below, or out of the table past its edge. */
function cellVertical(main: EditorView, host: CellHost, view: EditorView, down: boolean): boolean {
  const place = host.place
  const { main: range } = view.state.selection
  if (!place || view.state.selection.ranges.length > 1) return false
  // Within a cell whose text wraps onto more lines, the arrow keys move within it first.
  const before = view.coordsAtPos(range.head)
  const after = view.coordsAtPos(view.moveVertically(range, down).head)
  if (before && after && Math.abs(after.top - before.top) > 2) return false
  const table = main.state.field(cellTable, false)
  if (!table) return false
  const target = place.row + (down ? 1 : -1)
  if (target < 0 || target >= rowCount(main.state.doc, table)) return crossTableEdge(main, table, down ? 'down' : 'up')
  const next = cellMade(main, table, target, place.column)
  if (!next) return leaveTable(main, down)
  goToCell(main, next, 'end')
  return true
}

/** Left at a cell's start and Right at its end: the cell before or after. */
function cellSideways(main: EditorView, host: CellHost, view: EditorView, forward: boolean): boolean {
  const place = host.place
  const { main: range } = view.state.selection
  if (!place || !range.empty || view.state.selection.ranges.length > 1) return false
  if (forward ? range.head < view.state.doc.length : range.head > 0) return false
  const table = main.state.field(cellTable, false)
  if (!table) return false
  const { doc } = main.state
  // The cells the table shows: a row's cells past the header's are not.
  // A short row shows empty cells up to the header's count, which are made when gone to.
  const shown = columnCount(doc, table)
  let row = place.row
  let column = place.column + (forward ? 1 : -1)
  if (column >= shown) {
    row++
    column = 0
  } else if (column < 0) {
    row--
    column = shown - 1
  }
  if (row < 0 || row >= rowCount(doc, table)) return crossTableEdge(main, table, forward ? 'right' : 'left')
  const next = cellMade(main, table, row, column)
  if (!next) return leaveTable(main, forward)
  goToCell(main, next, forward ? 'start' : 'end')
  return true
}

function cellKeys(main: EditorView, host: CellHost): Parameters<typeof keymap.of>[0] {
  // Find and go-to-line are the note's: the find bar searches the whole note.
  const search = searchKeymap
    .filter((binding) => binding.key === 'Mod-f' || binding.key === 'F3' || binding.key === 'Mod-g' || binding.key === 'Mod-Alt-g')
    .map((binding) => ({
      ...binding,
      run: binding.run && (() => binding.run!(main)),
      shift: binding.shift && (() => binding.shift!(main))
    }))
  return [
    ...search,
    { key: 'Tab', run: () => cellTab(main, host, true) },
    { key: 'Shift-Tab', run: () => cellTab(main, host, false) },
    { key: 'Enter', run: () => cellBelow(main, host) },
    {
      key: 'Shift-Enter',
      run: (view) => {
        view.dispatch(view.state.replaceSelection('<br>'), { userEvent: 'input.type' })
        return true
      }
    },
    { key: 'ArrowUp', run: (view) => cellVertical(main, host, view, false) },
    { key: 'ArrowDown', run: (view) => cellVertical(main, host, view, true) },
    { key: 'ArrowLeft', run: (view) => cellSideways(main, host, view, false) },
    { key: 'ArrowRight', run: (view) => cellSideways(main, host, view, true) },
    { key: 'Escape', run: () => leaveTable(main, true) },
    { key: 'Mod-z', run: () => undo(main), preventDefault: true },
    { key: 'Mod-y', run: () => redo(main), preventDefault: true },
    { key: 'Shift-Mod-z', run: () => redo(main), preventDefault: true }
  ]
}

// ---------------------------------------------------------------- Keeping up

/**
 * After each change of the note: the cell editor in the cell that the
 * note's cursor is in, with that cell's text and the cursor's place.
 */
function syncCells(update: ViewUpdate): void {
  const view = update.view
  const host = hosts.get(view)
  const table = view.state.field(cellTable, false)
  if (!host) {
    // Cells edited in a table that is gone, as when a reload broke its delimiter row: its source, with the note's cursor.
    if (table) {
      queueMicrotask(() => {
        const now = view.state.field(cellTable, false)
        // Not a table only out of sight, which is drawn again, with its cell editor, when it comes back.
        // A partial parse cannot tell us that the table was deleted. Keep
        // the active range until the parser reaches the end of its rows.
        if (!hosts.get(view) && now && syntaxTree(view.state).length >= now.to && !tableAt(view.state, now.from)) {
          view.dispatch({ effects: editCells.of(null) })
        }
      })
    }
    return
  }
  if (!table || view.state.field(gridRange, false)) {
    host.close()
    return
  }
  const { doc } = view.state
  const { main: selection } = view.state.selection
  const ownChange = update.transactions.some((transaction) => transaction.annotation(fromCell))
  let place = host.editor ? host.place : null
  if (place && update.docChanged) {
    place = ownChange
      ? { ...place, from: update.changes.mapPos(place.from, -1), to: update.changes.mapPos(place.to, 1) }
      : null
    // The cell's own edit can split it, as when the closing dollar of `$|x|$`
    // goes and its bars divide cells: then the cell is the one the cursor is in.
    const row = place && rowAt(doc.lineAt(place.from))
    if (place && (!row || row.bars.some((bar) => bar >= place!.from && bar < place!.to))) place = null
  }
  if (!place || selection.head < place.from || selection.head > place.to) place = cellAt(doc, table, selection.head)
  if (!place) {
    // The cursor on no cell, as on the delimiter row after a search: the table's source, to edit there.
    host.close()
    queueMicrotask(() => {
      const now = view.state.field(cellTable, false)
      if (now && !cellAt(view.state.doc, now, view.state.selection.main.head)) view.dispatch({ effects: editCells.of(null) })
    })
    return
  }
  const element = host.cellElement(place.row, place.column)
  if (!element) {
    // A cell the table does not show, as past the header's columns: its source, to edit there.
    host.close()
    queueMicrotask(() => {
      if (view.state.field(cellTable, false)) view.dispatch({ effects: editCells.of(null) })
    })
    return
  }
  if (!host.editor || host.element !== element || !host.isEditing(place.row, place.column)) {
    // Only where the user works in the table: not when the note changes while they are elsewhere.
    const focus =
      host.wantsFocus ||
      (host.editor?.hasFocus ?? false) ||
      view.hasFocus ||
      pendingPoints.has(view) ||
      // As after a menu that the table changed from, when nothing has the focus.
      document.activeElement === document.body
    host.wantsFocus = false
    // Not for a press, whose mouse selection would then go on where the press no longer is.
    const pressed = pendingPoints.has(view)
    host.open(element, place, focus)
    // Moved to by the keyboard, as down a long table: the cell comes into view.
    if (focus && !pressed) revealCell(view, element)
  }
  host.place = place
  const editor = host.editor!
  const start = place.from
  const text = doc.sliceString(place.from, place.to)
  const spec: TransactionSpec = { annotations: fromNote.of(true) }
  // Undo and redo in the note are undo and redo in the cell too, which drop its snippet stops.
  const history = update.transactions.find((transaction) => transaction.isUserEvent('undo') || transaction.isUserEvent('redo'))
  if (history) spec.userEvent = history.isUserEvent('undo') ? 'undo' : 'redo'
  if (editor.state.doc.toString() !== text) spec.changes = { from: 0, to: editor.state.doc.length, insert: text }
  // The stops of a formula put in from the library, for Tab in the cell.
  const stops = ownChange ? [] : startedStops(update.transactions, start, text.length)
  const effects: StateEffect<unknown>[] = [...stops]
  // The note changed from outside the cell, as when it was reloaded: the cell's equation numbers and footnotes follow.
  if (!ownChange && (update.docChanged || update.startState.field(equationField, false) !== update.state.field(equationField, false))) {
    effects.push(noteChanged.of(null))
  }
  // The note's marks in the cell (spelling, step checks and the rest), with their actions done in the note.
  const marks = cellMarks(view, host, place)
  if (marks.key !== host.marksKey) {
    host.marksKey = marks.key
    effects.push(...asEffects(setDiagnostics(editor.state, marks.diagnostics)))
  }
  if (effects.length > 0) spec.effects = effects
  const clamp = (pos: number): number => Math.max(0, Math.min(pos - start, text.length))
  // The note's ranges in the cell; a range elsewhere in the note has no place in it.
  const all = view.state.selection
  const inside = all.ranges.filter((range) => range.to >= place.from && range.from <= place.to)
  const ranges = (inside.length > 0 ? inside : [all.main]).map((range) =>
    EditorSelection.range(clamp(range.anchor), clamp(range.head))
  )
  const mainIndex = Math.max(0, inside.indexOf(all.main))
  const wanted = EditorSelection.create(ranges, mainIndex)
  if (spec.changes || spec.effects || spec.userEvent || !editor.state.selection.eq(wanted)) {
    editor.dispatch({ ...spec, selection: wanted })
  }
}

/** A transaction spec's effects, as a list. */
function asEffects(spec: TransactionSpec): StateEffect<unknown>[] {
  const { effects } = spec
  return effects === undefined ? [] : Array.isArray(effects) ? [...effects] : [effects as StateEffect<unknown>]
}

/**
 * The note's lint marks that lie in the cell, at their places in the cell.
 * The note checks the whole note, with what comes before the cell; the cell
 * editor shows those marks rather than checking its text alone. An action,
 * as a spelling fix, is done in the note, which gives the cell the change.
 */
function cellMarks(main: EditorView, host: CellHost, place: CellPlace): { diagnostics: Diagnostic[]; key: string } {
  const diagnostics: Diagnostic[] = []
  const keys: string[] = []
  forEachDiagnostic(main.state, (diagnostic, from, to) => {
    if (from < place.from || to > place.to) return
    keys.push(`${from - place.from}:${to - place.from}:${diagnostic.severity}:${diagnostic.source ?? ''}:${diagnostic.message}`)
    diagnostics.push({
      ...diagnostic,
      from: from - place.from,
      to: to - place.from,
      actions: diagnostic.actions?.map((action) => ({
        ...action,
        apply: (_view: EditorView, start: number, end: number) => {
          const offset = host.place?.from ?? place.from
          action.apply(main, start + offset, end + offset)
        }
      }))
    })
  })
  return { diagnostics, key: keys.join('\n') }
}

/**
 * The note gets the focus while a cell is being edited, as after a menu
 * command or the format bar: back to the cell. (The DOM's focus event,
 * since the note's `hasFocus` also asks whether the window has the focus.)
 */
const focusCell = EditorView.domEventHandlers({
  focus(_event, view) {
    if (!view.state.field(cellTable, false) || !hosts.get(view)?.editor) return false
    setTimeout(() => {
      if (view.root.activeElement === view.contentDOM && view.state.field(cellTable, false)) hosts.get(view)?.focus()
    })
    return false
  }
})

/**
 * Scrolls the note, and a wide table sideways, so the cell is in view. Only
 * those two: `scrollIntoView` would also scroll the window's other boxes,
 * which moves the note from under the mouse.
 */
export function revealCell(view: EditorView, element: HTMLElement): void {
  const margin = 8
  view.requestMeasure({
    read: () => {
      const holder = element.closest<HTMLElement>('.cm-table-preview')
      const cell = element.getBoundingClientRect()
      const note = view.scrollDOM.getBoundingClientRect()
      const wide = holder?.getBoundingClientRect()
      let down = 0
      if (cell.top < note.top) down = cell.top - note.top - margin
      else if (cell.bottom > note.bottom) down = Math.min(cell.bottom - note.bottom + margin, cell.top - note.top - margin)
      let right = 0
      if (wide && cell.left < wide.left) right = cell.left - wide.left - margin
      else if (wide && cell.right > wide.right) right = Math.min(cell.right - wide.right + margin, cell.left - wide.left - margin)
      return { holder, down, right }
    },
    write: ({ holder, down, right }) => {
      if (down) view.scrollDOM.scrollTop += down
      if (right && holder) holder.scrollLeft += right
    }
  })
}

export function startCell(
  view: EditorView,
  table: CellTable,
  row: number,
  column: number,
  caret: 'start' | 'end' | 'all' | number,
  point?: { x: number; y: number }
): boolean {
  // Adding cells to a short row can move the table's end but not its last line number.
  const lastLine = view.state.doc.lineAt(table.to).number
  const place = allPiped(view.state.doc, table) ? cellMade(view, table, row, column) : null
  if (!place) return false
  if (point) pendingPoints.set(view, point)
  const grown = { from: table.from, to: view.state.doc.line(lastLine).to }
  goToCell(view, place, caret, { effects: editCells.of(grown) })
  return true
}

/** Starts editing the table's cells at a press on a cell, the cursor at the press. */
export function pressCell(view: EditorView, table: CellTable, row: number, column: number, point: { x: number; y: number }): void {
  if (startCell(view, table, row, column, 'end', point)) return
  // A row it cannot edit cell by cell, as one without its outer bars: its source to edit.
  const { doc } = view.state
  const number = Math.min(doc.lineAt(table.from).number + (row === 0 ? 0 : row + 1), doc.lineAt(table.to).number)
  view.dispatch({ selection: { anchor: doc.line(number).from }, userEvent: 'select.pointer' })
  view.focus()
}

export type TableArrow = 'up' | 'down' | 'left' | 'right'

/** Vertical entry stays in column zero. Horizontal entry follows the text in reading order. */
export function enterCellsAt(view: EditorView, pos: number, direction: TableArrow): boolean {
  if (view.state.field(cellTable, false) === undefined) return false
  const table = tableAt(view.state, pos)
  if (!table) return false
  const { doc, selection } = view.state
  // Moving between lines of an already exposed table must keep its source visible.
  if (selection.main.head >= table.from && selection.main.head <= table.to) return false
  const row = direction === 'down' || direction === 'right' ? 0 : rowCount(doc, table) - 1
  const column = direction === 'left' ? columnCount(doc, table) - 1 : 0
  return startCell(view, table, row, column, direction === 'right' ? 'start' : 'end')
}

const editingTheme = EditorView.baseTheme({
  // The note's own cursor and selection are in the table's source, which is hidden.
  '&.cm-table-cells-editing > .cm-scroller > .cm-selectionLayer, &.cm-table-cells-editing > .cm-scroller > .cm-cursorLayer': {
    display: 'none'
  },
  // Nor do its tooltips belong there, such as the preview of a formula the cursor is in.
  '&.cm-table-cells-editing > .cm-tooltip': { display: 'none' },
  '.cm-table-preview td.cm-table-cell-active, .cm-table-preview th.cm-table-cell-active': {
    outline: '2px solid var(--accent)',
    outlineOffset: '-1px',
    cursor: 'text'
  }
})

/** Editing tables in their cells, for live preview. */
export const tableCells: Extension = [
  cellTable,
  gridRange,
  EditorView.updateListener.of(syncCells),
  focusCell,
  editingTheme
]
