import { baseName } from '../../../shared/paths'
import { isTaskPath, type TaskSource } from '../../../shared/tasks'
import { fingerprint } from '../../../shared/textAnchor'
import { documentInPanel } from '../editor/registry'
import { recordEvent } from '../exercises/facts'
import { tabsHandle } from '../fileOps'
import { t } from '../i18n'
import { showPdfPage } from '../latex/sync'
import { navigate } from '../navigation/navigate'
import { notices } from '../notifications'
import { detailOf } from '../statusDetails'

/** Capture the active view before the task field takes keyboard focus. */
export function currentSource(root: string): TaskSource | null {
  const tab = tabsHandle()?.activeTab()
  if (tab?.path && isTaskPath(tab.path)) {
    const path = tab.path
    const detail = detailOf(path)
    if (detail?.kind === 'pdf' && detail.page > 0 && detail.page <= detail.pages) {
      return { root, path, page: detail.page }
    }
    const document = documentInPanel(tab.id)
    const state = document?.state?.()
    // The grid and static preview keep an editor with an unrelated caret mounted behind them.
    if (state && !document?.view?.()?.dom.closest('.editor-host[hidden]')) {
      const { from, to } = state.selection.main
      const line = state.doc.lineAt(from)
      return { root, path, line: line.number, column: from - line.from, length: Math.min(line.to, to) - from, anchor: fingerprint(line.text) }
    }
  }
  notices.publish(t('tasks.pickSource'))
  return null
}

export function sourceLabel(source: TaskSource): string {
  const file = baseName(source.path)
  return 'page' in source
    ? t('tasks.page', { file, number: String(source.page) })
    : t('tasks.line', { file, number: String(source.line) })
}

/** If the user changes folders during the disk check, never reveal a namesake in the new one. */
export async function revealSource(source: TaskSource, currentRoot: () => string | null): Promise<void> {
  const { root, path } = source
  if (root !== currentRoot()) return
  const mtime = await window.stemma.fs.mtime(path).catch(() => null)
  if (root !== currentRoot()) return
  if (mtime === null) {
    notices.publish(t('tasks.missing', { file: path }))
    return
  }
  if ('page' in source) {
    showPdfPage(path, source.page, (pdf) => void navigate(pdf, undefined, 'tab'), () => notices.publish(t('tasks.changed')))
  } else {
    const { line, column, length, anchor } = source
    await navigate(path, { line, column, length, taskAnchor: anchor }, 'tab')
  }
  recordEvent('tasks:open-source')
}
