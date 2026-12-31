import { syntaxTree } from '@codemirror/language'
import { forceLinting, forEachDiagnostic, setDiagnosticsEffect } from '@codemirror/lint'
import { StateField } from '@codemirror/state'
import type { EditorState, Extension, Range, Text } from '@codemirror/state'
import { Decoration, EditorView, hoverTooltip, showTooltip, ViewPlugin, WidgetType } from '@codemirror/view'
import type { Tooltip } from '@codemirror/view'
import { macrosVersion } from '../../../shared/mathMacros'
import 'katex/dist/katex.min.css'
import { t, translate } from '../i18n'
import type { CardDiagnostic } from './diagnosticCards'
import { formulaCards, sameMarks } from './diagnosticTooltips'
import { preferAbove } from './hoverLayout'
import { frameAt } from './callouts'
import { equationField, equationReferences, formulaSource, numberedTex } from './equationNumbers'
import { formulaHtml as render } from './formulaHtml'
import { BRANCH_MARK, ignoreRange, macrosChanged, STEP_MARK } from './noteMath'
import { isReading, previewSelectionChanged, selectionTouches } from './reading'

type Frame = NonNullable<ReturnType<typeof frameAt>>

/**
 * Shows the math in a note typeset, in place. A formula is replaced by its
 * rendering while the cursor is elsewhere. With the cursor in it, the source
 * shows for editing, and the rendering shows too, so that the result is
 * visible while typing: below a block formula, and above a formula inside
 * a line.
 *
 * This is a state field and not a view plugin because a formula can span
 * several lines, and only a state field may replace line breaks.
 */

class MathWidget extends WidgetType {
  constructor(
    private readonly tex: string,
    /** Typeset large and centered, as for `$$ ... $$`. */
    private readonly display: boolean,
    /** A block of its own, as opposed to part of a line. */
    private readonly block: boolean,
    /** A preview below the source that is being edited. */
    private readonly preview: boolean,
    /** For a preview in a quote or a callout, how it joins the box around it. */
    private readonly frame: Frame | null = null,
    /** What is wrong with the working in it, if a step check marked it. */
    readonly flag: Flag | null = null,
    /**
     * For a block indented into a list item, its indentation: the formula
     * is shown that far in, as part of the item.
     */
    private readonly indent = '',
    private readonly ignored = false,
    /** The version of the user's commands it was typeset with. */
    private readonly macros = macrosVersion()
  ) {
    super()
  }

  eq(other: MathWidget): boolean {
    return (
      other.tex === this.tex &&
      other.macros === this.macros &&
      other.display === this.display &&
      other.block === this.block &&
      other.preview === this.preview &&
      other.frame?.className === this.frame?.className &&
      other.frame?.style === this.frame?.style &&
      other.flag?.message === this.flag?.message &&
      other.flag?.level === this.flag?.level &&
      other.ignored === this.ignored &&
      other.indent === this.indent
    )
  }

  toDOM(view: EditorView): HTMLElement {
    const node = this.indented(this.formula(view))
    if (!this.frame) return node
    const frame = document.createElement('div')
    frame.className = this.frame.className
    frame.setAttribute('style', this.frame.style)
    frame.append(node)
    return frame
  }

  /**
   * The formula behind its indentation, written out as the same spaces as
   * in the note so that it lines up with the item's text and its source.
   */
  private indented(formula: HTMLElement): HTMLElement {
    if (!this.indent) return formula
    const row = document.createElement('div')
    row.className = 'cm-math-indented'
    const space = document.createElement('span')
    space.className = 'cm-math-indent'
    space.textContent = this.indent
    row.append(space, formula)
    return row
  }

  private formula(view: EditorView): HTMLElement {
    const node: HTMLElement = document.createElement(this.block ? 'div' : 'span')
    node.className = [
      'cm-math',
      this.display ? 'cm-math-display' : 'cm-math-inline',
      this.preview ? 'cm-math-preview' : '',
      this.flag ? 'cm-math-flagged' : '',
      this.flag && this.flag.level !== 'error' ? `cm-math-flagged-${this.flag.level}` : ''
    ].join(' ')
    node.innerHTML = render(this.tex, this.display)
    if (this.flag) node.setAttribute('aria-description', this.flag.message)
    if (this.ignored) {
      node.classList.add('cm-math-ignored')
      node.append(ignoredButton(view, node, this.display, this.indent.length))
    }
    if (!this.preview) {
      // A press on a formula puts the cursor into its source.
      // A right-click too, so that the menu that follows offers what fits math.
      node.addEventListener('mousedown', (event) => {
        if (event.button !== 0 && event.button !== 2) return
        event.preventDefault()
        const position = view.posAtDOM(node)
        view.dispatch({ selection: { anchor: position + this.indent.length + (this.display ? 2 : 1) } })
        view.focus()
      })
    }
    return node
  }

