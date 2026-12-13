import { ViewPlugin } from '@codemirror/view'
import type { EditorView, ViewUpdate } from '@codemirror/view'
import type { StateEffect } from '@codemirror/state'

/**
 * Keeps where an editor was scrolled to while its tab is behind another.
 *
 * A tab behind another one is taken out of the page, and a box taken out
 * of the page loses its scroll: when the tab comes to the front again the
 * file shows from the top, while the cursor is still far down. So the
 * place last scrolled to while the tab was in front is kept, as a line and
 * an offset into it, and scrolled back to once the editor has a size again.
 * The line follows edits made while the tab was hidden, by another view of
 * the same file for one.
 *
 * A jump to a place in the file while the tab is hidden, such as going back
 * to it, wins over the kept scroll: see `forgetKeptScroll`.
 */
class KeepScroll {
  /** Where the editor was last scrolled to while it showed, or null once something else has taken it elsewhere. */
  private kept: StateEffect<unknown> | null = null
  /** Whether the editor was last seen out of the page or without a size. */
  private hidden = false
  private readonly observer: ResizeObserver | null

  constructor(private readonly view: EditorView) {
    view.scrollDOM.addEventListener('scroll', this.onScroll, { passive: true })
    this.observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.resized()) : null
    this.observer?.observe(view.scrollDOM)
  }

  private shows(): boolean {
    const box = this.view.scrollDOM
    return box.isConnected && box.clientHeight > 0
  }

  private readonly onScroll = (): void => {
    if (this.shows()) this.kept = this.view.scrollSnapshot()
  }

  private resized(): void {
    if (!this.shows()) {
      this.hidden = true
      return
    }
    if (!this.hidden) return
    this.hidden = false
    const kept = this.kept
    // Anything that scrolled the editor since it came back has the last word.
    if (!kept || this.view.scrollDOM.scrollTop !== 0) return
    this.view.dispatch({ effects: kept })
  }

  /** Lets a jump made while the tab is hidden decide where the editor shows. */
  forget(): void {
    this.kept = null
  }

  update(update: ViewUpdate): void {
    if (this.kept && update.docChanged) this.kept = this.kept.map(update.changes) ?? null
  }

  destroy(): void {
    this.observer?.disconnect()
    this.view.scrollDOM.removeEventListener('scroll', this.onScroll)
  }
}

export const keepScroll = ViewPlugin.fromClass(KeepScroll)

/** Drops the kept scroll of `view`, before a jump to a place in it. */
export function forgetKeptScroll(view: EditorView): void {
  view.plugin(keepScroll)?.forget()
}
