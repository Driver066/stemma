import { syntaxTree } from '@codemirror/language'
import { StateEffect, StateField } from '@codemirror/state'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import type { MessageKey } from '../../../shared/i18n'
import { t, translate } from '../i18n'

/**
 * Callouts, written as in Obsidian: a quote whose first line names a kind.
 *
 *     > [!tip] Optional title
 *     > What the callout says.
 *
 * In the live preview modes the quote is shown as a colored box with an
 * icon and a title. Besides Obsidian's kinds there are the ones that math
 * and physics notes are made of: theorem, definition, proof and so on.
 */

type Color = 'blue' | 'teal' | 'green' | 'orange' | 'red' | 'purple' | 'gray'

const ICONS = {
  pencil: 'M11 2.5l2.5 2.5L6 12.5l-3 .5.5-3z',
  info: 'M8 14A6 6 0 108 2a6 6 0 000 12zM8 7.2v3.6M8 5.1v.1',
  clipboard: 'M5.5 3.5h-2v10h9v-10h-2M5.5 2.5h5v2h-5zM5.5 8h5M5.5 10.5h3.5',
  checkCircle: 'M8 14A6 6 0 108 2a6 6 0 000 12zM5.5 8.2l1.8 1.8 3.2-3.6',
  flame:
    'M8 14c2.4 0 4.2-1.8 4.2-4.2 0-2-1.2-3.3-2.3-4.6C9.2 4.3 8.6 3.3 8.5 2c-2 1.3-3 3-3 4.6 0 .7.2 1.4.5 2-.9-.3-1.5-1-1.7-1.8-.4.8-.6 1.7-.6 2.6C3.7 12.2 5.6 14 8 14z',
  check: 'M3.5 8.5l3 3 6-7',
  question:
    'M8 14A6 6 0 108 2a6 6 0 000 12zM6.3 6.3a1.8 1.8 0 113 1.4c-.7.5-1.3.9-1.3 1.7M8 11.3v.1',
  warning: 'M8 2.5l6 10.5H2zM8 6.5v3M8 11.3v.1',
  cross: 'M4.5 4.5l7 7M11.5 4.5l-7 7',
  bolt: 'M9 1.5L3.5 9H8l-1 5.5L12.5 7H8z',
  bug: 'M5.5 6.5a2.5 2.5 0 015 0v3a2.5 2.5 0 01-5 0zM3 8h2.5M10.5 8H13M3.5 12l2-1.3M12.5 12l-2-1.3M4 4.5l1.8 1.2M12 4.5l-1.8 1.2',
  list: 'M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.1M2.5 8h.1M2.5 12h.1',
  quote:
    'M3 9.5c0-3 1.2-4.8 3.2-5.5M3 9.5h3v3H3zM9.5 9.5c0-3 1.2-4.8 3.2-5.5M9.5 9.5h3v3h-3z',
  book: 'M2.5 3.5c2-.6 3.8-.4 5.5.6 1.7-1 3.5-1.2 5.5-.6v9c-2-.6-3.8-.4-5.5.6-1.7-1-3.5-1.2-5.5-.6zM8 4.1v9',
  bookmark: 'M4.5 2.5h7v11L8 11l-3.5 2.5z',
  square: 'M4.5 4.5h7v7h-7z',
  bubble: 'M2.5 3.5h11V11H8l-3 2.5V11H2.5z'
}

interface Kind {
  color: Color
  icon: keyof typeof ICONS
}

