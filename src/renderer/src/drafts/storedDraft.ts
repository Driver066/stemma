import { DRAFT_LABELS } from '../../../shared/drafts'
import type { DraftId } from '../../../shared/drafts'
import { addSaver } from '../editor/registry'
import { t } from '../i18n'
import type { Draft, DraftFile } from './types'

/**
 * A draft too large for the window's local storage, such as a structure or
 * a notebook with its pictures: kept as a file in the app's own folder by
 * the main process, written a moment after each change, and at once before
 * the window closes.
 */
export interface StoredDraft<T> extends Draft {
  /** What it holds, once read: `empty` until then. */
  get(): T
  /** Whether it has been read yet. */
  loaded(): boolean
  /** Resolves once it has been read. */
  ready(): Promise<void>
  set(value: T): void
  /** Writes what is not written yet, after what its page has yet to set. */
  flush(): Promise<void>
  /**
   * Lets the page set at once what it was about to set, such as a drawing
   * a moment old, before the draft is written for the window to close or
   * saved as a file. Returns the way to stop.
   */
  catchUpWith(setNow: () => Promise<void>): () => void
}

export interface StoredDraftOptions<T> {
  empty: T
  isEmpty(value: T): boolean
  /** Reads what was kept; a draft that cannot be read is taken as empty. */
  parse(text: string): T
  serialize(value: T): string
  toFile(value: T): DraftFile | Promise<DraftFile>
}

const WRITE_DELAY_MS = 400

export function storedDraft<T>(id: DraftId, options: StoredDraftOptions<T>): StoredDraft<T> {
  let value = options.empty
  let isLoaded = false
  let timer: ReturnType<typeof setTimeout> | null = null
  /** Counts the changes, and the last of them that is on disk: a write that failed is tried again. */
  let version = 0
  let written = 0
  /** Writes one after another, so that the file ends as last set. */
  let writing: Promise<void> = Promise.resolve()
  const listeners = new Set<() => void>()
  const notify = (): void => {
    for (const listener of [...listeners]) listener()
  }

  const write = (): Promise<void> => {
    timer = null
    const target = version
    const text = options.isEmpty(value) ? '' : options.serialize(value)
    writing = writing
      .then(() => window.stemma.drafts.write(id, text))
      .then(
        () => {
          written = Math.max(written, target)
        },
        (error: unknown) => console.error(`Could not keep the ${id} draft:`, error)
      )
    return writing
  }

  const loading = window.stemma.drafts
    .read(id)
    .then((text) => {
      // A change made before it was read wins over what was kept.
      if (!isLoaded && text) {
        try {
          value = options.parse(text)
        } catch (error) {
          console.error(`Could not read the ${id} draft:`, error)
        }
      }
    })
    .catch((error: unknown) => console.error(`Could not read the ${id} draft:`, error))
    .finally(() => {
      isLoaded = true
      notify()
    })

  // The scratchpad is the same in every window: what another window keeps shows here too,
  // unless this window has a change of its own still to write, which then wins.
  window.stemma.drafts.onChange((changed, text) => {
    if (changed !== id || timer !== null || written !== version) return
    try {
      value = text ? options.parse(text) : options.empty
    } catch (error) {
      console.error(`Could not read the ${id} draft:`, error)
      return
    }
    isLoaded = true
    notify()
  })

  let catchUp: (() => Promise<void>) | null = null

  /** Writes what is not written yet; false when the page could not give what it was about to set. */
  const save = async (): Promise<boolean> => {
    let caughtUp = true
    try {
      await catchUp?.()
    } catch (error) {
      console.error(`Could not keep the ${id} draft:`, error)
      caughtUp = false
    }
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
    await writing
    if (written !== version) await write()
    return caughtUp && written === version
  }
  const flush = async (): Promise<void> => {
    await save()
  }
  // Before the window closes; a draft that could not be written is named among the unsaved.
  addSaver(async () => ((await save()) ? [] : [`${t('drafts.title')}: ${t(DRAFT_LABELS[id])}`]))

  const draft: StoredDraft<T> = {
    get: () => value,
    loaded: () => isLoaded,
    ready: () => loading,
    set(next) {
      isLoaded = true
      if (Object.is(next, value)) return
      value = next
      version += 1
      if (timer !== null) clearTimeout(timer)
      timer = setTimeout(() => void write(), WRITE_DELAY_MS)
      notify()
    },
    flush,
    catchUpWith(setNow) {
      catchUp = setNow
      return () => {
        if (catchUp === setNow) catchUp = null
      }
    },
    isEmpty: () => options.isEmpty(value),
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    reset: () => draft.set(options.empty),
    toFile: async () => {
      await catchUp?.()
      return options.toFile(value)
    }
  }
  return draft
}
