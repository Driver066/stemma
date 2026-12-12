import { isTextNote } from '../../../shared/drawing'
import { isExportedNotebook, noteToNotebook } from '../../../shared/notebookExport'
import { baseName, joinPath, parentDir, splitExtension } from '../../../shared/paths'
import { flushDocument, hasUnsavedChanges } from '../editor/registry'
import { describeError } from '../errors'
import { notices, toasts } from '../fileOps'
import { t } from '../i18n'
import { notePlotValues, valuesInOrder } from '../print/plotValues'
import { getSettings } from '../settings'

/**
 * File > Export to Mathematica Notebook: writes the open note as a `.nb`
 * beside it, its plot blocks as Wolfram Language input cells. A file of that
 * name that an export did not make is left alone.
 */
export async function exportNotebook(path: string | null): Promise<void> {
  if (path === null || !isTextNote(path)) {
    notices.publish(t('exportNotebook.onlyNotes'))
    return
  }
  await flushDocument(path)
  if (hasUnsavedChanges(path)) {
    notices.publish(t('export.unsaved', { file: baseName(path) }))
    return
  }
  const stem = splitExtension(baseName(path)).stem
  const target = joinPath(parentDir(path), `${stem}.nb`)
  try {
    const there = (await window.stemma.fs.mtime(target)) !== null
    const [note, existing] = await Promise.all([window.stemma.fs.read(path), there ? window.stemma.fs.read(target) : null])
    if (existing && !isExportedNotebook(existing.content)) {
      notices.publish(t('exportNotebook.exists', { file: baseName(target) }))
      return
    }
    // Plots use the values the note gives before them, as the editor draws them.
    const blocks = await notePlotValues(note.content, getSettings().valueScope)
    const notebook = noteToNotebook(note.content, { name: stem, plotValues: valuesInOrder(blocks) })
    const written = await window.stemma.fs.write(target, notebook, existing?.mtimeMs)
    if (!written.ok) {
      notices.publish(t('exportNotebook.exists', { file: baseName(target) }))
      return
    }
    toasts.publish(t('export.done', { file: baseName(target) }))
  } catch (error) {
    notices.publish(t('export.failed', { file: baseName(path), reason: describeError(error) }))
  }
}
