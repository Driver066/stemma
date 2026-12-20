import { syntaxTree } from '@codemirror/language'
import { StateField } from '@codemirror/state'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import { selectionTouches } from './reading'
import { chemBlockHtml, chemBlockKind } from '../chemistry/chemBlocks'
import type { ChemBlockKind } from '../chemistry/chemBlocks'
import { t } from '../i18n'

/**
 * The ```ice, ```reagents and ```calibration blocks of a note, worked out
 * in place: what they give replaces the block while the cursor is
 * elsewhere, and shows below its lines while they are edited, following
 * each change.
 */

interface Block {
  kind: ChemBlockKind
  from: number
  to: number
  source: string
  closed: boolean
}

function chemBlocks(state: EditorState): Block[] {
  const blocks: Block[] = []
  const { doc } = state
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name !== 'FencedCode') return
      const info = node.node.getChild('CodeInfo')
      const kind = info ? chemBlockKind(doc.sliceString(info.from, info.to)) : null
      if (!kind) return false
      const first = doc.lineAt(node.from)
      // Only blocks of their own, not in a quote or a list.
      if (first.from !== node.from) return false
      const closed = node.node.getChildren('CodeMark').length >= 2
      const last = closed ? doc.lineAt(node.to).number - 1 : doc.lineAt(node.to).number
      const lines: string[] = []
      for (let number = first.number + 1; number <= last; number++) lines.push(doc.line(number).text)
      blocks.push({
        kind,
        from: node.from,
        to: node.to,
        source: lines.join('\n'),
        closed
      })
      return false
    }
  })
  return blocks
}

class ChemBlockWidget extends WidgetType {
  constructor(
    readonly block: Block,
    readonly below: boolean
  ) {
    super()
  }

  eq(other: ChemBlockWidget): boolean {
    return (
      other.block.kind === this.block.kind &&
      other.block.source === this.block.source &&
      other.block.from === this.block.from &&
      other.below === this.below
    )
  }

  toDOM(view: EditorView): HTMLElement {
    const box = document.createElement('div')
    // Let the widget take focus on press so CodeMirror won't collapse a
    // native selection of the rendered text back to its source position.
    box.tabIndex = -1
    box.className = this.below ? 'cm-chem-block cm-chem-block-below' : 'cm-chem-block'
    box.innerHTML = chemBlockHtml(this.block.kind, this.block.source, t)
    // A click on it edits the block.
    box.addEventListener('mousedown', (event) => {
      if (view.state.readOnly || this.below) return
      event.preventDefault()
      const line = view.state.doc.lineAt(Math.min(this.block.from, view.state.doc.length))
      const next = line.number < view.state.doc.lines ? view.state.doc.line(line.number + 1) : line
      view.dispatch({ selection: { anchor: next.to } })
      view.focus()
    })
    return box
  }

  ignoreEvent(): boolean {
    return true
  }
}

function build(state: EditorState): DecorationSet {
  const decorations: Range<Decoration>[] = []
  for (const block of chemBlocks(state)) {
    if (selectionTouches(state, block.from, block.to) || !block.closed) {
      decorations.push(
        Decoration.widget({
          widget: new ChemBlockWidget(block, true),
          block: true,
          side: 1
        }).range(block.to)
      )
    } else {
      decorations.push(
        Decoration.replace({
          widget: new ChemBlockWidget(block, false),
          block: true
        }).range(block.from, block.to)
      )
    }
  }
  return Decoration.set(decorations, true)
}

const chemBlockField = StateField.define<DecorationSet>({
  create: build,
  update(value, transaction) {
    return transaction.docChanged || transaction.selection || syntaxTree(transaction.startState) !== syntaxTree(transaction.state)
      ? build(transaction.state)
      : value
  },
  provide: (field) => EditorView.decorations.from(field)
})

/** ICE tables, reagent tables and calibration curves, worked out in a note. */
export const chemBlockPreview: Extension = chemBlockField
