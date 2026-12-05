import { syntaxTree } from '@codemirror/language'
import { StateEffect, StateField } from '@codemirror/state'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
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

export type Color = 'blue' | 'teal' | 'green' | 'orange' | 'red' | 'purple' | 'gray'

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
      // A callout inside this one may fold too.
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
  // A folded callout inside another folded one is already hidden.
  let hiddenTo = -1
  for (const callout of all) {
    if (callout.from < hiddenTo) continue
    if (folded.includes(callout.from) && callout.to > callout.titleEnd) {
      ranges.push(hidden.range(callout.titleEnd, callout.to))
      hiddenTo = callout.to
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

/** The color of a kind as CSS. */
function cssColor(color: Color): string {
  return color === 'gray' ? 'var(--text-muted)' : `var(--icon-${color})`
}

/** How far each callout inside another is indented, and the room on its right. */
const NEST_STEP = '1.25em'
const NEST_RIGHT = '8px'

/**
 * The look of a line inside callouts that sit in another callout: the boxes
 * of the inner ones, drawn over the outer box, and the text moved in to sit
 * inside the innermost. `colors` are the inner callouts' colors, outermost
 * first; `opens` and `closes` say which of them start or end on this line,
 * so that their boxes leave a little of the outer box above or below.
 */
export function nestedStyle(colors: Color[], opens: boolean[] = [], closes: boolean[] = []): string {
  if (colors.length === 0) return ''
  const images: string[] = []
  const sizes: string[] = []
  const positions: string[] = []
  // The innermost box is drawn last, on top: CSS draws the first layer on top.
  for (let index = colors.length - 1; index >= 0; index--) {
    const color = cssColor(colors[index])
    const left = `calc(16px + ${index} * ${NEST_STEP})`
    const right = `calc(${index + 1} * ${NEST_RIGHT})`
    const top = opens[index] ? '3px' : '0px'
    const height = `calc(100% - ${top} - ${closes[index] ? '3px' : '0px'})`
    // The bar at the left of the box, then the box.
    images.push(`linear-gradient(${color}, ${color})`)
    sizes.push(`3px ${height}`)
    positions.push(`${left} ${top}`)
    const fill = `color-mix(in srgb, ${color} 9%, transparent)`
    images.push(`linear-gradient(${fill}, ${fill})`)
    sizes.push(`calc(100% - ${left} - ${right}) ${height}`)
    positions.push(`${left} ${top}`)
  }
  return [
    `background-image: ${images.join(', ')}`,
    `background-size: ${sizes.join(', ')}`,
    `background-position: ${positions.join(', ')}`,
    'background-repeat: no-repeat',
    `padding-left: calc(24px + ${colors.length} * ${NEST_STEP})`,
    `padding-right: calc(24px + ${colors.length} * ${NEST_RIGHT})`
  ].join('; ')
}

/** A callout as it is drawn: where it is and how it ends. */
interface Box {
  from: number
  callout: Callout
  kind: Kind
  /** How many callouts it sits in. */
  depth: number
  /** Its first and last line, and the last line still shown. */
  start: number
  end: number
  lastShown: number
  /** True if what closes the box is drawn below its last line. */
  openEnd: boolean
}

/**
 * The block formula that ends the quote `node`, if it is closed. It may sit
 * in a quote or a callout inside this one.
 */
function closingFormula(state: EditorState, node: SyntaxNode): SyntaxNode | null {
  const end = state.doc.lineAt(node.to).number
  for (let at: SyntaxNode | null = syntaxTree(state).resolveInner(node.to, -1); at; at = at.parent) {
    if (at.from < node.from || at.name === 'Blockquote') break
    if (at.name === 'BlockMath') {
      const closed = at.getChildren('MathMark').length === 2
      return closed && state.doc.lineAt(at.to).number === end ? at : null
    }
  }
  // Not in the quote itself: look inside the quotes it holds.
  const last = node.lastChild
  return last?.name === 'Blockquote' ? closingFormula(state, last) : null
}

/**
 * True if the formula is being edited and its rendering is drawn below its
 * source (see `mathPreview`): it then closes the box instead of the source's
 * last line.
 */
function previewedBelow(state: EditorState, math: SyntaxNode): boolean {
  const edited = state.selection.ranges.some((range) => range.from <= math.to && range.to >= math.from)
  if (!edited || state.doc.lineAt(math.to).to !== math.to) return false
  const marks = math.getChildren('MathMark')
  return /[^\s>]/.test(state.doc.sliceString(marks[0].to, marks[1].from))
}

/**
 * The title line of a folded callout inside `node` that hides its last
 * line, `end`, or null if there is none.
 */
function foldedTail(state: EditorState, node: SyntaxNode, end: number): number | null {
  const { doc } = state
  for (let last = node.lastChild; last?.name === 'Blockquote'; last = last.lastChild) {
    if (doc.lineAt(last.to).number !== end) return null
    const first = doc.lineAt(last.from)
    const callout = parseCallout(first.text.slice(last.from - first.from))
    if (callout?.fold && isFolded(state, last.from)) return first.number
  }
  return null
}

function boxOf(state: EditorState, node: SyntaxNode, depth: number): Box | null {
  const { doc } = state
  const first = doc.lineAt(node.from)
  const callout = parseCallout(first.text.slice(node.from - first.from))
  if (!callout) return null
  const start = first.number
  const end = doc.lineAt(node.to).number
  const folded = callout.fold !== null && isFolded(state, node.from)
  // A block formula is shown as a single line while the cursor is
  // elsewhere. If the callout ends with one, that line is its last.
  const math = folded ? null : closingFormula(state, node)
  let lastShown = end
  let openEnd = false
  const foldedEnd = folded ? null : foldedTail(state, node, end)
  if (folded) lastShown = start
  else if (foldedEnd !== null) lastShown = foldedEnd
  else if (math && previewedBelow(state, math)) openEnd = true
  else if (math) lastShown = doc.lineAt(math.from).number
  return { from: node.from, callout, kind: kindOf(callout.kind), depth, start, end, lastShown, openEnd }
}

/** The callouts that hold `pos`, outermost first. */
function boxesAt(state: EditorState, pos: number): Box[] {
  const chain: SyntaxNode[] = []
  for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (node.name === 'Blockquote') chain.unshift(node)
  }
  const boxes: Box[] = []
  for (const node of chain) {
    const box = boxOf(state, node, boxes.length)
    if (box) boxes.push(box)
  }
  return boxes
}

/**
 * How a block drawn among the lines at `pos`, such as the rendering of a
 * formula being edited, joins the quotes and callouts around it: a class
 * and a style for its frame, or null outside of any quote. `last` says that
 * the block ends the outermost callout.
 */
export function frameAt(
  state: EditorState,
  pos: number
): { className: string; style: string } | null {
  const boxes = boxesAt(state, pos)
  if (boxes.length === 0) {
    for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
      if (node.name === 'Blockquote') return { className: 'cm-quote-frame', style: '' }
    }
    return null
  }
  const [outer, ...inner] = boxes
  const line = state.doc.lineAt(pos).number
  const classes = ['cm-callout-frame', `cm-callout-${outer.kind.color}`]
  if (line === outer.end) classes.push('cm-callout-last')
  return {
    className: classes.join(' '),
    style: nestedStyle(
      inner.map((box) => box.kind.color),
      [],
      inner.map((box) => line === box.end)
    )
  }
}

