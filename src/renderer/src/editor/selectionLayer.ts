import type { Extension } from '@codemirror/state'
import { drawSelection, EditorView, layer, RectangleMarker } from '@codemirror/view'

/**
 * The selection, drawn as CodeMirror's drawSelection() draws it, but with the
 * open edges of a selection over several lines where a plain line's text
 * starts and ends.
 *
 * CodeMirror takes those edges from the padding of the first line it finds in
 * the content. A line in a callout inside another callout is padded further
 * in, so when such a line happens to be the first one rendered, the middle
 * and last pieces of the selection start a nesting step to the right of the
 * text, and the selection looks torn. Here the edges are taken from the
 * least padded line instead.
 */
export function drawSelectionFixed(): Extension {
  return [drawSelection(), selectionLayer, hideBuiltInLayer]
}

/**
 * The line whose padding is that of the editor's plain lines: of the lines
 * rendered, the least padded. If every line rendered is padded further in,
 * they are all lines of a nested callout, and the selection lies in them.
 */
export function plainLine(view: EditorView): HTMLElement | null {
  let best: HTMLElement | null = null
  let bestLeft = Infinity
  for (const child of Array.from(view.contentDOM.children)) {
    if (!(child instanceof HTMLElement) || !child.classList.contains('cm-line')) continue
    // Most lines have no style of their own and are plain: no need to look further.
    if (!child.hasAttribute('style') && child.classList.length === 1) return child
    const style = getComputedStyle(child)
    const left = (parseFloat(style.paddingLeft) || 0) + Math.min(0, parseFloat(style.textIndent) || 0)
    if (left < bestLeft) {
      best = child
      bestLeft = left
    }
  }
  return best
}

const LAYER_CLASS = 'cm-stemmaSelectionLayer'

const selectionLayer = layer({
  above: false,
  class: LAYER_CLASS,
  // Also the class CodeMirror's themes color the selection by.
  mount: (dom) => dom.classList.add('cm-selectionLayer'),
  markers(view) {
    const ranges = view.state.selection.ranges.filter((range) => !range.empty)
    if (ranges.length === 0) return []
    // RectangleMarker.forRange reads the padding from
    // contentDOM.querySelector('.cm-line'); for as long as it draws, that
    // answers with the plain line.
    const content = view.contentDOM
    const line = plainLine(view)
    if (line) {
      const own = content.querySelector.bind(content)
      Object.defineProperty(content, 'querySelector', {
        configurable: true,
        value: (selector: string) => (selector === '.cm-line' ? line : own(selector))
      })
    }
    try {
      return ranges.flatMap((range) => RectangleMarker.forRange(view, 'cm-selectionBackground', range))
    } finally {
      if (line) delete (content as { querySelector?: unknown }).querySelector
    }
  },
  update: (update) => update.docChanged || update.selectionSet || update.viewportChanged
})

/** drawSelection()'s own selection layer, which this one replaces; its cursors stay. */
const hideBuiltInLayer = EditorView.theme({
  [`& > .cm-scroller > .cm-selectionLayer:not(.${LAYER_CLASS})`]: { display: 'none' }
})
