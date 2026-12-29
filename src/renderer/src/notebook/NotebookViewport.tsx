import { Component } from 'react'
import type { RefObject } from 'react'
import type { EditingMode } from '../../../shared/settings'

interface Props {
  mode: EditingMode
  container: RefObject<HTMLDivElement | null>
}

type Anchor = { cell: HTMLElement; top: number } | null

/**
 * A source view may be much taller or shorter than the rendered notebook.
 * Capture the first visible cell before React replaces the Markdown bodies.
 * Never scroll the whole window or change the selected cell.
 */
export class NotebookViewport extends Component<Props, object, Anchor> {
  private frame = 0

  getSnapshotBeforeUpdate(previous: Props): Anchor {
    const scroller = this.props.container.current
    if (previous.mode === this.props.mode || !scroller?.scrollTop || !scroller.clientHeight) return null
    const top = scroller.getBoundingClientRect().top
    for (const cell of scroller.querySelectorAll<HTMLElement>(':scope > .nb-cell')) {
      const box = cell.getBoundingClientRect()
      if (box.bottom > top) return { cell, top: box.top - top }
    }
    return null
  }

  componentDidUpdate(previous: Props, _state: object, anchor: Anchor): void {
    if (previous.mode === this.props.mode) return
    cancelAnimationFrame(this.frame)
    if (!anchor) return
    const restore = (): void => {
      const scroller = this.props.container.current
      if (!scroller?.contains(anchor.cell)) return
      const box = anchor.cell.getBoundingClientRect()
      scroller.scrollTop += box.top - scroller.getBoundingClientRect().top - Math.max(anchor.top, 1 - box.height)
    }
    // Editors mount after the new DOM, then measure once the language is ready.
    this.frame = requestAnimationFrame(() => {
      restore()
      this.frame = requestAnimationFrame(restore)
    })
  }

  componentWillUnmount(): void {
    cancelAnimationFrame(this.frame)
  }

  render(): null {
    return null
  }
}
