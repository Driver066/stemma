import { EditorState, Prec, StateEffect, StateField } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { Decoration, EditorView, keymap, WidgetType } from '@codemirror/view'
import { observeCorner } from '../illustrations/illustrationMotion'
import { markHan } from './boldHan'
import { hasMatchingTitle } from '../../../shared/noteTitle'

export interface InlineTitleOptions {
  /** Gives the title field its accessible name, which may change with the interface language. */
  label(field: HTMLElement): void
  /**
   * Called when the user has typed a new title. Call `revert` if the title
   * cannot be used, to show the old one again.
   */
  onRename(title: string, revert: () => void): void
}

/** Changes the title shown above the document. */
export const setInlineTitle = StateEffect.define<{ name: string; merge: boolean }>()

const titleField = StateField.define<{ name: string; merge: boolean }>({
  create: () => ({ name: '', merge: false }),
  update(title, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setInlineTitle)) title = effect.value
    }
    return title
  }
})

const TITLE_CLASS = 'cm-inline-title'

// Whether a mouse button or finger is down, to tell a selection made with
// the pointer from the Select All command (see `keepSelectAllInTitle`).
let pointerDown = false
window.addEventListener('pointerdown', () => (pointerDown = true), true)
window.addEventListener('pointerup', () => (pointerDown = false), true)
window.addEventListener('pointercancel', () => (pointerDown = false), true)

const cornerObservers = new WeakMap<HTMLElement, () => void>()

class TitleWidget extends WidgetType {
  constructor(
    private readonly title: string,
    private readonly options: InlineTitleOptions,
    private readonly readOnly: boolean
  ) {
    super()
  }

  eq(other: TitleWidget): boolean {
    return other.title === this.title && other.readOnly === this.readOnly
  }

  toDOM(view: EditorView): HTMLElement {
    // The editor marks a widget's outer element as not editable, so the
    // editable title sits one level further in.
    const block = document.createElement('div')
    block.className = 'cm-inline-title-block'
    const field = block.appendChild(document.createElement('div'))
    field.className = TITLE_CLASS
    const revert = (): void => {
      field.textContent = this.title
      markHan(field, true)
    }
    revert()
    cornerObservers.set(block, observeCorner(view.dom, block))
    if (this.readOnly) return block
    field.contentEditable = 'plaintext-only'
    field.spellcheck = false
    field.setAttribute('role', 'textbox')
    this.options.label(field)

    const commit = (): void => {
      const title = (field.textContent ?? '').replace(/\s+/g, ' ').trim()
      if (title === '' || title === this.title) {
        revert()
      } else {
        this.options.onRename(title, revert)
      }
    }

    field.addEventListener('keydown', (event) => {
      // Keys that belong to an input method, for example Enter that picks a
      // candidate while typing Chinese, must not end the edit.
      if (event.isComposing || event.keyCode === 229) return
      if (event.key === 'Enter' || event.key === 'ArrowDown') {
        event.preventDefault()
        view.focus() // leaving the field commits the title
      } else if (event.key === 'Escape') {
        event.preventDefault()
        revert()
        view.focus()
      }
    })
    field.addEventListener('blur', commit)
    return block
  }

  destroy(dom: HTMLElement): void {
    cornerObservers.get(dom)?.()
    cornerObservers.delete(dom)
  }

  // Typing and clicking in the title are handled here, not by the editor.
  ignoreEvent(): boolean {
    return true
  }
}

/** Moves from the first line of the text up into the title. */
function focusTitle(view: EditorView): boolean {
  if (view.state.readOnly) return false
  const { main } = view.state.selection
  if (!main.empty || view.state.doc.lineAt(main.head).number !== 1) return false
  // In a wrapped first line, only its top row leads to the title.
  const here = view.coordsAtPos(main.head)
  const start = view.coordsAtPos(0)
  if (here && start && here.top > start.top + 2) return false

  const field = view.dom.querySelector<HTMLElement>(`.${TITLE_CLASS}`)
  if (!field) return false
  field.focus()
  const selection = field.ownerDocument.getSelection()
  selection?.selectAllChildren(field)
  selection?.collapseToEnd()
  return true
}

/**
 * The title is an editable field inside the editable text. For Select All the
 * browser picks the outermost of the two, which would select the whole
 * document while the cursor is in the title. It announces that with a
 * `selectstart` event on the text, which is caught here to select the title instead.
 */
const keepSelectAllInTitle = EditorView.domEventHandlers({
  selectstart(event, view) {
    const active = view.root.activeElement
    if (
      pointerDown ||
      event.target !== view.contentDOM ||
      !(active instanceof HTMLElement) ||
      !active.classList.contains(TITLE_CLASS)
    ) {
      return false
    }
    event.preventDefault()
    active.ownerDocument.getSelection()?.selectAllChildren(active)
    return true
  }
})

/**
 * Shows the document's title above its text, where it can be edited in place.
 * The title scrolls with the text.
 */
export function inlineTitle(options: InlineTitleOptions): Extension {
  return [
    titleField,
    EditorView.decorations.compute([titleField, EditorState.readOnly, 'doc'], (state) => {
      const { name, merge } = state.field(titleField)
      if (merge && hasMatchingTitle(state.doc.iterLines(), name)) return Decoration.none
      return Decoration.set(
        Decoration.widget({
          widget: new TitleWidget(name, options, state.readOnly),
          block: true,
          side: -1
        }).range(0)
      )
    }),
    Prec.high(keymap.of([{ key: 'ArrowUp', run: focusTitle }])),
    keepSelectAllInTitle
  ]
}
