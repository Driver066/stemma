import { syntaxTree } from '@codemirror/language'
import type { Range } from '@codemirror/state'
import { Decoration, ViewPlugin } from '@codemirror/view'
import type { DecorationSet, EditorView, ViewUpdate } from '@codemirror/view'

/**
 * Gives the lines of a note's fenced code blocks a shared look, so that a
 * block reads as one box of code. The colors inside come from the block's
 * language (see `codeLanguage`).
 */

const line = Decoration.line({ class: 'cm-code-line' })
const first = Decoration.line({ class: 'cm-code-line cm-code-line-first' })
const last = Decoration.line({ class: 'cm-code-line cm-code-line-last' })
const only = Decoration.line({ class: 'cm-code-line cm-code-line-first cm-code-line-last' })

function build(view: EditorView): DecorationSet {
  const { doc } = view.state
  const decorations: Range<Decoration>[] = []
  // The last line that has its decoration. A block that reaches across two
  // visible ranges is met twice, and its lines must be decorated once.
  let done = 0
  for (const visible of view.visibleRanges) {
    const firstVisible = doc.lineAt(visible.from).number
    const lastVisible = doc.lineAt(visible.to).number
    syntaxTree(view.state).iterate({
      from: visible.from,
      to: visible.to,
      enter(node) {
        if (node.name !== 'FencedCode') return
        const start = doc.lineAt(node.from).number
        const end = doc.lineAt(node.to).number
        // Only the lines on screen: a pasted block can be very long.
        const from = Math.max(start, firstVisible, done + 1)
        const to = Math.min(end, lastVisible)
        for (let number = from; number <= to; number++) {
          const kind =
            start === end ? only : number === start ? first : number === end ? last : line
          decorations.push(kind.range(doc.line(number).from))
          done = number
        }
      }
    })
  }
  return Decoration.set(decorations, true)
}

export const codeBlocks = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet

    constructor(view: EditorView) {
      this.decorations = build(view)
    }

    update(update: ViewUpdate): void {
      if (
        update.docChanged ||
        update.viewportChanged ||
        syntaxTree(update.startState) !== syntaxTree(update.state)
      ) {
        this.decorations = build(update.view)
      }
    }
  },
  { decorations: (plugin) => plugin.decorations }
)
