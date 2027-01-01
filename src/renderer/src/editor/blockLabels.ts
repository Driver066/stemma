import { syntaxTree } from '@codemirror/language'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import { translate } from '../i18n'
import { blockMarkers } from './centerBlocks'
import { isReading, selectionTouches } from './reading'

/** Center tags, anchors and explicit PDF breaks share a small label until the cursor comes to them. */
class BlockLabel extends WidgetType {
  constructor(readonly key: 'center.start' | 'center.end' | 'pageBreak.label' | 'anchor', readonly id?: string) {
    super()
  }

  eq(other: BlockLabel): boolean {
    return other.key === this.key && other.id === this.id
  }

  toDOM(): HTMLElement {
    const label = document.createElement('span')
    label.className = 'cm-block-label'
    if (this.key !== 'anchor') return translate(label, { text: this.key })
    label.classList.add('cm-anchor-label')
    label.textContent = '#' + this.id
    return label
  }

  // A click puts the cursor on the tag, so that it shows.
  ignoreEvent(): boolean {
    return false
  }
}

export function anchorLabel(id: string): Decoration {
  return Decoration.replace({ widget: new BlockLabel('anchor', id) })
}

const centeredLine = Decoration.line({ class: 'cm-centered' })
const tagLine = Decoration.line({ class: 'cm-block-marker-line' })
const tagMark = Decoration.mark({ class: 'cm-block-marker' })
const openLabel = Decoration.replace({ widget: new BlockLabel('center.start') })
const closeLabel = Decoration.replace({ widget: new BlockLabel('center.end') })
const pageBreakLabel = Decoration.replace({ widget: new BlockLabel('pageBreak.label') })

function build(state: EditorState, hideMarkers: boolean): DecorationSet {
  const ranges: Range<Decoration>[] = []
  function mark({ from, to }: { from: number; to: number }, label: Decoration): void {
    ranges.push(tagLine.range(state.doc.lineAt(from).from))
    ranges.push((hideMarkers && !selectionTouches(state, from, to) ? label : tagMark).range(from, to))
  }

  const { centers, pageBreaks, anchors } = blockMarkers(state)
  for (const anchor of anchors) mark(anchor, anchorLabel(anchor.id))
  for (const marker of pageBreaks) mark(marker, pageBreakLabel)
  for (const [open, close] of centers) {
    const first = state.doc.lineAt(open.to).number + 1
    const last = state.doc.lineAt(close.from).number - 1
    for (let number = first; number <= last; number++) ranges.push(centeredLine.range(state.doc.line(number).from))
    mark(open, openLabel)
    mark(close, closeLabel)
  }
  return Decoration.set(ranges, true)
}

const theme = EditorView.baseTheme({
  '.cm-line.cm-centered': { textAlign: 'center' },
  '.cm-block-marker': { color: 'var(--text-faint)' },
  '.cm-line.cm-block-marker-line': { fontSize: '0.8em' },
  '.cm-block-label.cm-anchor-label': {
    color: 'var(--link-color, var(--accent))',
    backgroundColor: 'color-mix(in srgb, currentColor 8%, transparent)',
    borderColor: 'color-mix(in srgb, currentColor 50%, transparent)',
    overflowWrap: 'anywhere',
    maxWidth: '100%',
    boxSizing: 'border-box'
  },
  '.cm-block-label': {
    display: 'inline-block',
    padding: '0 6px',
    borderRadius: '4px',
    border: '1px dashed var(--border-strong)',
    color: 'var(--text-faint)',
    fontFamily: 'var(--font-ui)',
    fontSize: '0.85em',
    lineHeight: '1.5',
    cursor: 'text'
  }
})

export function blockLabels(hideMarkers: boolean): Extension {
  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet

      constructor(view: EditorView) {
        this.decorations = build(view.state, hideMarkers)
      }

      update(update: ViewUpdate): void {
        if (
          update.docChanged ||
          (hideMarkers && update.selectionSet) ||
          syntaxTree(update.startState) !== syntaxTree(update.state) ||
          isReading(update.startState) !== isReading(update.state)
        ) {
          this.decorations = build(update.state, hideMarkers)
        }
      }
    },
    { decorations: (plugin) => plugin.decorations }
  )
  return [plugin, theme]
}
