import { syntaxTree } from '@codemirror/language'
import type { EditorView } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { withImageWidth } from '../../../shared/links'
import { isReading } from './reading'

/**
 * A handle at the bottom right corner of a picture embedded in a note
 * (`![[a.png]]`, `![](a.png)`, a structure or a drawing): dragging it makes
 * the picture wider or narrower, and letting go writes the width into its
 * source as Obsidian does, `![[a.png|300]]` or `![alt|300](a.png)`.
 */

const MIN_WIDTH = 24

/** True if `event` started on a resize handle, which the editor should leave alone. */
export function onResizeHandle(event: Event): boolean {
  return event.target instanceof Element && event.target.closest('.cm-image-resize') !== null
}

/** The embed node whose picture `wrap` shows: it starts there, or for a picture shown below its source, ends there. */
export function embedAt(view: EditorView, wrap: HTMLElement): SyntaxNode | null {
  let pos: number
  try {
    pos = view.posAtDOM(wrap)
  } catch {
    return null
  }
  // A picture can move below its source and back without losing its handle.
  const below = wrap.classList.contains('cm-embed-image-below')
  for (const side of below ? ([-1, 1] as const) : ([1, -1] as const)) {
    for (let node: SyntaxNode | null = syntaxTree(view.state).resolveInner(pos, side); node; node = node.parent) {
      if (node.name === 'Embed' || node.name === 'Image') return node
    }
  }
  return null
}

function inTable(node: SyntaxNode): boolean {
  for (let at: SyntaxNode | null = node.parent; at; at = at.parent) if (at.name === 'Table') return true
  return false
}

/**
 * Puts `image` in a frame with a resize handle, in its place in `wrap`.
 * Nothing changes in a note that cannot be edited.
 */
export function addResizeHandle(view: EditorView, wrap: HTMLElement, image: HTMLElement): void {
  // Covers need the frame even in a link preview before it becomes editable.
  let frame = wrap.querySelector<HTMLElement>('.cm-image-frame')
  if (!frame) {
    frame = document.createElement('span')
    frame.className = 'cm-image-frame'
    image.replaceWith(frame)
    frame.append(image)
  }
  // A tab keeps its handle (hidden) across reading mode changes. A preview
  // gets one when it first becomes editable.
  if (isReading(view.state) && !view.state.readOnly) return
  const handle = document.createElement('span')
  handle.className = 'cm-image-resize'
  handle.setAttribute('aria-hidden', 'true')
  frame.append(handle)

  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || view.state.readOnly || isReading(view.state)) return
    event.preventDefault()
    event.stopPropagation()
    handle.setPointerCapture(event.pointerId)
    const startX = event.clientX
    const startWidth = image.getBoundingClientRect().width
    const style = getComputedStyle(view.contentDOM)
    const room = view.contentDOM.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    const startStyle = { width: image.style.width, height: image.style.height }
    const label = document.createElement('span')
    label.className = 'cm-image-size'
    frame.append(label)
    frame.classList.add('cm-image-resizing')
    let width = Math.round(startWidth)
    const show = (): void => {
      image.style.width = `${width}px`
      image.style.height = 'auto'
      label.textContent = `${width} px`
    }
    show()
    const move = (moved: PointerEvent): void => {
      width = Math.round(Math.max(MIN_WIDTH, Math.min(room > 0 ? room : Infinity, startWidth + moved.clientX - startX)))
      show()
    }
    const finish = (done: PointerEvent): void => {
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', finish)
      handle.removeEventListener('pointercancel', finish)
      label.remove()
      frame.classList.remove('cm-image-resizing')
      const node = done.type === 'pointerup' && width !== Math.round(startWidth) ? embedAt(view, wrap) : null
      const source = node ? view.state.doc.sliceString(node.from, node.to) : ''
      const written = node ? withImageWidth(source, width, inTable(node)) : null
      if (!node || written === null || written === source) {
        // Nothing to write: the picture goes back as it was.
        image.style.width = startStyle.width
        image.style.height = startStyle.height
        return
      }
      view.dispatch({ changes: { from: node.from, to: node.to, insert: written }, userEvent: 'input.resize' })
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', finish)
    handle.addEventListener('pointercancel', finish)
  })
}
