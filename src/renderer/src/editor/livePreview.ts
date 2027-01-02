import 'katex/dist/katex.min.css'
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { StateField } from '@codemirror/state'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import { REFERENCE, referenceText } from '../../../shared/equations'
import { parseTable } from '../../../shared/tableFormat'
import { cellBars } from '../../../shared/tableRows'
import { fileVersion, workspaceFiles } from '../links/fileIndex'
import { openMarkdownLink, openWebLink, openWikiLink } from '../links/openLink'
import { mouseLinkClick, TABLE_LINK } from './linkClick'
import { fillStructures } from '../chemistry/structurePictures'
import { renderNote } from '../print/renderNote'
import { markRenderedBold } from './boldHan'
import { calloutLook, defaultTitle, frameAt } from './callouts'
import { centerPairs } from './centerBlocks'
import { equationField } from './equationNumbers'
import { notePath, resolveAttachment } from './notePath'
import { formatErasing } from './studyTape'
import { selectionTouches } from './reading'
import { CellHost, cellTable, pressCell, tableCells } from './tableCells'
import { gridControls, gridSources } from './tableControls'
import { t } from '../i18n'

/**
 * More of a note shown as it reads in live preview, as Obsidian shows it:
 *
 * - list bullets as dots, and `- [ ]` tasks as boxes that a click ticks;
 * - `---` as a rule across the page;
 * - tables as tables, also inside callouts;
 * - the YAML front matter as a list of properties.
 *
 * Each shows its source again while the cursor is in it, or next to it,
 * apart from tables, whose cells are edited in place (tableCells.ts).
 */

type Frame = { className: string; style: string } | null

/** True if a cursor or selection is inside the range or touches either end. */
function touched(state: EditorState, from: number, to: number): boolean {
  return selectionTouches(state, from, to)
}

// ------------------------------------------------------------ Lists and rules

class BulletWidget extends WidgetType {
  eq(): boolean {
    return true
  }

  toDOM(): HTMLElement {
    const span = document.createElement('span')
    span.className = 'cm-list-bullet'
    span.textContent = '•'
    return span
  }

  ignoreEvent(): boolean {
    return false
  }
}

class TaskWidget extends WidgetType {
  constructor(readonly checked: boolean, readonly readOnly: boolean, readonly label: string) {
    super()
  }

  eq(other: TaskWidget): boolean {
    return other.checked === this.checked && other.readOnly === this.readOnly && other.label === this.label
  }

  toDOM(view: EditorView): HTMLElement {
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.className = 'cm-task-box'
    box.setAttribute('aria-label', this.label)
    box.checked = this.checked
    box.disabled = this.readOnly
    const toggle = (): void => {
      if (this.readOnly || view.state.readOnly) return
      // The marker `[ ]` starts where the box is.
      const at = view.posAtDOM(box)
      const mark = view.state.doc.sliceString(at, at + 3)
      if (!/^\[[ xX]\]$/.test(mark)) return
      view.dispatch({ changes: { from: at + 1, to: at + 2, insert: this.checked ? ' ' : 'x' }, userEvent: 'input.task' })
    }
    box.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return
      event.preventDefault()
      toggle()
    })
    box.addEventListener('keydown', (event) => {
      if (event.isComposing || (event.key !== ' ' && event.key !== 'Enter')) return
      event.preventDefault()
      const at = view.posAtDOM(box)
      toggle()
      // The checked widget replaces the old one. Keep keyboard focus on this task.
      for (const next of view.contentDOM.querySelectorAll<HTMLInputElement>('.cm-task-box')) {
        if (view.posAtDOM(next) === at) {
          next.focus({ preventScroll: true })
          break
        }
      }
    })
    return box
  }

  ignoreEvent(): boolean {
    return true
  }
}

class RuleWidget extends WidgetType {
  eq(): boolean {
    return true
  }

  toDOM(): HTMLElement {
    const rule = document.createElement('span')
    rule.className = 'cm-hr'
    return rule
  }

  ignoreEvent(): boolean {
    return false
  }
}

