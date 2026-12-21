import type { SymbolicRequest, SymbolicAnswer } from '../../../shared/symbolic'
import type { EditorView } from '@codemirror/view'
import { splitMath } from '../../../shared/check/structure'
import { findMixedNumber } from '../../../shared/formulas/expression'
import { contextAt } from '../editor/snippets/context'
import { editorViewAt } from '../editor/registry'
import { dismissMathHint, showMathHint } from '../editor/mathHint'
import { t } from '../i18n'
import { computing, inlineMessages, notices } from '../notifications'
import { describeError } from '../errors'

export type Notify = (message: string, action?: boolean | 'mixed') => void

/** Use source positions from the editor, never from an expanded macro or a symbolic rewrite. */
function mixedActions(view: EditorView): { label: string; run: () => void }[] {
  const { state } = view
  const { head, from, to, empty } = state.selection.main
  const math = contextAt(state, head).math
  if (!math) return []
  const start = empty ? Math.max(math.from, state.doc.lineAt(head).from) : from
  const source = state.sliceDoc(start, to)
  const statement = splitMath(source).statements.at(-1)
  const offset = statement?.sides[0]?.from ?? 0
  const mixed = findMixedNumber(source.slice(offset).replace(/&/g, ' '))
  if (!mixed) return []
  const { whole, top, bottom } = mixed
  return ['+', '\\cdot'].map((op) => ({
    label: whole + (op === '+' ? ' + ' : ' × ') + top + '/' + bottom,
    run() {
      if (view.state.doc !== state.doc || !view.state.selection.eq(state.selection)) return
      // Parentheses also keep a leading minus on the whole number and its fraction.
      const insert = '(' + whole + op + '\\frac{' + top + '}{' + bottom + '})'
      view.dispatch({ changes: { from: start + offset + mixed.from, to: start + offset + mixed.to, insert }, userEvent: 'input' })
      view.focus()
    }
  }))
}

/** SymPy can have several requests in flight, including ones that fail. */
export async function compute(request: SymbolicRequest): Promise<SymbolicAnswer> {
  computing.publish(1)
  try {
    return await window.stemma.formulas.symbolic(request)
  } finally {
    computing.publish(-1)
  }
}

/** Wait until the command's edit has landed. Never attach a late result to a different formula. */
export function mathFeedback(path: string, run: (notify: Notify) => Promise<void>, openScope?: () => void): void {
  const view = editorViewAt(path)
  const start = view?.state
  const notify: Notify = (text, action) => {
    const here = view && start && view.state.doc === start.doc && view.state.selection.eq(start.selection)
    queueMicrotask(() => {
      if (!here || !view || editorViewAt(path) !== view || !view.hasFocus) {
        if (text) notices.publish(text)
        return
      }
      if (!text) {
        dismissMathHint(view)
        return
      }
      const actions = action === 'mixed' ? mixedActions(view)
        : action && openScope ? [{ label: t('notifications.scope'), run: openScope }] : []
      showMathHint(view, text, t('app.dismiss'), actions)
      inlineMessages.publish(text)
    })
  }
  void run(notify).catch((error: unknown) => notices.publish(describeError(error)))
}
