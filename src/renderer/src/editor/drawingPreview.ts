import { WidgetType } from '@codemirror/view'
import type { EditorView } from '@codemirror/view'
import { baseName } from '../../../shared/paths'
import { filePicture, showDrawing } from '../drawing/pictures'
import { openPathBeside } from '../fileOps'
import { t } from '../i18n'
import { notePath } from './notePath'
import { addResizeHandle, onResizeHandle } from './imageResize'

/**
 * A drawing embedded in a note with `![[name.excalidraw]]` (or an
 * Obsidian drawing, `![[name.excalidraw.md]]`), shown as its picture.
 * "Edit" opens the drawing beside the note; the picture changes as soon as
 * the drawing is saved.
 */
export class DrawingEmbedWidget extends WidgetType {
  constructor(
    readonly path: string,
    readonly version: number,
    readonly width: number | null,
    /** Shown after its source, on a line of its own, rather than in its place. */
    readonly below: boolean
  ) {
    super()
  }

  eq(other: DrawingEmbedWidget): boolean {
    return other.path === this.path && other.version === this.version && other.width === this.width && other.below === this.below
  }

  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement('span')
    wrap.className = this.below ? 'cm-embed-drawing cm-embed-image-below' : 'cm-embed-drawing'
    wrap.dataset.path = this.path
    const tools = document.createElement('span')
    tools.className = 'cm-structure-tools'
    const from = view.state.facet(notePath)()
    const edit = document.createElement('button')
    edit.type = 'button'
    edit.className = 'cm-structure-button'
    edit.textContent = t('drawing.edit')
    edit.addEventListener('mousedown', (event) => {
      // Not a click into the note, which would show the source.
      event.preventDefault()
      event.stopPropagation()
    })
    edit.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      openPathBeside(this.path, from)
    })
    tools.append(edit)

    const image = document.createElement('img')
    image.alt = baseName(this.path)
    image.draggable = false
    if (this.width !== null) image.style.width = `${this.width}px`
    wrap.append(image, tools)
    addResizeHandle(view, wrap, image, this.below)
    void showDrawing(image, filePicture(this.path, this.version), () => view.requestMeasure())
    return wrap
  }

  // A click on the picture puts the cursor there, so that its source shows.
  ignoreEvent(event: Event): boolean {
    return event.target instanceof HTMLButtonElement || onResizeHandle(event)
  }
}
