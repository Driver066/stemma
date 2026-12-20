import type { SymbolicRequest, SymbolicAnswer } from '../../../shared/symbolic'
import { editorViewAt } from '../editor/registry'
import { dismissMathHint, showMathHint } from '../editor/mathHint'
import { t } from '../i18n'
import { computing, inlineMessages, notices } from '../notifications'
import { describeError } from '../errors'

export type Notify = (message: string, scopeAction?: boolean) => void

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
  const notify: Notify = (text, scopeAction) => {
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
      const action = scopeAction && openScope ? { label: t('notifications.scope'), run: openScope } : undefined
      showMathHint(view, text, t('app.dismiss'), action)
      inlineMessages.publish(text)
    })
  }
  void run(notify).catch((error: unknown) => notices.publish(describeError(error)))
}