const bullet = Decoration.replace({ widget: new BulletWidget() })
const hidden = Decoration.replace({})
const ruleLine = Decoration.line({ class: 'cm-hr-line' })
const taskDone = Decoration.mark({ class: 'cm-task-done' })

function buildMarks(view: EditorView): DecorationSet {
  const { state } = view
  const decorations: Range<Decoration>[] = []
  for (const visible of view.visibleRanges) {
    syntaxTree(state).iterate({
      from: visible.from,
      to: visible.to,
      enter(ref) {
        if (ref.name === 'ListMark' && ref.node.parent?.parent?.name === 'BulletList') {
          const task = ref.node.parent.getChild('Task')
          const marker = task?.getChild('TaskMarker')
          if (task && marker) {
            // `- [ ] text`: the box alone, in place of both marks.
            if (touched(state, ref.from, marker.to)) return
            decorations.push(hidden.range(ref.from, marker.from))
            const checked = /[xX]/.test(state.doc.sliceString(marker.from + 1, marker.from + 2))
            const label = state.doc.sliceString(marker.to, state.doc.lineAt(marker.to).to).trim()
            decorations.push(Decoration.replace({ widget: new TaskWidget(checked, state.readOnly, label) }).range(marker.from, marker.to))
            if (checked && task.to > marker.to + 1) decorations.push(taskDone.range(marker.to + 1, task.to))
            return
          }
          if (!touched(state, ref.from, ref.to)) decorations.push(bullet.range(ref.from, ref.to))
        } else if (ref.name === 'HorizontalRule') {
          const line = state.doc.lineAt(ref.from)
          if (touched(state, line.from, line.to)) return
          decorations.push(ruleLine.range(line.from))
          decorations.push(Decoration.replace({ widget: new RuleWidget() }).range(ref.from, ref.to))
        }
      }
    })
  }
  return Decoration.set(decorations, true)
}

const listsAndRules = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet

    constructor(view: EditorView) {
      this.decorations = buildMarks(view)
    }

    update(update: ViewUpdate): void {
      if (
        update.docChanged ||
        update.viewportChanged ||
        update.selectionSet ||
        syntaxTree(update.startState) !== syntaxTree(update.state)
      ) {
        this.decorations = buildMarks(update.view)
      }
    }
  },
  { decorations: (plugin) => plugin.decorations }
)

// ----------------------------------------------------- Tables and properties

/** The quote marks that start each line of a table in a quote or callout. */
const QUOTE_PREFIX = /^[ \t]*(?:>[ \t]?)*/

function frameDom(frame: Frame, content: HTMLElement): HTMLElement {
  if (!frame) return content
  const wrap = document.createElement('div')
  wrap.className = frame.className
  wrap.setAttribute('style', frame.style)
  wrap.append(content)
  return wrap
}

/** Puts the cursor at `pos` when the block is pressed, so that its source shows. */
function editOnPress(view: EditorView, element: HTMLElement, pos: (event: MouseEvent) => number): void {
  element.addEventListener('mousedown', (event) => {
    if (view.state.readOnly) return
    // A right-click also goes to the place, for the menu that follows.
    if (event.button !== 0 && event.button !== 2) return
    // Links in a table still work as links.
    if ((event.target as HTMLElement).closest('a')) return
    event.preventDefault()
    view.dispatch({ selection: { anchor: Math.min(pos(event), view.state.doc.length) } })
    view.focus()
  })
}

/** How many columns a table shows: as many as its header row has cells. */
function headerColumns(widget: TableWidget): number {
  const header = widget.source.split('\n')[0] ?? ''
  const bars = cellBars(header)
  const trimmed = header.trim()
  // The outer bars, where the row has them, divide no cells.
  return bars.length + 1 - (trimmed.startsWith('|') ? 1 : 0) - (trimmed.endsWith('|') && trimmed.length > 1 ? 1 : 0)
}

/** What a table's widget keeps of the table it shows, updated as the table changes while its cells are edited. */
class TableDom {
  host: CellHost | null = null

