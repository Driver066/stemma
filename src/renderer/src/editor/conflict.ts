import { baseName } from '../../../shared/paths'
import { copyPath, reviewVersions } from '../components/VersionDialog'
import { describeError } from '../errors'
import { notices, openPathBeside, tabsHandle, toasts } from '../fileOps'
import { t } from '../i18n'
import { documentAt } from './registry'

export type ConflictAction = 'compare' | 'reload' | 'copy' | 'recreate'

/** Always read the disk version again. A dialog may outlive the edit, its tab or the file itself. */
export async function resolveConflict(path: string, action: ConflictAction, reload: (content: string) => void): Promise<void> {
  const doc = documentAt(path)
  if (!doc || doc.saver.currentState !== 'conflict') return
  const saver = doc.saver
  const version = saver.editCount
  const current = () => documentAt(path)?.saver === saver && saver.currentState === 'conflict' && saver.editCount === version
  const mine = saver.content()
  const fs = window.stemma.fs
  try {
    if (action === 'recreate') {
      // Exclusive creation: a file which has returned meanwhile cannot be overwritten.
      await fs.createBinary(path, new TextEncoder().encode(mine))
      const written = await fs.read(path)
      if (current() && written.content === mine) saver.reloaded(written.mtimeMs)
      else notices.publish(t('versions.changed'))
      return
    }
    if (action === 'reload') {
      const disk = await fs.read(path)
      if (!current()) return
      reload(disk.content)
      saver.reloaded(disk.mtimeMs)
      return
    }
    const copy = await copyPath(path)
    if (!current()) return
    if (action === 'compare') {
      const disk = await fs.read(path)
      if (!current()) return
      const choice = await reviewVersions({ kind: 'conflict', path, copy, before: disk.content, after: mine })
      if (choice === 'cancel') return
      if (!current()) return notices.publish(t('versions.changed'))
      if (choice === 'overwrite') {
        const latest = await fs.read(path)
        if (!current() || latest.content !== disk.content || latest.mtimeMs !== disk.mtimeMs) {
          return notices.publish(t('versions.changed'))
        }
        await saver.overwrite(disk.mtimeMs)
        if (saver.currentState === 'conflict') notices.publish(t('versions.changed'))
        return
      }
    }
    await fs.createBinary(copy, new TextEncoder().encode(mine))
    if (documentAt(path)?.saver !== saver) return
    toasts.publish(t('versions.created', { file: baseName(copy) }))
    openPathBeside(copy, path)
    if (!current()) return
    if (await fs.mtime(path) === null) {
      // The copy is now the only file. Retire a missing tab only if no edits followed the copy.
      if (current()) {
        saver.discard()
        tabsHandle()?.closePath(path)
      }
      return
    }
    const disk = await fs.read(path)
    if (!current()) return
    reload(disk.content)
    saver.reloaded(disk.mtimeMs)
  } catch (error) {
    notices.publish(describeError(error))
  }
}
