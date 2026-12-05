import { syntaxTree } from '@codemirror/language'
import { StateField } from '@codemirror/state'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import katex from 'katex'
import 'katex/dist/katex.min.css'

/**
 * Shows the math in a note typeset, in place. A formula is replaced by its
 * rendering while the cursor is elsewhere. With the cursor in it, the source
 * shows for editing, and a block formula also shows its rendering below, so
 * that the result is visible while typing.
 *
 * This is a state field and not a view plugin because a formula can span
 * several lines, and only a state field may replace line breaks.
 */

/** Rendered formulas by source, so that moving the cursor does not typeset again. */
const rendered = new Map<string, string>()
const CACHE_LIMIT = 500

function render(tex: string, display: boolean): string {
  const key = (display ? 'D' : 'I') + tex
  let html = rendered.get(key)
  if (html === undefined) {
    html = katex.renderToString(tex, {
      displayMode: display,
      // A formula with a mistake shows the mistake instead of failing.
      throwOnError: false,
      // The app's own color for errors, which also suits the dark look.
      errorColor: 'var(--danger)',
      strict: 'ignore',
      // Commands that load things from outside, such as \href, stay off.
      trust: false
    })
    if (rendered.size >= CACHE_LIMIT) rendered.delete(rendered.keys().next().value as string)
    rendered.set(key, html)
  }
  return html
}

class MathWidget extends WidgetType {
  constructor(
    private readonly tex: string,
    /** Typeset large and centered, as for `$$ ... $$`. */
    private readonly display: boolean,
    /** A block of its own, as opposed to part of a line. */
    private readonly block: boolean,
    /** A preview below the source that is being edited. */
    private readonly preview: boolean
  ) {
    super()
  }

  eq(other: MathWidget): boolean {
    return (
      other.tex === this.tex &&
      other.display === this.display &&
      other.block === this.block &&
      other.preview === this.preview
    )
  }

  toDOM(view: EditorView): HTMLElement {
    const node: HTMLElement = document.createElement(this.block ? 'div' : 'span')
    node.className = [
      'cm-math',
      this.display ? 'cm-math-display' : 'cm-math-inline',
      this.preview ? 'cm-math-preview' : ''
    ].join(' ')
    node.innerHTML = render(this.tex, this.display)
    if (!this.preview) {
      // A press on a formula puts the cursor into its source.
      node.addEventListener('mousedown', (event) => {
        if (event.button !== 0) return
        event.preventDefault()
        const position = view.posAtDOM(node)
        view.dispatch({ selection: { anchor: position + (this.display ? 2 : 1) } })
        view.focus()
      })
    }
    return node
  }

  ignoreEvent(): boolean {
    return !this.preview
  }
}

function build(state: EditorState): DecorationSet {
  const { doc, selection } = state
  const decorations: Range<Decoration>[] = []
  // True if a cursor or selection is inside the range or touches either end.
  const touched = (from: number, to: number): boolean =>
    selection.ranges.some((range) => range.from <= to && range.to >= from)

  syntaxTree(state).iterate({
    enter(ref) {
      if (ref.name !== 'InlineMath' && ref.name !== 'BlockMath') return
      const marks = ref.node.getChildren('MathMark')
      if (marks.length !== 2) return // not closed yet
      const { from, to } = ref
      // Inside a quote, the lines of a block start with the quote's own
      // marks, which the parser points out. A line of the formula itself
      // may also start with ">", and that one is math.
      let tex = ''
      let at = marks[0].to
      for (const quote of ref.node.getChildren('QuoteMark')) {
        if (quote.from < at || quote.to > marks[1].from) continue
        tex += doc.sliceString(at, quote.from)
        at = /[ \t]/.test(doc.sliceString(quote.to, quote.to + 1)) ? quote.to + 1 : quote.to
      }
      tex += doc.sliceString(at, marks[1].from)
      if (tex.trim() === '') return
      const display = marks[0].to - marks[0].from === 2

      // A block can be replaced as a block only if it has its lines to itself.
      const ownLines =
        ref.name === 'BlockMath' && doc.lineAt(from).from === from && doc.lineAt(to).to === to

      if (touched(from, to)) {
        decorations.push(Decoration.mark({ class: 'cm-math-source' }).range(from, to))
        if (ownLines) {
          decorations.push(
            Decoration.widget({
              widget: new MathWidget(tex, true, true, true),
              block: true,
              side: 1
            }).range(to)
          )
        }
      } else {
        decorations.push(
          Decoration.replace({
            widget: new MathWidget(tex, display, ownLines, false),
            block: ownLines
          }).range(from, to)
        )
      }
      return false
    }
  })
  return Decoration.set(decorations, true)
}

const mathField = StateField.define<DecorationSet>({
  create: build,
  update(value, transaction) {
    return transaction.docChanged ||
      transaction.selection ||
      syntaxTree(transaction.startState) !== syntaxTree(transaction.state)
      ? build(transaction.state)
      : value
  },
  provide: (field) => EditorView.decorations.from(field)
})

export const mathPreview: Extension = [
  mathField,
  EditorView.baseTheme({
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
    // Line spacing meant for prose pulls a formula's rows apart.
    '.cm-math .katex-display': { margin: '0' },
    '.cm-math-preview': {
      margin: '2px 0 6px',
      borderRadius: '6px',
      backgroundColor: 'var(--hover)',
      cursor: 'default'
    },
    '.cm-math .katex-error': { color: 'var(--danger)', fontFamily: 'var(--font-mono)', fontSize: '0.85em' },
    '.cm-math-source, .cm-math-source span': {
      fontFamily: 'var(--font-mono)',
      fontSize: '0.92em',
      color: 'var(--syntax-type)'
    }
  })
]
