import 'katex/dist/katex.min.css'
import { syntaxTree } from '@codemirror/language'
import { StateField } from '@codemirror/state'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import { REFERENCE, referenceText } from '../../../shared/equations'
import { cellBars } from '../../../shared/tableRows'
import { fileVersion, workspaceFiles } from '../links/fileIndex'
import { fillStructures } from '../chemistry/structurePictures'
import { renderNote } from '../print/renderNote'
import { calloutLook, defaultTitle, frameAt } from './callouts'
import { centerPairs } from './centerBlocks'
import { equationField } from './equationNumbers'
import { notePath } from './notePath'
import { selectionTouches } from './reading'
import { t } from '../i18n'

/**
 * More of a note shown as it reads in live preview, as Obsidian shows it:
 *
 * - list bullets as dots, and `- [ ]` tasks as boxes that a click ticks;
 * - `---` as a rule across the page;
 * - tables as tables, also inside callouts;
 * - the YAML front matter as a list of properties.
 *
 * Each shows its source again while the cursor is in it, or next to it.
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
  constructor(readonly checked: boolean) {
    super()
  }

  eq(other: TaskWidget): boolean {
    return other.checked === this.checked
  }

  toDOM(view: EditorView): HTMLElement {
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.className = 'cm-task-box'
    box.checked = this.checked
    box.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return
      event.preventDefault()
      // The marker `[ ]` starts where the box is.
      const at = view.posAtDOM(box)
      const mark = view.state.doc.sliceString(at, at + 3)
      if (!/^\[[ xX]\]$/.test(mark)) return
      view.dispatch({ changes: { from: at + 1, to: at + 2, insert: this.checked ? ' ' : 'x' }, userEvent: 'input' })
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
            decorations.push(Decoration.replace({ widget: new TaskWidget(checked) }).range(marker.from, marker.to))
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
    // A right-click also goes to the place, for the menu that follows.
    if (event.button !== 0 && event.button !== 2) return
    // Links in a table still work as links.
    if ((event.target as HTMLElement).closest('a')) return
    event.preventDefault()
    view.dispatch({ selection: { anchor: Math.min(pos(event), view.state.doc.length) } })
    view.focus()
  })
}

class TableWidget extends WidgetType {
  constructor(
    readonly source: string,
    /** Where each line of the table starts in the document, and its text. */
    readonly lines: { from: number; text: string }[],
    readonly note: string,
    readonly frame: Frame,
    /** In a centered block: the table goes in the middle too. */
    readonly centered = false,
    /** What references show, by label, as the note numbers its equations. */
    readonly labels?: ReadonlyMap<string, string>,
    /** The table's display formulas, numbered as in the note. */
    readonly display: readonly string[] = []
  ) {
    super()
  }

  /** What the table's references show, so that it is drawn again when a number changes. */
  get references(): string {
    const labels = this.labels ?? new Map<string, string>()
    return [...this.source.matchAll(REFERENCE)].map((match) => referenceText(match[1], match[2], labels)).join('\n')
  }

  eq(other: TableWidget): boolean {
    return (
      other.centered === this.centered &&
      other.references === this.references &&
      other.display.join('\n') === this.display.join('\n') &&
      other.source === this.source &&
      other.note === this.note &&
      other.lines[0]?.from === this.lines[0]?.from &&
      other.frame?.className === this.frame?.className &&
      other.frame?.style === this.frame?.style
    )
  }

  updateDOM(): boolean {
    return false
  }

  toDOM(view: EditorView): HTMLElement {
    const holder = document.createElement('div')
    holder.className = this.centered ? 'cm-table-preview cm-table-centered' : 'cm-table-preview'
    holder.innerHTML = renderNote(this.source, {
      notePath: this.note,
      files: workspaceFiles(),
      calloutLook,
      calloutTitle: defaultTitle,
      translate: t,
      equationLabels: this.labels,
      equationDisplay: this.display
    })
    void fillStructures(holder, fileVersion).then(() => view.requestMeasure())
    editOnPress(view, holder, (event) => {
      const row = (event.target as HTMLElement).closest('tr')
      const rows = [...holder.querySelectorAll('tr')]
      const index = row ? rows.indexOf(row) : 0
      // The line under the header is the delimiter row.
      const line = this.lines[index <= 0 ? 0 : index + 1] ?? this.lines[0]
      const cell = (event.target as HTMLElement).closest('td, th')
      const column = cell?.parentElement ? [...cell.parentElement.children].indexOf(cell) : 0
      // Just after the bar that starts the cell.
      const bars = cellBars(line.text)
      const at = bars[Math.min(column, bars.length - 1)] ?? -1
      return line.from + (at === -1 ? 0 : Math.min(at + 2, line.text.length))
    })
    return frameDom(this.frame, holder)
  }

  ignoreEvent(): boolean {
    return false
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
    readonly from: number
  ) {
    super()
  }

  eq(other: PropertiesWidget): boolean {
    return other.yaml === this.yaml && other.from === this.from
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
    holder.className = 'cm-properties-block'
    holder.append(box)
    // The first line of the YAML, after the opening `---`.
    editOnPress(view, holder, () => this.from + 4)
    return holder
  }

  ignoreEvent(): boolean {
    return false
  }
}

function buildBlocks(state: EditorState): DecorationSet {
  const { doc } = state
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
  syntaxTree(state).iterate({
    enter(ref) {
      if (ref.name === 'FrontMatter') {
        if (touched(state, ref.from, ref.to)) return false
        const content = ref.node.firstChild?.nextSibling
        const yaml = content && content.name !== 'FrontMatterMark' ? doc.sliceString(content.from, content.to) : ''
        decorations.push(
          Decoration.replace({ widget: new PropertiesWidget(yaml, ref.from), block: true }).range(ref.from, ref.to)
        )
        return false
      }
      if (ref.name === 'Table') {
        const first = doc.lineAt(ref.from)
        const last = doc.lineAt(ref.to)
        if (touched(state, first.from, last.to)) return false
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
          Decoration.replace({ widget: new TableWidget(source, lines, note, frame, centered, labels, displayIn(first.from, last.to)), block: true }).range(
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

const blocks = StateField.define<DecorationSet>({
  create: buildBlocks,
  update(value, transaction) {
    return transaction.docChanged ||
      transaction.selection ||
      syntaxTree(transaction.startState) !== syntaxTree(transaction.state) ||
      // Tables show the note's equation numbers, which a setting can change.
      transaction.startState.field(equationField, false) !== transaction.state.field(equationField, false)
      ? buildBlocks(transaction.state)
      : value
  },
  provide: (field) => EditorView.decorations.from(field)
})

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
  '.cm-table-preview': { padding: '6px 24px', overflowX: 'auto', cursor: 'text' },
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
  '.cm-table-preview a': { color: 'var(--accent)', textDecoration: 'none' },
  '.cm-table-preview .internal-link': { color: 'var(--accent)' },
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
export function livePreview(marks: boolean): Extension {
  return [blocks, marks ? listsAndRules : [], theme]
}