  ignoreEvent(): boolean {
    return !this.preview
  }
}

/** Clicking the status opens a menu. Clicking the formula still edits its source. */
function ignoredButton(view: EditorView, node: HTMLElement, display: boolean, indent: number): HTMLButtonElement {
  const button = translate(document.createElement('button'), {
    title: 'steps.ignoredTitle',
    'aria-label': 'steps.ignored',
    ...(display ? { text: 'steps.ignored' as const } : {})
  })
  button.type = 'button'
  button.className = 'cm-math-ignore-button'
  button.setAttribute('aria-haspopup', 'menu')
  button.addEventListener('mousedown', (event) => {
    event.preventDefault()
    event.stopPropagation()
  })
  button.addEventListener('click', async (event) => {
    event.stopPropagation()
    const { state } = view
    if (state.readOnly || isReading(state)) return
    // Widgets can move after edits above them. Find the current opening dollar at click time.
    const pos = view.posAtDOM(node) + indent
    const math = syntaxTree(state).resolveInner(pos, 1).parent
    if (!math || (math.name !== 'InlineMath' && math.name !== 'BlockMath')) return
    const range = ignoreRange(state, math)
    if (!range) return
    const choice = await window.stemma.showContextMenu([{ id: 'resume', label: t('steps.resume') }])
    if (choice !== 'resume' || !node.isConnected || view.state.doc !== state.doc) return
    if (view.state.readOnly || isReading(view.state)) return
    view.dispatch({ changes: range, userEvent: 'delete' })
    view.focus()
  })
  return button
}

/** What a step check found in a formula: its messages, and whether they are only warnings. */
interface Flag {
  message: string
  level: Level
}

/** The steps marked wrong, as holding only for positive values, or as differing by a branch, as ranges with their messages. */
function flaggedSteps(state: EditorState): { from: number; to: number; message: string; level: Level }[] {
  const flagged: { from: number; to: number; message: string; level: Level }[] = []
  forEachDiagnostic(state, (diagnostic, from, to) => {
    if (diagnostic.markClass === BRANCH_MARK) flagged.push({ from, to, message: diagnostic.message, level: 'hint' })
    if (diagnostic.markClass !== STEP_MARK || (diagnostic.severity !== 'error' && diagnostic.severity !== 'warning')) return
    flagged.push({ from, to, message: diagnostic.message, level: diagnostic.severity })
  })
  return flagged
}

/** How bad what is flagged is: the worst of the steps in a formula. */
type Level = 'error' | 'warning' | 'hint'
const LEVELS: readonly Level[] = ['hint', 'warning', 'error']