const KINDS: Record<string, Kind> = {
  note: { color: 'blue', icon: 'pencil' },
  abstract: { color: 'teal', icon: 'clipboard' },
  summary: { color: 'teal', icon: 'clipboard' },
  tldr: { color: 'teal', icon: 'clipboard' },
  info: { color: 'blue', icon: 'info' },
  todo: { color: 'blue', icon: 'checkCircle' },
  tip: { color: 'teal', icon: 'flame' },
  hint: { color: 'teal', icon: 'flame' },
  important: { color: 'teal', icon: 'flame' },
  success: { color: 'green', icon: 'check' },
  check: { color: 'green', icon: 'check' },
  done: { color: 'green', icon: 'check' },
  question: { color: 'orange', icon: 'question' },
  help: { color: 'orange', icon: 'question' },
  faq: { color: 'orange', icon: 'question' },
  warning: { color: 'orange', icon: 'warning' },
  caution: { color: 'orange', icon: 'warning' },
  attention: { color: 'orange', icon: 'warning' },
  failure: { color: 'red', icon: 'cross' },
  fail: { color: 'red', icon: 'cross' },
  missing: { color: 'red', icon: 'cross' },
  danger: { color: 'red', icon: 'bolt' },
  error: { color: 'red', icon: 'bolt' },
  bug: { color: 'red', icon: 'bug' },
  example: { color: 'purple', icon: 'list' },
  quote: { color: 'gray', icon: 'quote' },
  cite: { color: 'gray', icon: 'quote' },
  // For coursework.
  theorem: { color: 'purple', icon: 'book' },
  lemma: { color: 'purple', icon: 'book' },
  proposition: { color: 'purple', icon: 'book' },
  corollary: { color: 'purple', icon: 'book' },
  definition: { color: 'blue', icon: 'bookmark' },
  proof: { color: 'gray', icon: 'square' },
  remark: { color: 'gray', icon: 'bubble' },
  exercise: { color: 'orange', icon: 'pencil' },
  problem: { color: 'orange', icon: 'pencil' },
  solution: { color: 'green', icon: 'check' }
}

export interface Callout {
  /** The kind as written, in lower case. */
  kind: string
  /** The title written after the kind, or '' to use the kind's own name. */
  title: string
  /**
   * `-` if the callout starts folded, `+` if it starts open but can be
   * folded, and null if it cannot be folded.
   */
  fold: '+' | '-' | null
  /** Where `[!kind]` starts in the line, and where the title starts. */
  markFrom: number
  titleFrom: number
}

/** Reads the first line of a quote as the start of a callout, if it is one. */
export function parseCallout(line: string): Callout | null {
  const match = /^([ \t]*>[ \t]?)\[!([^\]|]+)(?:\|[^\]]*)?\]([+-]?)[ \t]*/.exec(line)
  if (!match) return null
  return {
    kind: match[2].trim().toLowerCase(),
    title: line.slice(match[0].length).trim(),
    fold: match[3] === '+' || match[3] === '-' ? match[3] : null,
    markFrom: match[1].length,
    titleFrom: match[0].length
  }
}

/** The title of a callout that does not give one: the name of its kind. */
export function defaultTitle(kind: string): string {
  if (Object.hasOwn(KINDS, kind)) return t(`callout.${kind}` as MessageKey)
  // A kind of the writer's own making is shown as written, capitalized.
  return kind.charAt(0).toUpperCase() + kind.slice(1)
}

function kindOf(name: string): Kind {
  return Object.hasOwn(KINDS, name) ? KINDS[name] : KINDS.note
}

/** The color and the icon's SVG path of a kind of callout, for showing it outside the editor. */
export function calloutLook(kind: string): { color: Color; icon: string } {
  const { color, icon } = kindOf(kind)
  return { color, icon: ICONS[icon] }
}

/** The icon of a callout and, if it has no title of its own, its kind's name. */
class TitleWidget extends WidgetType {
  constructor(
    private readonly icon: keyof typeof ICONS,
    private readonly kind: string,
    private readonly title: string
  ) {
    super()
  }

  eq(other: TitleWidget): boolean {
    return other.icon === this.icon && other.title === this.title
  }

  toDOM(): HTMLElement {
    const node = document.createElement('span')
    node.className = 'cm-callout-mark'
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 16 16')
    svg.setAttribute('aria-hidden', 'true')
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', ICONS[this.icon])
    svg.append(path)
    node.append(svg)
    // The name of a known kind follows the interface language.
    if (this.title !== '' && Object.hasOwn(KINDS, this.kind)) {
      node.append(translate(document.createElement('span'), { text: `callout.${this.kind}` as MessageKey }))
    } else {
      node.append(this.title)
    }
    return node
  }