function build(view: EditorView, hideMarks: boolean): DecorationSet {
  const { state } = view
  const { doc } = state
  const decorations: Range<Decoration>[] = []

  // The callouts on screen, each once: one that reaches across two visible
  // ranges is met in both.
  const boxes = new Map<number, Box>()
  for (const visible of view.visibleRanges) {
    let depth = 0
    const opened: boolean[] = []
    syntaxTree(state).iterate({
      from: visible.from,
      to: visible.to,
      enter(node) {
        if (node.name !== 'Blockquote') return
        const box = boxes.get(node.from) ?? boxOf(state, node.node, depth)
        opened.push(box !== null)
        if (!box) return
        boxes.set(box.from, box)
        depth++
      },
      leave(node) {
        if (node.name === 'Blockquote' && opened.pop()) depth--
      }
    })
  }
  const all = [...boxes.values()].sort((a, b) => a.depth - b.depth || a.from - b.from)
  const visibleLine = (number: number): boolean => {
    const { from } = doc.line(number)
    return view.visibleRanges.some((range) => range.from <= from && from <= range.to)
  }

  // Each visible line inside callouts: the outermost one's box, with the
  // boxes of those inside it drawn over it.
  const lines = new Set<number>()
  for (const visible of view.visibleRanges) {
    const last = doc.lineAt(visible.to).number
    for (let number = doc.lineAt(visible.from).number; number <= last; number++) lines.add(number)
  }
  for (const number of [...lines].sort((a, b) => a - b)) {
    const holding = all.filter((box) => box.start <= number && number <= box.end)
    if (holding.length === 0) continue
    // Only callouts inside the outermost: a callout whose own quote sits in
    // a plain quote is drawn as if the quote were not there.
    const [outer, ...inner] = holding
    const ends = (box: Box): boolean => !box.openEnd && (number === box.end || number === box.lastShown)
    const classes = ['cm-callout', `cm-callout-${outer.kind.color}`]
    if (number === outer.start) classes.push('cm-callout-title')
    if (ends(outer)) classes.push('cm-callout-last')
    const attributes: Record<string, string> = {}
    if (inner.length > 0) {
      classes.push('cm-callout-nested')
      const innermost = inner[inner.length - 1]
      let style = nestedStyle(
        inner.map((box) => box.kind.color),
        inner.map((box) => number === box.start),
        inner.map(ends)
      )
      if (number === innermost.start) {
        classes.push('cm-callout-inner-title')
        style += `; --callout-title-color: ${cssColor(innermost.kind.color)}`
      }
      if (inner.some((box) => number === box.start)) classes.push('cm-callout-inner-open')
      if (inner.some(ends)) classes.push('cm-callout-inner-close')
      attributes.style = style
    }
    decorations.push(
      Decoration.line({ class: classes.join(' '), attributes }).range(doc.line(number).from)
    )
  }

  for (const box of all) {
    if (!visibleLine(box.start)) continue
    const first = doc.line(box.start)
    const { callout } = box
    if (callout.fold) {
      decorations.push(
        Decoration.widget({
          widget: new FoldWidget(box.from, isFolded(state, box.from)),
          side: 1
        }).range(first.to)
      )
    }
    // With the cursor elsewhere, the icon stands in for "[!kind]".
    const touched = state.selection.ranges.some(
      (range) => range.from <= first.to && range.to >= first.from
    )
    if (hideMarks && !touched) {
      const title = callout.title === '' ? defaultTitle(callout.kind) : ''
      decorations.push(
        Decoration.replace({ widget: new TitleWidget(box.kind.icon, callout.kind, title) }).range(
          box.from + callout.markFrom,
          box.from + callout.titleFrom
        )
      )
    }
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
  ...Object.fromEntries(
    (['teal', 'green', 'orange', 'red', 'purple', 'gray'] as const).map((color) => [
      `.cm-line.cm-callout-${color}, .cm-callout-frame.cm-callout-${color}`,
      { '--callout-color': cssColor(color) }
    ])
  ),
  '.cm-line.cm-callout-title': {
    '--quote-color': 'var(--callout-color)',
    color: 'var(--callout-color)',
    fontWeight: '600',
    paddingTop: '4px',
    borderRadius: '6px 6px 0 0'
  },
  '.cm-line.cm-callout-last': { paddingBottom: '4px', borderRadius: '0 0 6px 6px' },
  '.cm-line.cm-callout-title.cm-callout-last': { borderRadius: '6px' },
  // A callout inside another: its title and the room above and below its box.
  '.cm-line.cm-callout-inner-title': {
    '--quote-color': 'var(--callout-title-color)',
    color: 'var(--callout-title-color)',
    fontWeight: '600'
  },
  '.cm-line.cm-callout-inner-open': { paddingTop: '6px' },
  '.cm-line.cm-callout-inner-close': { paddingBottom: '6px' },
  // A block among the lines of a callout, such as the rendering of a
  // formula being edited, continues the box.
  '.cm-callout-frame': {
    '--callout-color': 'var(--icon-blue)',
    display: 'flow-root',
    position: 'relative',
    padding: '0 24px',
    backgroundColor: 'color-mix(in srgb, var(--callout-color) 9%, transparent)'
  },
  '.cm-callout-frame::before': {
    content: '""',
    position: 'absolute',
    left: '0',
    top: '-1px',
    bottom: '-1px',
    width: '3px',
    backgroundColor: 'var(--callout-color)'
  },
  '.cm-callout-frame.cm-callout-last': { paddingBottom: '4px', borderRadius: '0 0 6px 6px' },
  '.cm-callout-frame.cm-callout-last::before': { bottom: '0', borderBottomLeftRadius: '6px' },
  '.cm-quote-frame': { display: 'flow-root', padding: '0 24px', boxShadow: 'inset 3px 0 0 var(--border-strong)' },
  '.cm-callout-mark': { color: 'var(--callout-title-color, var(--callout-color))' },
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
    color: 'var(--callout-title-color, var(--callout-color))',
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
