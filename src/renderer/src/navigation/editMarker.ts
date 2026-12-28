import { StateEffect, type Extension } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin } from '@codemirror/view'
import type { ViewUpdate } from '@codemirror/view'
import type { EditPlace } from './editTrail'
import { forgetKeptScroll } from '../editor/keepScroll'
import './editMarker.css'

const mark = StateEffect.define<boolean>()
const line = Decoration.line({ class: 'cm-edit-destination' })
// Notebook cells and split panes can leave two editors visible during rapid jumps.
let markedView: EditorView | undefined

/** A brief line tint, never part of the document or its undo history. */
export const editMarker: Extension = ViewPlugin.fromClass(class {
  decorations = Decoration.none
  private timer?: ReturnType<typeof setTimeout>

  constructor(private readonly view: EditorView) {}

  update(update: ViewUpdate): void {
    if (this.timer && update.docChanged) this.clear()
    for (const tr of update.transactions) {
      for (const effect of tr.effects) {
        if (!effect.is(mark)) continue
        this.clear()
        if (!effect.value) continue
        markedView = update.view
        const start = update.state.doc.lineAt(update.state.selection.main.head).from
        this.decorations = Decoration.set([line.range(start)])
        this.timer = setTimeout(() => update.view.dispatch({ effects: mark.of(false) }), 760)
      }
    }
  }

  private clear(): void {
    if (markedView === this.view) markedView = undefined
    clearTimeout(this.timer)
    this.timer = undefined
    this.decorations = Decoration.none
  }

  destroy(): void {
    this.clear()
  }
}, { decorations: (plugin) => plugin.decorations })

export function revealEdit(view: EditorView, entry: EditPlace, cells?: HTMLElement | null): void {
  if (markedView && markedView !== view) markedView.dispatch({ effects: mark.of(false) })
  forgetKeptScroll(view)
  // After an external truncation the next press must continue from the caret we actually restored.
  entry.head = Math.min(entry.head, view.state.doc.length)
  const { head } = entry
  if (cells && entry.notebookTop !== undefined) cells.scrollTop = entry.notebookTop
  const saved = entry.scroll?.length === view.state.doc.length ? entry.scroll.snapshot : undefined
  view.dispatch({
    selection: { anchor: head },
    userEvent: 'select.reveal',
    effects: [saved ?? EditorView.scrollIntoView(head), mark.of(true)]
  })
  view.focus()
  // A narrower split can wrap more lines than when the snapshot was taken.
  if (saved) requestAnimationFrame(() => {
    if (!view.dom.isConnected || view.state.selection.main.head !== head) return
    const caret = view.coordsAtPos(head)
    const box = view.scrollDOM.getBoundingClientRect()
    if (!caret || caret.bottom < box.top || caret.top > box.bottom || caret.left < box.left || caret.right > box.right) {
      view.dispatch({ effects: EditorView.scrollIntoView(head, { y: 'center' }) })
    }
  })
}
