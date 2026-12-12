import { syntaxTree } from '@codemirror/language'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import { t } from '../i18n'
import { centerPairs } from './centerBlocks'
import { isReading, selectionTouches } from './reading'

/**
 * Centered blocks in a note (see `shared/centered.ts`): the lines between
 * `<div align="center">` and `</div>` are shown centered, and in live
 * preview each tag becomes a small label until the cursor comes to it.
 */

class CenterTagWidget extends WidgetType {
  constructor(readonly closing: boolean) {
    super()
  }

  eq(other: CenterTagWidget): boolean {
    return other.closing === this.closing
  }

  toDOM(): HTMLElement {
    const label = document.createElement('span')
    label.className = 'cm-center-label'
    label.textContent = t(this.closing ? 'center.end' : 'center.start')
    return label
  }

  // A click puts the cursor on the tag, so that it shows.
  ignoreEvent(): boolean {
    return false
  }
}

const centeredLine = Decoration.line({ class: 'cm-centered' })
const tagLine = Decoration.line({ class: 'cm-center-tag-line' })
const tagMark = Decoration.mark({ class: 'cm-center-tag' })
const openLabel = Decoration.replace({ widget: new CenterTagWidget(false) })
const closeLabel = Decoration.replace({ widget: new CenterTagWidget(true) })

function build(state: EditorState, hideTags: boolean): DecorationSet {
  const ranges: Range<Decoration>[] = []
  for (const [open, close] of centerPairs(state)) {
    const first = state.doc.lineAt(open.to).number + 1
    const last = state.doc.lineAt(close.from).number - 1
    for (let number = first; number <= last; number++) ranges.push(centeredLine.range(state.doc.line(number).from))
    for (const tag of [open, close]) {
      ranges.push(tagLine.range(state.doc.lineAt(tag.from).from))
      if (hideTags && !selectionTouches(state, tag.from, tag.to)) {
        ranges.push((tag.tag.closing ? closeLabel : openLabel).range(tag.from, tag.to))
      } else {
        ranges.push(tagMark.range(tag.from, tag.to))
      }
    }
  }
  return Decoration.set(ranges, true)
}

const theme = EditorView.baseTheme({
  '.cm-line.cm-centered': { textAlign: 'center' },
  '.cm-center-tag': { color: 'var(--text-faint)' },
  '.cm-line.cm-center-tag-line': { fontSize: '0.8em' },
  '.cm-center-label': {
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

/** Centered blocks, with their tags as labels in live preview (`hideTags`). */
export function centered(hideTags: boolean): Extension {
  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet

      constructor(view: EditorView) {
        this.decorations = build(view.state, hideTags)
      }

      update(update: ViewUpdate): void {
        if (
          update.docChanged ||
          (hideTags && update.selectionSet) ||
          syntaxTree(update.startState) !== syntaxTree(update.state) ||
          isReading(update.startState) !== isReading(update.state)
        ) {
          this.decorations = build(update.state, hideTags)
        }
      }
    },
    { decorations: (plugin) => plugin.decorations }
  )
  return [plugin, theme]
}