  ignoreEvent(): boolean {
    return false
  }
}

// ---------------------------------------------------------------------------
// Folding
// ---------------------------------------------------------------------------

/** A callout that can be folded: where it starts, and where its title line ends. */
interface Foldable {
  from: number
  to: number
  titleEnd: number
  fold: '+' | '-'
}

/** The callouts of the note that can be folded, in order. */
function foldables(state: EditorState): Foldable[] {
  const found: Foldable[] = []
  const { doc } = state
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name !== 'Blockquote') return
      const first = doc.lineAt(node.from)
      const callout = parseCallout(first.text.slice(node.from - first.from))
      if (callout?.fold) {
        found.push({ from: node.from, to: node.to, titleEnd: first.to, fold: callout.fold })
      }
      return false
    }
  })
  return found
}

/** Folds or opens the callout that starts at the given position. */
export const toggleCallout = StateEffect.define<number>({
  map: (position, mapping) => mapping.mapPos(position)
})

interface Folds {
  /** Where the folded callouts start. */
  folded: number[]
  /** Where the callouts start that were already seen, so that `-` folds a callout only once. */
  known: number[]
  decorations: DecorationSet
}

const hidden = Decoration.replace({})

function foldDecorations(folded: number[], all: Foldable[]): DecorationSet {
  const ranges: Range<Decoration>[] = []
  for (const callout of all) {
    if (folded.includes(callout.from) && callout.to > callout.titleEnd) {
      ranges.push(hidden.range(callout.titleEnd, callout.to))
    }
  }
  return Decoration.set(ranges, true)
}

function updateFolds(state: EditorState, previous: Folds | null, toggles: number[]): Folds {
  const all = foldables(state)
  const starts = new Set(all.map((callout) => callout.from))
  const known = new Set((previous?.known ?? []).filter((at) => starts.has(at)))
  const folded = new Set((previous?.folded ?? []).filter((at) => starts.has(at)))
  for (const callout of all) {
    // A callout marked "-" starts folded the first time it is seen.
    if (!known.has(callout.from) && callout.fold === '-') folded.add(callout.from)
    known.add(callout.from)
  }
  for (const at of toggles) {
    if (!starts.has(at)) continue
    if (folded.has(at)) folded.delete(at)
    else folded.add(at)
  }
  // The cursor never hides in a folded callout: going there opens it.
  for (const callout of all) {
    if (!folded.has(callout.from)) continue
    const inside = state.selection.ranges.some(
      (range) => range.to > callout.titleEnd && range.from <= callout.to && range.head > callout.titleEnd
    )
    if (inside) folded.delete(callout.from)
  }
  const list = [...folded].sort((a, b) => a - b)
  return { folded: list, known: [...known], decorations: foldDecorations(list, all) }
}

const foldField = StateField.define<Folds>({
  create: (state) => updateFolds(state, null, []),
  update(value, transaction) {
    const toggles = transaction.effects
      .filter((effect) => effect.is(toggleCallout))
      .map((effect) => effect.value as number)
    if (
      toggles.length === 0 &&
      !transaction.docChanged &&
      !transaction.selection &&
      syntaxTree(transaction.startState) === syntaxTree(transaction.state)
    ) {
      return value
    }
    const mapped: Folds = transaction.docChanged
      ? {
          ...value,
          folded: value.folded.map((at) => transaction.changes.mapPos(at)),
          known: value.known.map((at) => transaction.changes.mapPos(at))
        }
      : value
    return updateFolds(transaction.state, mapped, toggles)
  },
  provide: (field) => EditorView.decorations.from(field, (value) => value.decorations)
})

/** Whether the callout that starts at `from` is folded. */
function isFolded(state: EditorState, from: number): boolean {
  return state.field(foldField, false)?.folded.includes(from) ?? false
}