function build(state: EditorState) {
  const { doc } = state
  const decorations: Range<Decoration>[] = []
  const flagged = flaggedSteps(state)
  let lastHiddenLine = -1
  const flagOf = (from: number, to: number): Flag | null => {
    const inside = flagged.filter((step) => step.from >= from && step.to <= to)
    if (inside.length === 0) return null
    return {
      message: [...new Set(inside.map((step) => step.message))].join('\n'),
      level: inside.map((step) => step.level).reduce((worst, level) => (LEVELS.indexOf(level) > LEVELS.indexOf(worst) ? level : worst))
    }
  }
  // Include indentation and any ignore markers consulted below. A marker
  // on the previous line can precede the formula that uses it.
  const spans: { from: number; to: number }[] = []
  const touched = (from: number, to: number): boolean => {
    spans.push({ from, to })
    return selectionTouches(state, from, to)
  }

  syntaxTree(state).iterate({
    enter(ref) {
      if (ref.name !== 'InlineMath' && ref.name !== 'BlockMath') return
      const marks = ref.node.getChildren('MathMark')
      if (marks.length !== 2) return // not closed yet
      const { from, to } = ref
      // Inside a quote, the lines of a block start with the quote's own
      // marks, which the parser points out. A line of the formula itself
      // may also start with ">", and that one is math.
      // The source is shown in pieces between the quote marks, which are
      // not part of it.
      const source = formulaSource(state, ref.node)
      if (!source) return
      // Typeset with its number, and its references written out.
      const tex = numberedTex(state, from, source.tex, source.display)
      const pieces: [number, number][] = []
      let at = marks[0].to
      for (const quote of ref.node.getChildren('QuoteMark')) {
        if (quote.from < at || quote.to > marks[1].from) continue
        pieces.push([at, quote.from])
        at = /[ \t]/.test(doc.sliceString(quote.to, quote.to + 1)) ? quote.to + 1 : quote.to
      }
      pieces.push([at, marks[1].from])
      const { display } = source

      // A block can be replaced as a block only if it has its lines to
      // itself. One indented into a list item has them too, after its
      // indentation, and is shown as far in.
      const start = doc.lineAt(from)
      const lead = doc.sliceString(start.from, from)
      const ownLines = ref.name === 'BlockMath' && /^[ \t]*$/.test(lead) && doc.lineAt(to).to === to
      const indent = ownLines ? lead : ''
      const blockFrom = from - indent.length
      // In a quote or a callout, a block starts after the quote marks but
      // still ends its last line, so its preview can go below it.
      const endsLine = ref.name === 'BlockMath' && doc.lineAt(to).to === to

      if (touched(blockFrom, to)) {
        const source = Decoration.mark({ class: 'cm-math-source' })
        pieces[0][0] = from
        pieces[pieces.length - 1][1] = to
        for (const [start, end] of indent ? withoutIndent(doc, pieces, indent.length) : pieces) {
          if (end > start) decorations.push(source.range(start, end))
        }
        if (endsLine) {
          const frame = ownLines ? null : frameAt(state, to)
          decorations.push(
            Decoration.widget({
              widget: new MathWidget(tex, true, true, true, frame, null, indent),
              block: true,
              side: 1
            }).range(to)
          )
        }
      } else {
        const mark = ignoreRange(state, ref.node)
        const ignored = mark && !touched(mark.from, mark.to)
        if (ignored) {
          if (mark.from >= to) {
            decorations.push(Decoration.replace({}).range(mark.from, mark.to))
          } else if (mark.from !== lastHiddenLine) {
            // One standalone marker can apply to several formulas on the next line.
            lastHiddenLine = mark.from
            decorations.push(Decoration.replace({ block: true }).range(mark.from, mark.to - 1))
          }
        }
        decorations.push(
          Decoration.replace({
            widget: new MathWidget(tex, display, ownLines, false, null, mark ? null : flagOf(from, to), indent, !!ignored),
            block: ownLines
          }).range(blockFrom, to)
        )
      }
      return false
    }
  })
  spans.sort((a, b) => a.from - b.from)
  return { spans, decorations: Decoration.set(decorations, true) }
}

/**
 * Ranges of a block's source without the indentation that puts its lines
 * into a list item, so that the lines stay as far in as the item's text and
 * only the formula's own indentation takes the width of code.
 */
function withoutIndent(doc: Text, pieces: [number, number][], indent: number): [number, number][] {
  const ranges: [number, number][] = []
  for (const [from, to] of pieces) {
    let at = from
    while (at < to) {
      const line = doc.lineAt(at)
      let start = at
      if (start === line.from) {
        const spaces = /^[ \t]*/.exec(line.text)?.[0].length ?? 0
        start += Math.min(spaces, indent)
      }
      const end = Math.min(line.to, to)
      if (end > start) ranges.push([start, end])
      at = line.to + 1
    }
  }
  return ranges
}

/** The source of the formula inside a line that holds the cursor, and where it starts. */
interface InlineEdit {
  tex: string
  display: boolean
  from: number
}

function inlineEditAt(state: EditorState): InlineEdit | null {
  const { main } = state.selection
  if (state.selection.ranges.length !== 1 || isReading(state)) return null
  let node = syntaxTree(state).resolveInner(main.head, -1)
  for (let at: typeof node | null = node; at; at = at.parent) {
    if (at.name === 'InlineMath') {
      node = at
      break
    }
    if (at.name === 'BlockMath' || at.parent === null) return null
  }
  if (node.name !== 'InlineMath' || main.from < node.from || main.to > node.to) return null
  const marks = node.getChildren('MathMark')
  if (marks.length !== 2) return null
  const written = state.doc.sliceString(marks[0].to, marks[1].from)
  if (written.trim() === '') return null
  const display = marks[0].to - marks[0].from === 2
  return { tex: numberedTex(state, node.from, written, display), display, from: node.from }
}

class InlinePreview {
  constructor(
    readonly edit: InlineEdit,
    readonly tooltip: Tooltip
  ) {}
}

