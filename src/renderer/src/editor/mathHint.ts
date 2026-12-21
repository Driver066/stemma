import { currentCompletions } from '@codemirror/autocomplete'
import { Prec, StateEffect, StateField } from '@codemirror/state'
import { keymap, showTooltip } from '@codemirror/view'
import type { EditorView, Tooltip } from '@codemirror/view'

interface Hint extends Tooltip {
  text: string
  count: number
}

const updateHint = StateEffect.define<Hint | null>()
const hint = StateField.define<Hint | null>({
  create: () => null,
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(updateHint)) return effect.value
    return transaction.docChanged || transaction.selection ? null : value
  },
  provide: (field) => showTooltip.from(field, (value) => value)
})

export function dismissMathHint(view: EditorView): boolean {
  if (!view.state.field(hint, false) || view.composing || currentCompletions(view.state).length) return false
  view.dispatch({ effects: updateHint.of(null) })
  return true
}

const escape = Prec.highest(keymap.of([{ key: 'Escape', run: dismissMathHint }]))

/** A second CodeMirror tooltip, so the preview and the hint make room for each other. */
export function showMathHint(view: EditorView, text: string, closeLabel: string, actions: { label: string; run: () => void }[] = []): void {
  const previous = view.state.field(hint, false)
  const count = previous?.text === text ? previous.count + 1 : 1
  const next: Hint = {
    pos: view.state.selection.main.head, text, count,
    create() {
      const dom = document.createElement('div')
      dom.className = 'math-hint app-notice'
      dom.setAttribute('role', 'status')
      const body = document.createElement('div')
      body.textContent = count > 1 ? text + ' (×' + count + ')' : text
      const close = (): void => view.dispatch({ effects: updateHint.of(null) })
      for (const action of actions) {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = action.label
        button.onclick = () => { close(); action.run() }
        body.append(button)
      }
      const dismiss = document.createElement('button')
      dismiss.type = 'button'
      dismiss.setAttribute('aria-label', closeLabel)
      dismiss.textContent = '×'
      dismiss.onclick = close
      dom.append(body, dismiss)
      dom.onmousedown = (event) => event.preventDefault()
      return { dom }
    }
  }
  const effects = previous === undefined ? [StateEffect.appendConfig.of([hint, escape])] : []
  view.dispatch({ effects: [...effects, updateHint.of(next)] })
}
