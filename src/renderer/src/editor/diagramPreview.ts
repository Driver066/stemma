import { syntaxTree } from '@codemirror/language'
import { StateField } from '@codemirror/state'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import { selectionTouches } from './reading'
import { diagramHtml, isDiagramFence, readDiagram } from '../../../shared/diagram'
import { watchDiagram } from '../diagramLayout'
import katex from '../katex'
import { t } from '../i18n'

/**
 * Draws the ```tikzcd blocks of a note in place: the diagram replaces the
 * block while the cursor is elsewhere, and shows below its lines while
 * they are edited. Clicking it puts the cursor into its source.
 */

interface Block {
  from: number
  to: number
  /** Where the source starts: the line after the opening fence. */
  sourceFrom: number
  source: string
  closed: boolean
}

function diagramBlocks(state: EditorState): Block[] {
  const blocks: Block[] = []
  const { doc } = state
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name !== 'FencedCode') return
      const info = node.node.getChild('CodeInfo')
      if (!info || !isDiagramFence(doc.sliceString(info.from, info.to))) return false
      const first = doc.lineAt(node.from)
      // Only blocks of their own, not in a quote or a list.
      if (first.from !== node.from) return false
      const closed = node.node.getChildren('CodeMark').length >= 2
      const last = closed ? doc.lineAt(node.to).number - 1 : doc.lineAt(node.to).number
      const lines: string[] = []
      for (let number = first.number + 1; number <= last; number++) lines.push(doc.line(number).text)
      const sourceFrom = first.number < doc.lines ? doc.line(first.number + 1).from : node.to
      blocks.push({ from: node.from, to: node.to, sourceFrom, source: lines.join('\n'), closed })
      return false
    }
  })
  return blocks
}

function tex(latex: string): string {
  return katex.renderToString(latex, { throwOnError: false, strict: 'ignore', trust: false, output: 'html' })
}

const stops = new WeakMap<HTMLElement, () => void>()

class DiagramWidget extends WidgetType {
  constructor(
    readonly block: Block,
    readonly preview: boolean,
    readonly readOnly: boolean
  ) {
    super()
  }

  eq(other: DiagramWidget): boolean {
    return other.readOnly === this.readOnly && other.block.source === this.block.source && other.preview === this.preview && other.block.from === this.block.from
  }

  toDOM(view: EditorView): HTMLElement {
    const root = document.createElement('div')
    if (this.readOnly) root.tabIndex = -1
    root.className = 'cm-diagram' + (this.preview ? ' cm-diagram-preview' : '')
    const diagram = readDiagram(this.block.source)
    const figure = document.createElement('div')
    figure.className = 'cm-diagram-figure'
    figure.innerHTML = diagramHtml(diagram, tex)
    root.append(figure)
    const drawn = figure.querySelector<HTMLElement>('.diagram')
    if (drawn) stops.set(root, watchDiagram(drawn))
    if (diagram.problems.length > 0) {
      const notes = document.createElement('div')
      notes.className = 'cm-diagram-problem'
      notes.textContent = t('diagram.unread', { what: diagram.problems.join(', ') })
      root.append(notes)
    }
    if (!this.preview && !this.readOnly) {
      root.title = t('diagram.edit')
      root.addEventListener('mousedown', (event) => {
        if (event.button !== 0) return
        event.preventDefault()
        view.dispatch({ selection: { anchor: this.block.sourceFrom }, scrollIntoView: false })
        view.focus()
      })
    }
    return root
  }

  destroy(dom: HTMLElement): void {
    stops.get(dom)?.()
  }

  ignoreEvent(): boolean {
    return true
  }
}

function build(state: EditorState): DecorationSet {
  const decorations: Range<Decoration>[] = []
  for (const block of diagramBlocks(state)) {
    if (selectionTouches(state, block.from, block.to) || !block.closed) {
      decorations.push(Decoration.widget({ widget: new DiagramWidget(block, true, state.readOnly), block: true, side: 1 }).range(block.to))
    } else {
      decorations.push(Decoration.replace({ widget: new DiagramWidget(block, false, state.readOnly), block: true }).range(block.from, block.to))
    }
  }
  return Decoration.set(decorations, true)
}

const diagramField = StateField.define<DecorationSet>({
  create: build,
  update(value, transaction) {
    return transaction.docChanged || transaction.selection || syntaxTree(transaction.startState) !== syntaxTree(transaction.state)
      ? build(transaction.state)
      : value
  },
  provide: (field) => EditorView.decorations.from(field)
})

export const diagramPreview: Extension = [
  diagramField,
  EditorView.baseTheme({
    // Room above and below as padding or a clear border, never a margin, which the editor leaves out of its heights.
    '.cm-diagram': { padding: '6px 0 10px', textAlign: 'center', color: 'var(--text)', cursor: 'pointer' },
    '.cm-diagram-preview': {
      padding: '8px',
      borderTop: '6px solid transparent',
      borderBottom: '10px solid transparent',
      backgroundClip: 'padding-box',
      borderRadius: '8px / 14px 14px 18px 18px',
      backgroundColor: 'var(--hover)',
      cursor: 'default'
    },
    '.cm-diagram-preview .diagram-label-on': { backgroundColor: 'var(--hover)' },
    '.cm-diagram-figure': { display: 'flex', justifyContent: 'center' },
    '.cm-diagram-problem': { color: 'var(--danger)', fontSize: '12px', marginTop: '4px', textAlign: 'left' }
  })
]