function inlinePreview(state: EditorState, previous: InlinePreview | null): InlinePreview | null {
  const edit = inlineEditAt(state)
  if (!edit) return null
  if (
    previous &&
    previous.edit.tex === edit.tex &&
    previous.edit.display === edit.display &&
    previous.edit.from === edit.from
  ) {
    return previous
  }
  return new InlinePreview(edit, {
    pos: edit.from,
    above: true,
    arrow: false,
    create: () => {
      const dom = document.createElement('div')
      dom.className = 'cm-math cm-math-tooltip'
      dom.innerHTML = render(edit.tex, edit.display)
      return { dom }
    }
  })
}

/** The rendering of the formula being typed inside a line, shown above it. */
const inlinePreviewField = StateField.define<InlinePreview | null>({
  create: (state) => inlinePreview(state, null),
  update(value, transaction) {
    return transaction.docChanged ||
      transaction.selection ||
      transaction.effects.some((effect) => effect.is(macrosChanged)) ||
      syntaxTree(transaction.startState) !== syntaxTree(transaction.state)
      ? inlinePreview(transaction.state, value)
      : value
  },
  provide: (field) => showTooltip.from(field, (value) => value?.tooltip ?? null)
})

const mathField = StateField.define<ReturnType<typeof build>>({
  create: build,
  update(value, transaction) {
    const { startState, state } = transaction
    return transaction.docChanged || transaction.reconfigured ||
      syntaxTree(startState) !== syntaxTree(state) ||
      startState.field(equationField) !== state.field(equationField) ||
      transaction.effects.some((effect) => effect.is(setDiagnosticsEffect) || effect.is(macrosChanged)) ||
      previewSelectionChanged(startState, state, value.spans)
      ? build(state)
      : value
  },
  provide: (field) => EditorView.decorations.from(field, (value) => value.decorations)
})

// Over a replacement widget CodeMirror reports its start, not the source
// range underneath. Show every flagged step in that formula, in order.
const formulaHover = hoverTooltip((view, pos) => {
  let end = pos
  view.state.field(mathField).decorations.between(pos, pos, (from, to, deco) => {
    if (from === pos && deco.spec.widget instanceof MathWidget && deco.spec.widget.flag) end = to
  })
  if (end === pos) return null
  const marks: CardDiagnostic[] = []
  forEachDiagnostic(view.state, (mark, from, to) => {
    if (from >= pos && to <= end && (mark.markClass === STEP_MARK || mark.markClass === BRANCH_MARK)) marks.push(mark)
  })
  if (!marks.length) return null
  // A display formula takes up the whole line. Place the card over
  // the formula itself, close enough to reach its buttons.
  const formula = view.contentDOM.querySelector('.cm-math-flagged:hover')
  // Give an expandable mass table the roomier side from the start.
  const above = !formula || !marks.some((mark) => mark.reaction) || preferAbove(view, formula.getBoundingClientRect())
  return {
    pos, end, above,
    create: () => ({
      dom: formulaCards(view, pos, marks),
      getCoords: formula ? () => {
        const rect = formula.getBoundingClientRect()
        const left = rect.left + Math.max(0, rect.width / 2 - 120)
        return { left, right: left, top: rect.top, bottom: rect.bottom }
      } : undefined
    })
  }
}, {
  hideOnChange: true,
  hideOn: (tr, tip) => tr.effects.some((effect) => effect.is(setDiagnosticsEffect)) && !sameMarks(tr, tip.pos, tip.end ?? tip.pos)
})

/** The editors that show math, for typesetting it again when the user's commands change. */
const mathViews = new Set<EditorView>()

const trackMathViews = ViewPlugin.define((view) => {
  mathViews.add(view)
  return { destroy: () => mathViews.delete(view) }
})

/** Typesets the math of every open editor again, and checks its working again. */
export function retypesetMath(): void {
  for (const view of mathViews) {
    view.dispatch({ effects: macrosChanged.of(null) })
    forceLinting(view)
  }
}

