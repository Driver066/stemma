import { isolateHistory } from '@codemirror/commands'
import type { EditorView } from '@codemirror/view'
import { cppPrintEdit } from '../../../shared/nativeNotebook'
import { notices } from '../fileOps'
import { t } from '../i18n'

export function PrintExpression({ editor }: { editor: () => EditorView | undefined }): React.JSX.Element {
  function insert(): void {
    const view = editor()
    if (!view) return
    const changes = cppPrintEdit(view.state.doc.toString())
    if (!changes) return void notices.publish(t('notebook.printUnavailable'))
    view.dispatch({ changes, annotations: isolateHistory.of('full'), userEvent: 'input' })
    view.focus()
  }
  return (
    <button type="button" title={t('notebook.printExpression')} aria-label={t('notebook.printExpression')} onClick={insert}>
      ≪
    </button>
  )
}
