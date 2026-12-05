import { ViewPlugin } from '@codemirror/view'
import type { EditorView } from '@codemirror/view'

/**
 * Measures the editor again whenever its text changes size by itself.
 *
 * The editor watches only the size of its scrolling box. The font size and
 * the width of a note are CSS variables that the settings change, and a
 * change there makes lines taller or wraps them differently without the box
 * changing size. The editor then keeps the old heights, and the line numbers
 * beside the text drift away from their lines.
 */
export const remeasureOnResize = ViewPlugin.fromClass(
  class {
    readonly observer: ResizeObserver | null

    constructor(view: EditorView) {
      this.observer =
        typeof ResizeObserver === 'function' ? new ResizeObserver(() => view.requestMeasure()) : null
      this.observer?.observe(view.contentDOM)
    }

    destroy(): void {
      this.observer?.disconnect()
    }
  }
)
