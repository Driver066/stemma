import { repositionTooltips } from '@codemirror/view'
import type { EditorView } from '@codemirror/view'

/** The same usable viewport for initial placement and later expansion. */
export function tooltipSpace(view: EditorView) {
  const doc = view.dom.ownerDocument
  const win = doc.defaultView ?? window
  const top = doc.querySelector('.title-bar')?.getBoundingClientRect().bottom ?? 0
  return { top, bottom: win.innerHeight, left: 0, right: win.innerWidth }
}

export function preferAbove(view: EditorView, rect: { top: number; bottom: number }): boolean {
  const space = tooltipSpace(view)
  return rect.top - space.top >= space.bottom - rect.bottom
}

// Freeze the width too: longer text should wrap instead of pushing a card
// away from the right edge of the window.
export function fitHoverSection(section: HTMLElement, extra = 0): void {
  const { width, height } = section.getBoundingClientRect()
  section.style.width = width + 'px'
  section.style.setProperty('--hover-room', height + Math.max(0, extra) + 'px')
}

// Call before opening or closing a section. A later resize can otherwise
// flip the hover across the mark, leaving another mark under the pointer.
export function keepDisclosure(view: EditorView, control: HTMLElement): void {
  const tooltip = control.closest('.cm-tooltip-hover')
  const list = control.closest<HTMLElement>('.cm-tooltip-lint, .cm-lsp-hover-tooltip')
  if (!tooltip || !list) return
  const box = tooltip.getBoundingClientRect()
  const above = tooltip.classList.contains('cm-tooltip-above')
  const space = tooltipSpace(view)
  const room = above ? box.top - space.top : space.bottom - box.bottom
  fitHoverSection(list, Math.floor(room))

  // Reposition before the next paint. Scroll only the list if the expanded
  // content would push the disclosure away from where it was clicked.
  const top = control.getBoundingClientRect().top
  repositionTooltips(view)
  requestAnimationFrame(() => {
    if (control.isConnected) list.scrollTop += control.getBoundingClientRect().top - top
  })
}