export const mathPreview: Extension = [
  // Before the formulas, which are typeset with their numbers.
  equationField,
  equationReferences,
  mathField,
  formulaHover,
  trackMathViews,
  inlinePreviewField,
  EditorView.baseTheme({
    '.cm-tooltip.cm-math-tooltip': {
      padding: '6px 10px',
      border: '1px solid var(--border)',
      borderRadius: '7px',
      backgroundColor: 'var(--surface)',
      boxShadow: 'var(--shadow)',
      color: 'var(--text)',
      fontSize: 'var(--editor-font-size, 16px)',
      maxWidth: 'min(640px, 90vw)',
      overflowX: 'auto',
      pointerEvents: 'none'
    },
    '.cm-math-tooltip .katex-display': { margin: '0' },
    '.cm-math-ignore-button': {
      border: 'none',
      padding: 0,
      background: 'none',
      color: 'var(--text-muted)',
      cursor: 'pointer'
    },
    '.cm-math-display.cm-math-ignored': {
      position: 'relative',
      boxSizing: 'border-box',
      paddingInline: '4.5em'
    },
    '.cm-math-display .cm-math-ignore-button': {
      position: 'absolute',
      left: 0,
      top: '50%',
      transform: 'translateY(-50%)',
      backgroundColor: 'var(--hover)',
      borderRadius: '5px',
      fontSize: '0.75em',
      lineHeight: '1.5',
      padding: '0 0.45em'
    },
    '.cm-math-inline .cm-math-ignore-button': {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      verticalAlign: 'middle',
      marginLeft: '0.16em',
      width: '0.85em',
      height: '0.85em',
      fontSize: 'inherit',
      border: '1.5px solid currentColor',
      borderRadius: '50%'
    },
    '.cm-math-inline .cm-math-ignore-button::before': {
      content: '""',
      width: '100%',
      height: '1.5px',
      backgroundColor: 'currentColor',
      transform: 'rotate(-45deg)'
    },
    '.cm-math .cm-math-ignore-button:hover': { color: 'var(--text)' },
    '.cm-math-inline': { cursor: 'text' },
    // A wide formula scrolls sideways. Scrolling one way makes the box clip
    // the other way too, and KaTeX draws some marks, such as the parts of a
    // fraction, a little outside the box it reports, so the box gets room
    // above and below and never scrolls up and down.
    '.cm-math-display': {
      display: 'block',
      padding: '0.5em 0',
      overflowX: 'auto',
      overflowY: 'hidden',
      cursor: 'text'
    },
    'span.cm-math-display': { display: 'inline-block', width: '100%' },
    '.cm-math-indented': { display: 'flex', alignItems: 'stretch' },
    '.cm-math-indent': { whiteSpace: 'pre', flex: 'none' },
    '.cm-math-indented > .cm-math': { flex: '1 1 auto', minWidth: '0' },
    // Line spacing meant for prose pulls a formula's rows apart.
    '.cm-math .katex-display': { margin: '0' },
    // An equation's number: KaTeX lets the numbers of align and the like
    // stick out 2px to the right, which makes the formula scroll sideways.
    '.cm-math .katex-display > .katex > .katex-html > .katex-tag': { right: '2px' },
    // Apart from the source above it by a clear border, not a margin: the editor leaves a block's margins out of
    // its heights, which put the lines below off from where it thinks they are.
    '.cm-math-preview': {
      borderTop: '2px solid transparent',
      borderBottom: '6px solid transparent',
      backgroundClip: 'padding-box',
      borderRadius: '6px / 8px 8px 12px 12px',
      backgroundColor: 'var(--hover)',
      cursor: 'default'
    },
    '.cm-math-flagged': { '--step-color': 'var(--danger)' },
    '.cm-math-flagged-warning': { '--step-color': 'var(--icon-orange)' },
    '.cm-math-flagged-hint': { '--step-color': 'var(--text-muted)' },
    '.cm-math-display.cm-math-flagged': {
      boxShadow: 'inset 3px 0 0 var(--step-color)',
      paddingLeft: '8px'
    },
    '.cm-math-display.cm-math-flagged-hint': { boxShadow: 'inset 2px 0 0 var(--step-color)' },
    // Text decoration stops at KaTeX's inline blocks. Paint each breakable
    // piece so tall fractions and wrapped lines keep their own underline.
    '.cm-math-inline.cm-math-flagged:not(.cm-math-flagged-hint) .katex-html > .katex-base': {
      backgroundColor: 'color-mix(in srgb, var(--step-color) 10%, transparent)'
    },
    '.cm-math-inline.cm-math-flagged .katex-html > .katex-base::after': {
      content: '""',
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: '-5px',
      height: '4px',
      pointerEvents: 'none',
      backgroundColor: 'var(--step-color)',
      mask: `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='8' height='4'><path d='M0 2 Q2 0 4 2 T8 2' fill='none' stroke='black' stroke-width='1.5'/></svg>") repeat-x`
    },
    '.cm-math-inline.cm-math-flagged-hint .katex-html > .katex-base::after': {
      mask: 'radial-gradient(circle, black 1px, transparent 1.1px) 0 0 / 4px 4px repeat-x'
    },
    '.cm-math .katex-error': { color: 'var(--danger)', fontFamily: 'var(--font-mono)', fontSize: '0.85em' },
    '.cm-math-source, .cm-math-source span': {
      fontFamily: 'var(--font-mono)',
      fontSize: '0.92em',
      color: 'var(--syntax-type)'
    }
  })
]