/** The arrow after the title of a callout that can be folded. */
class FoldWidget extends WidgetType {
  constructor(
    private readonly from: number,
    private readonly folded: boolean
  ) {
    super()
  }

  eq(other: FoldWidget): boolean {
    return other.from === this.from && other.folded === this.folded
  }

  toDOM(view: EditorView): HTMLElement {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'cm-callout-fold'
    button.dataset.folded = String(this.folded)
    const label = this.folded ? 'callout.unfold' : 'callout.fold'
    translate(button, { title: label, 'aria-label': label })
    button.setAttribute('aria-expanded', String(!this.folded))
    button.innerHTML =
      '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 6.5L8 10l3.5-3.5"/></svg>'
    button.addEventListener('mousedown', (event) => event.preventDefault())
    button.addEventListener('click', () => {
      // The callout may have moved since the button was drawn.
      const line = view.state.doc.lineAt(Math.min(view.posAtDOM(button), view.state.doc.length))
      const start = foldables(view.state).find(
        (callout) => view.state.doc.lineAt(callout.from).number === line.number
      )
      if (start) view.dispatch({ effects: toggleCallout.of(start.from) })
    })
    return button
  }

  ignoreEvent(): boolean {
    return true
  }
}

function build(view: EditorView, hideMarks: boolean): DecorationSet {
  const { state } = view
  const { doc } = state
  const decorations: Range<Decoration>[] = []
  // A quote that reaches across two visible ranges is met twice.
  let done = 0
  for (const visible of view.visibleRanges) {
    const firstVisible = doc.lineAt(visible.from).number
    const lastVisible = doc.lineAt(visible.to).number
    syntaxTree(state).iterate({
      from: visible.from,
      to: visible.to,
      enter(node) {
        if (node.name !== 'Blockquote') return
        const first = doc.lineAt(node.from)
        const callout = parseCallout(first.text.slice(node.from - first.from))
        if (!callout) return
        const kind = kindOf(callout.kind)
        const start = first.number
        const end = doc.lineAt(node.to).number

        // A block formula is shown as a single line while the cursor is
        // elsewhere. If the callout ends with one, that line is its last.
        const tail = node.node.lastChild
        const tailShown =
          tail?.name === 'BlockMath' &&
          tail.getChildren('MathMark').length === 2 &&
          !state.selection.ranges.some((range) => range.from <= tail.to && range.to >= tail.from)
        const folded = callout.fold !== null && isFolded(state, node.from)
        const lastShown = folded ? start : tail && tailShown ? doc.lineAt(tail.from).number : end
        const seen = done >= start
        const from = Math.max(start, firstVisible, done + 1)
        const to = Math.min(end, lastVisible)
        for (let number = from; number <= to; number++) {
          const classes = ['cm-callout', `cm-callout-${kind.color}`]
          if (number === start) classes.push('cm-callout-title')
          if (number === end || number === lastShown) classes.push('cm-callout-last')
          decorations.push(
            Decoration.line({ class: classes.join(' ') }).range(doc.line(number).from)
          )
          done = number
        }

        if (callout.fold && !seen && start >= firstVisible) {
          decorations.push(
            Decoration.widget({ widget: new FoldWidget(node.from, folded), side: 1 }).range(first.to)
          )
        }

        // With the cursor elsewhere, the icon stands in for "[!kind]".
        const touched = state.selection.ranges.some(
          (range) => range.from <= first.to && range.to >= first.from
        )
        if (hideMarks && !touched && !seen && start >= firstVisible) {
          const title = callout.title === '' ? defaultTitle(callout.kind) : ''
          decorations.push(
            Decoration.replace({ widget: new TitleWidget(kind.icon, callout.kind, title) }).range(
              node.from + callout.markFrom,
              node.from + callout.titleFrom
            )
          )
        }
        // A callout inside this one is part of its text.
        return false
      }
    })
  }
  return Decoration.set(decorations, true)
}