  constructor(
    readonly view: EditorView,
    readonly holder: HTMLElement,
    public widget: TableWidget
  ) {
    gridSources.set(holder, () => this.widget.lines)
    this.render()
    if (widget.editing) this.host = this.makeHost(widget.marks)
    holder.addEventListener('mousedown', (event) => this.press(event))
    holder.addEventListener('click', (event) => this.follow(event))
    holder.addEventListener('auxclick', (event) => this.follow(event))
  }

  /** The table typeset, as an element apart from the editor. */
  private typeset(): HTMLElement {
    const box = document.createElement('div')
    box.innerHTML = renderNote(this.widget.source, {
      notePath: this.widget.note,
      attachment: this.view.state.facet(resolveAttachment),
      previewLinks: true,
      files: workspaceFiles(),
      calloutLook,
      calloutTitle: defaultTitle,
      translate: t,
      equationLabels: this.widget.labels,
      equationDisplay: this.widget.display
    })
    markRenderedBold(box)
    return box
  }

  render(): void {
    const box = this.typeset()
    this.holder.replaceChildren(...box.childNodes)
    void fillStructures(this.holder, fileVersion).then(() => this.view.requestMeasure())
  }

  cell(root: HTMLElement, row: number, column: number): HTMLElement | null {
    const table = root.querySelector('table')
    return (table?.rows[row]?.cells[column] as HTMLElement | undefined) ?? null
  }

  /** Shows a cell typeset again, as it reads now. */
  restore(element: HTMLElement, row: number, column: number): void {
    const fresh = this.cell(this.typeset(), row, column)
    element.replaceChildren(...(fresh ? fresh.childNodes : []))
    void fillStructures(element, fileVersion).then(() => this.view.requestMeasure())
  }

  /**
   * The table changed while its cells are edited: the cells that changed
   * are typeset again, apart from the one being edited, which shows its
   * own text. If rows or columns came or went, the whole table is.
   */
  private makeHost(marks: boolean): CellHost {
    return new CellHost(
      this.view,
      marks,
      (row, column) => this.cell(this.holder, row, column),
      (element, row, column) => this.restore(element, row, column)
    )
  }

  update(widget: TableWidget): void {
    // Formatting marks shown or hidden anew: a cell editor made for that, in the same cell.
    if (this.host && widget.marks !== this.widget.marks) {
      const editor = this.host.editor
      const focused = (editor?.hasFocus || editor?.dom.contains(document.activeElement)) ?? false
      this.host.destroy()
      this.host = this.makeHost(widget.marks)
      this.host.wantsFocus = focused
    }
    const previous = this.widget
    const before = this.widget.cells
    const alignedBefore = this.widget.aligns
    // Equation numbers changed: every cell is typeset again, as its references may show one.
    const renumbered =
      widget.references !== this.widget.references || widget.display.join('\n') !== this.widget.display.join('\n')
    this.widget = widget
    const after = widget.cells
    // The rows as written are padded to the widest; the table shows as many columns as its header has.
    const sameShape =
      before.length === after.length &&
      before.every((cells, row) => cells.length === after[row].length) &&
      headerColumns(previous) === headerColumns(widget)
    // A table its parser cannot read has no cells to compare: drawn anew.
    if (!sameShape || after.length === 0) {
      this.host?.detach()
      this.render()
      return
    }
    let fresh: HTMLElement | null = null
    // A column aligned anew, from the table menu: every cell takes its new alignment, the edited one too.
    if (widget.aligns !== alignedBefore) {
      const typeset = (fresh = this.typeset())
      after.forEach((cells, row) =>
        cells.forEach((_, column) => {
          const style = this.cell(typeset, row, column)?.getAttribute('style')
          const element = this.cell(this.holder, row, column)
          if (!element) return
          if (style) element.setAttribute('style', style)
          else element.removeAttribute('style')
        })
      )
    }
    after.forEach((cells, row) =>
      cells.forEach((text, column) => {
        if ((text === before[row][column] && !renumbered) || this.host?.isEditing(row, column)) return
        const element = this.cell(this.holder, row, column)
        fresh ??= this.typeset()
        const typeset = this.cell(fresh, row, column)
        if (element && typeset) {
          element.replaceChildren(...typeset.childNodes)
          void fillStructures(element, fileVersion).then(() => this.view.requestMeasure())
        }
      })
    )
  }

