import { syntaxTree } from '@codemirror/language'
import type { Range } from '@codemirror/state'
import { Decoration, ViewPlugin } from '@codemirror/view'
import type { DecorationSet, EditorView, ViewUpdate } from '@codemirror/view'
import { IterMode, type SyntaxNode } from '@lezer/common'
import { cellStyle } from './modes'
import { selectionTouches } from './reading'

/**
 * Hides Markdown markers such as `**`, `#` and the address of a link while
 * the cursor is somewhere else, so that a note reads like the finished text.
 * Moving the cursor into the formatted text, or right next to it, shows the
 * markers again so that they can be edited.
 */

const hide = Decoration.replace({})
const quoteLine = Decoration.line({ class: 'cm-quote-line' })

/** Formatted spans and the marker nodes inside them that are hidden. */
const INLINE_MARKS: Record<string, string> = {
  Emphasis: 'EmphasisMark',
  StrongEmphasis: 'EmphasisMark',
  Strikethrough: 'StrikethroughMark',
  InlineCode: 'CodeMark'
}

function children(node: SyntaxNode): SyntaxNode[] {
  const result: SyntaxNode[] = []
  for (let child = node.firstChild; child; child = child.nextSibling) result.push(child)
  return result
}

function build(view: EditorView): DecorationSet {
  const { state } = view
  const decorations: Range<Decoration>[] = []
  // True if a cursor or selection is inside the range or touches either end.
  const touched = (from: number, to: number): boolean =>
    selectionTouches(state, from, to)
  const hideRange = (from: number, to: number): void => {
    // A view plugin may not replace line breaks, so what spans several lines,
    // such as a link address written on a line of its own, is hidden line by
    // line and the line breaks stay.
    let start = from
    while (start < to) {
      const line = state.doc.lineAt(start)
      const end = Math.min(to, line.to)
      if (end > start) decorations.push(hide.range(start, end))
      start = line.to + 1
    }
  }
  /** Extends a marker over the spaces after it, as in "# Title". */
  const withSpaceAfter = (to: number, limit: number): number => {
    let end = to
    while (end < limit && state.doc.sliceString(end, end + 1) === ' ') end++
    return end
  }

  for (const visible of view.visibleRanges) {
    let tableEnd = 0
    syntaxTree(state).iterate({
      from: visible.from,
      to: visible.to,
      // Embedded languages such as JavaScript have their own Escape nodes.
      mode: IterMode.IgnoreMounts,
      enter(ref) {
        const { name, from, to } = ref
        if (name === 'Table') {
          // In raw table rows, keep escapes visible to distinguish \| from
          // a cell divider. Rendered cells have their own preview.
          tableEnd = to
        } else if (name === 'Escape') {
          // The node covers both the backslash and the literal punctuation.
          if (from >= tableEnd && !touched(from, to)) hideRange(from, from + 1)
        } else if (Object.hasOwn(INLINE_MARKS, name)) {
          if (touched(from, to)) return
          for (const child of children(ref.node)) {
            if (child.name === INLINE_MARKS[name]) hideRange(child.from, child.to)
          }
        } else if (name === 'Link') {
          if (touched(from, to)) return
          // [text](address): keep only the text. Other kinds of link, such
          // as [text][reference], are left as written.
          const marks = children(ref.node).filter((child) => child.name === 'LinkMark')
          const hasAddress = marks.length >= 3 && state.doc.sliceString(marks[2].from, marks[2].to) === '('
          if (hasAddress) {
            hideRange(marks[0].from, marks[0].to)
            hideRange(marks[1].from, to)
          }
        } else if (name === 'Autolink') {
          // <https://…>: keep only the address.
          if (touched(from, to)) return
          for (const child of children(ref.node)) {
            if (child.name === 'LinkMark') hideRange(child.from, child.to)
          }
        } else if (/^ATXHeading[1-6]$/.test(name)) {
          const line = state.doc.lineAt(from)
          if (touched(line.from, line.to)) return
          // Keep the notebook's heading ornament in place until the marks themselves are visible.
          if (from === line.from && state.facet(cellStyle).length && /^ATXHeading[1-3]$/.test(name)) {
            decorations.push(Decoration.line({ attributes: { 'data-hidden-heading': name.slice(-1) } }).range(from))
          }
          const marks = children(ref.node).filter((child) => child.name === 'HeaderMark')
          if (marks.length > 0) hideRange(marks[0].from, withSpaceAfter(marks[0].to, to))
          // Closing marks, as in "# Title #".
          if (marks.length > 1) {
            const closing = marks[marks.length - 1]
            let start = closing.from
            while (start > from && state.doc.sliceString(start - 1, start) === ' ') start--
            hideRange(start, closing.to)
          }
        } else if (name === 'QuoteMark') {
          const line = state.doc.lineAt(from)
          decorations.push(quoteLine.range(line.from))
          // Only the one space that belongs to the mark: more is the text's
          // own indentation, as in the code of a block inside a quote.
          const end = state.doc.sliceString(to, to + 1) === ' ' ? to + 1 : to
          if (!touched(line.from, line.to)) hideRange(from, Math.min(end, line.to))
        }
      }
    })
  }
  return Decoration.set(decorations, true)
}

export const hideMarkers = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet

    constructor(view: EditorView) {
      this.decorations = build(view)
    }

    update(update: ViewUpdate): void {
      if (
        update.docChanged ||
        update.viewportChanged ||
        update.selectionSet ||
        syntaxTree(update.startState) !== syntaxTree(update.state)
      ) {
        this.decorations = build(update.view)
      }
    }
  },
  { decorations: (plugin) => plugin.decorations }
)