const theme = EditorView.baseTheme({
  '.cm-line.cm-callout': {
    '--callout-color': 'var(--icon-blue)',
    // The text of a quote is muted; the text of a callout is not.
    '--quote-color': 'var(--text)',
    backgroundColor: 'color-mix(in srgb, var(--callout-color) 9%, transparent)',
    // The bar of a plain quote gives way to the callout's own.
    boxShadow: 'none',
    position: 'relative'
  },
  // The bar at the left. Each line's piece reaches a pixel into the lines
  // next to it: line heights are not whole pixels, and pieces that only
  // touch would leave a faint seam.
  '.cm-line.cm-callout::before': {
    content: '""',
    position: 'absolute',
    left: '0',
    top: '-1px',
    bottom: '-1px',
    width: '3px',
    backgroundColor: 'var(--callout-color)'
  },
  '.cm-line.cm-callout-title::before': { top: '0', borderTopLeftRadius: '6px' },
  '.cm-line.cm-callout-last::before': { bottom: '0', borderBottomLeftRadius: '6px' },
  '.cm-line.cm-callout-teal': { '--callout-color': 'var(--icon-teal)' },
  '.cm-line.cm-callout-green': { '--callout-color': 'var(--icon-green)' },
  '.cm-line.cm-callout-orange': { '--callout-color': 'var(--icon-orange)' },
  '.cm-line.cm-callout-red': { '--callout-color': 'var(--icon-red)' },
  '.cm-line.cm-callout-purple': { '--callout-color': 'var(--icon-purple)' },
  '.cm-line.cm-callout-gray': { '--callout-color': 'var(--text-muted)' },
  '.cm-line.cm-callout-title': {
    '--quote-color': 'var(--callout-color)',
    color: 'var(--callout-color)',
    fontWeight: '600',
    paddingTop: '4px',
    borderRadius: '6px 6px 0 0'
  },
  '.cm-line.cm-callout-last': { paddingBottom: '4px', borderRadius: '0 0 6px 6px' },
  '.cm-line.cm-callout-title.cm-callout-last': { borderRadius: '6px' },
  '.cm-callout-mark': { color: 'var(--callout-color)' },
  '.cm-callout-fold': {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '1.4em',
    height: '1.4em',
    marginLeft: '0.3em',
    padding: '0',
    border: 'none',
    borderRadius: '4px',
    background: 'transparent',
    color: 'var(--callout-color)',
    verticalAlign: '-0.3em',
    cursor: 'pointer'
  },
  '.cm-callout-fold:hover': { backgroundColor: 'color-mix(in srgb, var(--callout-color) 15%, transparent)' },
  '.cm-callout-fold svg': {
    width: '1em',
    height: '1em',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '1.6',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    transition: 'transform 120ms ease'
  },
  '.cm-callout-fold[data-folded="true"] svg': { transform: 'rotate(-90deg)' },
  '.cm-callout-mark svg': {
    width: '1em',
    height: '1em',
    marginRight: '0.4em',
    verticalAlign: '-0.12em',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '1.4',
    strokeLinecap: 'round',
    strokeLinejoin: 'round'
  }
})

/**
 * Shows callouts as boxes. With `hideMarks`, `[!kind]` gives way to the
 * icon while the cursor is on another line; without it the source stays.
 */
export function callouts(hideMarks: boolean): Extension {
  return [
    theme,
    foldField,
    ViewPlugin.fromClass(
      class {
        decorations: DecorationSet

        constructor(view: EditorView) {
          this.decorations = build(view, hideMarks)
        }

        update(update: ViewUpdate): void {
          if (
            update.docChanged ||
            update.viewportChanged ||
            update.selectionSet ||
            update.startState.field(foldField, false) !== update.state.field(foldField, false) ||
            syntaxTree(update.startState) !== syntaxTree(update.state)
          ) {
            this.decorations = build(update.view, hideMarks)
          }
        }
      },
      { decorations: (plugin) => plugin.decorations }
    )
  ]
}
