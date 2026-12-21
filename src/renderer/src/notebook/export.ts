import { notebookLanguage, parseNotebook } from '../../../shared/notebook'
import type { Notebook } from '../../../shared/notebook'
import { isExportedScript, notebookToJShell, notebookToScript } from '../../../shared/notebookScript'
import { baseName, joinPath, parentDir, splitExtension } from '../../../shared/paths'
import { describeError } from '../errors'
import { notices, openPath, toasts } from '../fileOps'
import { t } from '../i18n'

/** Writes the notebook beside itself as a Python or JShell script, and opens it. */
export async function exportScript(path: string, live?: Notebook): Promise<void> {
  try {
    const notebook = live ?? parseNotebook((await window.stemma.fs.read(path)).content)
    const language = notebookLanguage(notebook)
    if (language === 'c' || language === 'cpp') return notices.publish(t('notebook.nativeExport'))
    const java = language === 'java'
    const target = joinPath(parentDir(path), splitExtension(baseName(path)).stem + (java ? '.jsh' : '.py'))
    const there = (await window.stemma.fs.mtime(target)) !== null
    const existing = there ? await window.stemma.fs.read(target) : null
    if (existing && !isExportedScript(existing.content)) {
      notices.publish(t('langMenu.nb.exists', { file: baseName(target) }))
      return
    }
    const script = java ? notebookToJShell : notebookToScript
    const written = await window.stemma.fs.write(target, script(notebook.cells, baseName(path)), existing?.mtimeMs)
    if (!written.ok) {
      notices.publish(t('langMenu.nb.exists', { file: baseName(target) }))
      return
    }
    toasts.publish(t('langMenu.nb.exported', { file: baseName(target) }))
    openPath(target)
  } catch (error) {
    notices.publish(describeError(error))
  }
}