  /** Use the actual link, since every cell maps to the same editor position. */
  private follow(event: MouseEvent): void {
    const link = (event.target as Element).closest<HTMLElement>(TABLE_LINK)
    if (!link) return
    event.preventDefault()
    event.stopPropagation()
    const where = mouseLinkClick(event, true, true)
    if (!where) return
    const from = this.view.state.facet(notePath)()
    const { wikiTarget, wikiHeading } = link.dataset
    if (wikiTarget !== undefined) {
      void openWikiLink(wikiTarget, wikiHeading ?? null, from, where === 'tab')
      return
    }
    const href = link.getAttribute('href')
    if (!href) return
    if (/^https?:\/\//i.test(href)) openWebLink(href)
    else if (!/^[a-z][a-z0-9+.-]*:|^\/\//i.test(href)) void openMarkdownLink(href, from, where === 'tab')
  }

  private press(event: MouseEvent): void {
    // Keep CodeMirror from placing the caret at the table boundary and
    // replacing the whole widget with source before the click arrives.
    if ((event.target as Element).closest(TABLE_LINK)) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (this.view.state.readOnly) return
    // A right-click also goes to the place, for the menu that follows.
    if (event.button !== 0 && event.button !== 2) return
    // Taken already, as by a footnote's number in the cell editor, which leaves the table.
    if (event.defaultPrevented || !this.holder.contains(event.target as Node)) return
    const target = event.target as HTMLElement
    const active = target.closest('.cm-table-cell-active')
    if (active) {
      // Inside the cell editor, it takes the press; beside it in the cell, it gets the focus.
      if (!this.host?.editor?.dom.contains(target)) {
        event.preventDefault()
        this.host?.focus()
      }
      return
    }
    event.preventDefault()
    const { lines } = this.widget
    const last = lines[lines.length - 1]
    const table = { from: lines[0].from, to: last.from + last.text.length }
    const cell = target.closest('td, th')
    const row = cell?.parentElement instanceof HTMLTableRowElement ? cell.parentElement.rowIndex : 0
    const column = cell instanceof HTMLTableCellElement ? cell.cellIndex : 0
    pressCell(this.view, table, row, column, { x: event.clientX, y: event.clientY })
  }

  destroy(): void {
    this.host?.destroy()
  }
}

/** The table each table widget's element shows. */
const tableDoms = new WeakMap<HTMLElement, TableDom>()

class TableWidget extends WidgetType {
  /** The text of each cell, by row as the table shows them (no delimiter row). */
  readonly cells: string[][]
  /** The columns' alignments, as text to compare. */
  readonly aligns: string

  constructor(
    readonly source: string,
    /** Where each line of the table starts in the document, and its text. */
    readonly lines: { from: number; text: string }[],
    readonly note: string,
    readonly frame: Frame,
    /** In a centered block: the table goes in the middle too. */
    readonly centered: boolean,
    /** Whether its cells are being edited. */
    readonly editing: boolean,
    /** Whether formatting marks are hidden, for the cell editor. */
    readonly marks: boolean,
    readonly readOnly: boolean,
    /** What references show, by label, as the note numbers its equations. */
    readonly labels?: ReadonlyMap<string, string>,
    /** The table's display formulas, numbered as in the note. */
    readonly display: readonly string[] = []
  ) {
    super()
    const table = parseTable(lines.map((line) => line.text))
    this.cells = table?.rows ?? []
    this.aligns = (table?.aligns ?? []).join()
  }

  /** What the table's references show, so that it is drawn again when a number changes. */
  get references(): string {
    const labels = this.labels ?? new Map<string, string>()
    return [...this.source.matchAll(REFERENCE)].map((match) => referenceText(match[1], match[2], labels)).join('\n')
  }

  eq(other: TableWidget): boolean {
    return (
      other.readOnly === this.readOnly &&
      other.centered === this.centered &&
      other.editing === this.editing &&
      other.marks === this.marks &&
      other.references === this.references &&
      other.display.join('\n') === this.display.join('\n') &&
      other.source === this.source &&
      other.note === this.note &&
      other.lines[0]?.from === this.lines[0]?.from &&
      other.frame?.className === this.frame?.className &&
      other.frame?.style === this.frame?.style
    )
  }

  updateDOM(dom: HTMLElement): boolean {
    // While its cells are edited the table stays, so that the cell editor keeps its place and focus.
    const table = tableDoms.get(dom)
    if (!table?.host || !this.editing || !table.widget.editing) return false
    if (
      table.widget.note !== this.note ||
      table.widget.centered !== this.centered ||
      table.widget.frame?.className !== this.frame?.className ||
      table.widget.frame?.style !== this.frame?.style
    ) {
      return false
    }
    table.update(this)
    return true
  }

  toDOM(view: EditorView): HTMLElement {
    const holder = document.createElement('div')
    if (this.readOnly) holder.tabIndex = -1
    holder.className = this.centered ? 'cm-table-preview cm-table-centered' : 'cm-table-preview'
    const table = new TableDom(view, holder, this)
    const dom = frameDom(this.frame, holder)
    tableDoms.set(dom, table)
    return dom
  }

  destroy(dom: HTMLElement): void {
    tableDoms.get(dom)?.destroy()
  }

  /** Events in the cell editor are its own, not the note's. */
  ignoreEvent(event: Event): boolean {
    if (this.readOnly) return true
    const node = event.type === 'selectionchange' ? document.getSelection()?.anchorNode : (event.target as Node | null)
    const element = node instanceof Element ? node : node?.parentElement
    return Boolean(element?.closest('.cm-table-cell-active'))
  }
}

/** A property's value as written: plain, quoted, or a list. */
interface Property {
  key: string
  values: string[]
}

/** The properties of simple YAML front matter: keys with a value or a list of values. */
export function readProperties(yaml: string): Property[] | null {
  const properties: Property[] = []
  const unquote = (text: string): string => text.trim().replace(/^(["'])(.*)\1$/, '$2')
  for (const line of yaml.split('\n')) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue
    const item = /^\s+-\s+(.*)$/.exec(line) ?? /^-\s+(.*)$/.exec(line)
    if (item && properties.length > 0) {
      properties[properties.length - 1].values.push(unquote(item[1]))
      continue
    }
    const pair = /^([^\s:#][^:]*):(?:\s+(.*))?$/.exec(line)
    if (!pair) return null
    const value = (pair[2] ?? '').trim()
    const inline = /^\[(.*)\]$/.exec(value)
    properties.push({
      key: pair[1].trim(),
      values: inline ? inline[1].split(',').map(unquote).filter(Boolean) : value === '' ? [] : [unquote(value)]
    })
  }
  return properties
}

class PropertiesWidget extends WidgetType {
  constructor(
    readonly yaml: string,
    readonly from: number,
    readonly readOnly: boolean
  ) {
    super()
  }

  eq(other: PropertiesWidget): boolean {
    return other.yaml === this.yaml && other.from === this.from && other.readOnly === this.readOnly
  }

  toDOM(view: EditorView): HTMLElement {
    const box = document.createElement('div')
    box.className = 'cm-properties'
    const properties = readProperties(this.yaml)
    if (properties === null) {
      // YAML beyond keys and lists: shown as it is written.
      const pre = document.createElement('pre')
      pre.className = 'cm-properties-raw'
      pre.textContent = this.yaml
      box.append(pre)
    } else {
      for (const { key, values } of properties) {
        const row = document.createElement('div')
        row.className = 'cm-property'
        const name = document.createElement('span')
        name.className = 'cm-property-key'
        name.textContent = key
        const value = document.createElement('span')
        value.className = 'cm-property-value'
        if (values.length > 1 || key === 'tags' || key === 'aliases') {
          for (const text of values) {
            const chip = document.createElement('span')
            chip.className = 'cm-property-chip'
            chip.textContent = key === 'tags' ? `#${text.replace(/^#/, '')}` : text
            value.append(chip)
          }
        } else {
          value.textContent = values[0] ?? ''
        }
        row.append(name, value)
        box.append(row)
      }
    }
    // The space around the box is the holder's padding: the editor measures
    // a block's height without its margins, and clicks below it would land
    // on the wrong line.
    const holder = document.createElement('div')
    if (this.readOnly) holder.tabIndex = -1
    holder.className = 'cm-properties-block'
    holder.append(box)
    // The first line of the YAML, after the opening `---`.
    editOnPress(view, holder, () => this.from + 4)
    return holder
  }

  ignoreEvent(): boolean {
    return this.readOnly
  }
}

function buildBlocks(state: EditorState, marks: boolean): DecorationSet {
  const { doc } = state
  const editing = state.field(cellTable, false)
  const decorations: Range<Decoration>[] = []
  const note = state.facet(notePath)()
  // The centered blocks, found when the first table needs them.
  let centers: ReturnType<typeof centerPairs> | undefined
  // References in tables show the numbers of the whole note's equations.
  const numbers = state.field(equationField, false)
  const labels = numbers?.plan.labels
  // And its display formulas the numbers they have in the note.
  const displayIn = (from: number, to: number): string[] => {
    if (!numbers) return []
    const found: [number, string][] = []
    for (const [at, index] of numbers.index) if (at >= from && at < to) found.push([at, numbers.plan.display[index]])
    return found.sort((a, b) => a[0] - b[0]).map(([, tex]) => tex)
  }
  // A slow edit can leave the incremental parser before the table.
  // Give it a chance to reach the active cell before replacing its editor.
  const tree = syntaxTree(state)
  const blocks = editing && tree.length < editing.to ? ensureSyntaxTree(state, editing.to, 40) ?? tree : tree
  blocks.iterate({
    enter(ref) {
      if (ref.name === 'FrontMatter') {
        // A YAML fragment in a notebook cell does not describe the file.
        if (/\.ipynb$/i.test(note)) return false
        if (touched(state, ref.from, ref.to)) return false
        const content = ref.node.firstChild?.nextSibling
        const yaml = content && content.name !== 'FrontMatterMark' ? doc.sliceString(content.from, content.to) : ''
        decorations.push(
          Decoration.replace({ widget: new PropertiesWidget(yaml, ref.from, state.readOnly), block: true }).range(ref.from, ref.to)
        )
        return false
      }
      if (ref.name === 'Table') {
        if (state.field(formatErasing, false)) return false
        const first = doc.lineAt(ref.from)
        const last = doc.lineAt(ref.to)
        // A table whose cells are edited stays a table; another shows its source while the cursor is in it.
        const cells = Boolean(editing && editing.from <= last.to && editing.to >= first.from)
        if (!cells && touched(state, first.from, last.to)) return false
        const lines: { from: number; text: string }[] = []
        for (let number = first.number; number <= last.number; number++) {
          const line = doc.line(number)
          lines.push({ from: line.from, text: line.text })
        }
        const source = lines.map((line) => line.text.replace(QUOTE_PREFIX, '')).join('\n')
        // In a quote or a callout the table continues its box.
        const inQuote = first.from !== ref.from && /^[ \t]*>/.test(first.text)
        const frame = inQuote ? frameAt(state, last.from + Math.min(1, last.length)) : null
        centers ??= centerPairs(state)
        const centered = centers.some(([open, close]) => open.to <= ref.from && ref.to <= close.from)
        decorations.push(
          Decoration.replace({
            widget: new TableWidget(source, lines, note, frame, centered, cells, marks, state.readOnly, labels, displayIn(first.from, last.to)),
            block: true
          }).range(
            first.from,
            last.to
          )
        )
        return false
      }
      return undefined
    }
  })
  return Decoration.set(decorations, true)
}

const blocksFor = (marks: boolean): StateField<DecorationSet> =>
  StateField.define<DecorationSet>({
    create: (state) => buildBlocks(state, marks),
    update(value, transaction) {
      return transaction.docChanged ||
        transaction.selection ||
        transaction.startState.field(formatErasing, false) !== transaction.state.field(formatErasing, false) ||
        transaction.startState.field(cellTable, false) !== transaction.state.field(cellTable, false) ||
        syntaxTree(transaction.startState) !== syntaxTree(transaction.state) ||
        // Tables show the note's equation numbers, which a setting can change.
        transaction.startState.field(equationField, false) !== transaction.state.field(equationField, false)
        ? buildBlocks(transaction.state, marks)
        : value
    },
    provide: (field) => EditorView.decorations.from(field)
  })

const blocks = { hidden: blocksFor(true), shown: blocksFor(false) }

const theme = EditorView.baseTheme({
  '.cm-list-bullet': {
    display: 'inline-block',
    color: 'var(--text-muted)',
    width: '0.6em',
    textAlign: 'center',
    fontWeight: '700',
    transform: 'scale(1.15)'
  },
  '.cm-task-box': {
    width: '1em',
    height: '1em',
    margin: '0 0.15em 0 0',
    verticalAlign: '-0.12em',
    cursor: 'pointer',
    accentColor: 'var(--accent)'
  },
  '.cm-task-box:disabled': { cursor: 'default' },
  '.cm-task-done': { color: 'var(--text-muted)', textDecoration: 'line-through' },
  '.cm-hr': {
    display: 'inline-block',
    width: '100%',
    height: '0',
    verticalAlign: 'middle',
    borderTop: '1px solid var(--border-strong)'
  },
  // As far in as the text of the lines around it.
  // Padding rather than margins, which the editor would not measure.
  '.cm-table-preview': { padding: '6px var(--editor-inline-padding, 24px)', overflowX: 'auto', cursor: 'text' },
  '.cm-callout-frame > .cm-table-preview, .cm-quote-frame > .cm-table-preview': { padding: '2px 0 0' },
  '.cm-table-preview table': { borderCollapse: 'collapse', margin: '0' },
  '.cm-table-centered table': { marginLeft: 'auto', marginRight: 'auto' },
  '.cm-table-preview th, .cm-table-preview td': {
    border: '1px solid var(--border-strong)',
    padding: '4px 10px',
    verticalAlign: 'top'
  },
  '.cm-table-preview th': { fontWeight: '600', backgroundColor: 'color-mix(in srgb, var(--text) 5%, transparent)' },
  '.cm-table-preview p': { margin: '0' },
  '.cm-table-preview mark': { backgroundColor: 'var(--highlight)', color: 'inherit', borderRadius: '2px' },
  '.cm-table-preview a, .cm-table-preview .internal-link': {
    color: 'var(--link-color, var(--accent))', cursor: 'pointer', textDecoration: 'none'
  },
  '.cm-table-preview a:hover, .cm-table-preview .internal-link:hover': { textDecoration: 'underline' },
  '.cm-properties-block': { padding: '4px 24px 12px' },
  '.cm-properties': {
    padding: '6px 0',
    borderBottom: '1px solid var(--border)',
    fontSize: '0.9em',
    cursor: 'text'
  },
  '.cm-property': { display: 'flex', gap: '12px', padding: '2px 0', alignItems: 'baseline' },
  '.cm-property-key': { flex: '0 0 9em', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis' },
  '.cm-property-value': { flex: '1', display: 'flex', flexWrap: 'wrap', gap: '4px', minWidth: '0' },
  '.cm-property-chip': {
    padding: '0 7px',
    borderRadius: '10px',
    backgroundColor: 'color-mix(in srgb, var(--accent) 12%, transparent)',
    color: 'var(--accent)'
  },
  '.cm-properties-raw': { margin: '0', fontFamily: 'var(--font-mono)', fontSize: '0.9em', whiteSpace: 'pre-wrap' }
})

/**
 * The parts of live preview beyond hidden marks. `marks` says whether list
 * bullets, task boxes and rules are drawn too, as they are when the marks
 * are hidden; tables and properties are drawn either way.
 */
export function livePreview(marks: boolean, readOnly = false): Extension {
  // The cells being edited first, for the tables to know.
  return [readOnly ? [] : [tableCells, gridControls], marks ? blocks.hidden : blocks.shown, marks ? listsAndRules : [], theme]
}
