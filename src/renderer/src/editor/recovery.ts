import type { RecoveredFile } from '../../../shared/api'
import { baseName } from '../../../shared/paths'
import { notices } from '../fileOps'
import { t } from '../i18n'
import type { OpenDocument } from './registry'
import { documentAt, subscribeStatus, unsavedEditors } from './registry'
import type { DocumentSaver } from './saver'

/**
 * Crash recovery, or "hot exit": the edits not saved yet are kept with the
 * app every few seconds, whether saving by itself is on or off, so that a
 * crash, a forced quit or a power cut does not lose them. Closing a window
 * or leaving a folder normally forgets them, as the edits are then saved or
 * given up on purpose. When the folder opens again after a crash, the app
 * offers them back: they open in their tabs, still unsaved.
 */

/** How often the unsaved edits are kept. */
export const KEEP_EVERY_MS = 2000

/** How long to wait for a file's tab to open before giving up restoring it. */
const OPEN_TIMEOUT_MS = 15_000

const saverIds = new WeakMap<DocumentSaver, number>()
let nextSaverId = 0

/** Changes whenever the edits to keep do: another document, another saver or another edit. */
function editsKey(documents: readonly OpenDocument[]): string {
  return documents
    .map((document) => {
      const { saver } = document
      let id = saverIds.get(saver)
      if (id === undefined) {
        id = ++nextSaverId
        saverIds.set(saver, id)
      }
      return `${document.path}\0${id}\0${saver.editCount}`
    })
    .join('\n')
}

/** Keeps the unsaved edits of `documents`, open in the folder `root`, now. */
function keepNow(root: string, documents: readonly OpenDocument[] = unsavedEditors()): Promise<void> {
  const time = Date.now()
  const files: RecoveredFile[] = documents.map((document) => ({
    path: document.path,
    text: document.text(),
    diskMtimeMs: document.saver.diskMtimeMs,
    time
  }))
  return window.stemma.recovery.keep(root, files)
}

/**
 * Keeps the unsaved edits of the folder `root()` shows every few seconds,
 * when they changed, until the returned function is called.
 */
export function keepUnsavedEdits(root: () => string | null): () => void {
  let kept: { root: string; key: string } | null = null
  let busy = false
  const keep = async (): Promise<void> => {
    const folder = root()
    if (busy || folder === null) return
    const documents = unsavedEditors()
    const key = editsKey(documents)
    if (kept?.root === folder && kept.key === key) return
    busy = true
    try {
      await keepNow(folder, documents)
      kept = { root: folder, key }
    } catch (error) {
      // Tried again next time.
      console.error('Could not keep the unsaved edits', error)
    } finally {
      busy = false
    }
  }
  const timer = setInterval(() => void keep(), KEEP_EVERY_MS)
  return () => clearInterval(timer)
}

/** Whether two texts are the same but for their line breaks. */
function sameText(a: string, b: string): boolean {
  return a.replace(/\r\n?/g, '\n') === b.replace(/\r\n?/g, '\n')
}

/**
 * Opens the file at `path` with `open`, and resolves to its editor once its
 * tab is there, or null if it takes too long. The tabs of a folder just
 * opened may not be ready for it at first, so it is opened again until then.
 */
function openEditor(path: string, open: (path: string) => void, current: () => boolean): Promise<OpenDocument | null> {
  open(path)
  const ready = documentAt(path)
  if (ready) return Promise.resolve(ready)
  return new Promise((resolve) => {
    const done = (document: OpenDocument | null): void => {
      clearTimeout(timer)
      clearInterval(again)
      stop()
      resolve(document)
    }
    const stop = subscribeStatus(() => {
      const document = documentAt(path)
      if (document) done(document)
    })
    const again = setInterval(() => {
      if (current()) open(path)
      else done(null)
    }, 1000)
    const timer = setTimeout(() => done(null), OPEN_TIMEOUT_MS)
  })
}

type Outcome = 'restored' | 'changed' | 'recreated' | 'same'

/** Thrown once the folder whose edits are being restored is left. */
class Left extends Error {}

/**
 * Puts the edits kept of one file back in its editor, opening it with
 * `open`. `current` tells whether the folder is still open, as every step
 * reaches the folder the window shows now.
 */
async function restoreFile(file: RecoveredFile, open: (path: string) => void, current: () => boolean): Promise<Outcome> {
  const step = (): void => {
    if (!current()) throw new Left()
  }
  step()
  const mtimeMs = await window.stemma.fs.mtime(file.path)
  step()
  if (mtimeMs === null) {
    // The file is gone, perhaps with its folder, or was never written: it comes back with the edits.
    await window.stemma.fs.createBinary(file.path, new TextEncoder().encode(file.text))
    step()
    open(file.path)
    return 'recreated'
  }
  const disk = await window.stemma.fs.read(file.path)
  step()
  if (sameText(disk.content, file.text)) return 'same'
  const editor = await openEditor(file.path, open, current)
  step()
  if (!editor) throw new Error(`Could not open ${file.path}`)
  if (sameText(editor.text(), file.text)) return 'same'
  const changed = file.diskMtimeMs !== null && disk.mtimeMs !== file.diskMtimeMs
  // Changed on disk since: nothing saves over it, even by itself, until the user picks a version.
  if (changed && file.diskMtimeMs !== null) editor.saver.holdForConflict(file.diskMtimeMs)
  editor.setText(file.text)
  return changed ? 'changed' : 'restored'
}

/**
 * Offers back the edits that a window of the folder `root` kept and could
 * not take back, as it ended without closing; restores those the user
 * wants, opening their files with `open`, and says what it did. It stops
 * once `current` says the folder was left.
 */
export async function offerRecovery(root: string, open: (path: string) => void, current: () => boolean): Promise<void> {
  const files = await window.stemma.recovery.offer().catch(() => null)
  if (!files || files.length === 0 || !current()) return
  const outcomes = new Map<Outcome | 'failed', string[]>()
  for (const file of files) {
    let outcome: Outcome | 'failed'
    try {
      outcome = await restoreFile(file, open, current)
    } catch (error) {
      // Left for another folder: the edits stay kept, to be offered when it opens again.
      if (error instanceof Left) return
      console.error('Could not restore the unsaved edits of', file.path, error)
      outcome = 'failed'
    }
    outcomes.set(outcome, [...(outcomes.get(outcome) ?? []), file.path])
  }
  const failed = outcomes.get('failed') ?? []
  // What could not be restored is offered again next time. The rest are edits of
  // the editors now: they are kept as such before what the crash left is forgotten.
  if (failed.length === 0 && current()) {
    try {
      await keepNow(root)
      if (current()) await window.stemma.recovery.restored()
    } catch (error) {
      console.error('Could not keep the restored edits', error)
    }
  }
  if (!current()) return

  const names = (outcome: Outcome | 'failed'): string | null => {
    const paths = outcomes.get(outcome)
    return paths && paths.length > 0 ? paths.map(baseName).join(', ') : null
  }
  const restored = [...(outcomes.get('restored') ?? []), ...(outcomes.get('changed') ?? [])]
  const parts = [
    restored.length > 0 ? t('recovery.restoredNotice', { files: restored.map(baseName).join(', ') }) : null,
    names('changed') && t('recovery.changedNotice', { files: names('changed') as string }),
    names('recreated') && t('recovery.recreatedNotice', { files: names('recreated') as string }),
    names('failed') && t('recovery.failedNotice', { files: names('failed') as string })
  ].filter((part): part is string => !!part)
  if (parts.length > 0) notices.publish(parts.join(' '))
}
