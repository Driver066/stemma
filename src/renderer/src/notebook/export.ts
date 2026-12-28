import { notebookLanguage, parseNotebook } from '../../../shared/notebook'
import type { Notebook } from '../../../shared/notebook'
import { isExportedScript, notebookToJShell, notebookToNative, notebookToScript } from '../../../shared/notebookScript'
import { baseName, joinPath, parentDir, splitExtension } from '../../../shared/paths'
import { describeError } from '../errors'
import { notices, openPath, toasts } from '../fileOps'
import { t } from '../i18n'

/** Writes the notebook beside itself as a script or commented C/C++ source, and opens it. */
export async function exportScript(path: string, live?: Notebook): Promise<void> {
  try {
    const notebook = live ?? parseNotebook((await window.stemma.fs.read(path)).content)
    const language = notebookLanguage(notebook)
    const native = language === 'c' || language === 'cpp'
    const java = language === 'java'
    const target = joinPath(parentDir(path), splitExtension(baseName(path)).stem + (native ? '.notebook.' + language : java ? '.jsh' : '.py'))
    const there = (await window.stemma.fs.mtime(target)) !== null
    const existing = there ? await window.stemma.fs.read(target) : null
    if (existing && (native || !isExportedScript(existing.content))) {
      notices.publish(t(native ? 'notebook.nativeExists' : 'langMenu.nb.exists', { file: baseName(target) }))
      return
    }
    const script = native ? notebookToNative : java ? notebookToJShell : notebookToScript
    const written = await window.stemma.fs.write(target, script(notebook.cells, baseName(path)), existing?.mtimeMs)
    if (!written.ok) {
      notices.publish(t(native ? 'notebook.nativeExists' : 'langMenu.nb.exists', { file: baseName(target) }))
      return
    }
    if (native) notices.publish(t('notebook.nativeExport'))
    else toasts.publish(t('langMenu.nb.exported', { file: baseName(target) }))
    openPath(target)
  } catch (error) {
    notices.publish(describeError(error))
  }
}
