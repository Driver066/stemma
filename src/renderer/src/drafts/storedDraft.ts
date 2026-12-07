import type { DraftId } from '../../../shared/drafts'
import { addSaver } from '../editor/registry'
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
  /** Writes what is not written yet. */
  flush(): Promise<void>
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
  /** Writes one after another, so that the file ends as last set. */
  let writing: Promise<void> = Promise.resolve()
  const listeners = new Set<() => void>()
  const notify = (): void => {
    for (const listener of [...listeners]) listener()
  }

  const write = (): Promise<void> => {
    timer = null
    const text = options.isEmpty(value) ? '' : options.serialize(value)
    writing = writing.then(() => window.stemma.drafts.write(id, text)).catch((error: unknown) => console.error(`Could not keep the ${id} draft:`, error))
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

  const flush = async (): Promise<void> => {
    if (timer !== null) {
      clearTimeout(timer)
      await write()
    } else await writing
  }
  addSaver(async () => {
    await flush()
    return []
  })

  const draft: StoredDraft<T> = {
    get: () => value,
    loaded: () => isLoaded,
    ready: () => loading,
    set(next) {
      isLoaded = true
      if (Object.is(next, value)) return
      value = next
      if (timer !== null) clearTimeout(timer)
      timer = setTimeout(() => void write(), WRITE_DELAY_MS)
      notify()
    },
    flush,
    isEmpty: () => options.isEmpty(value),
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    reset: () => draft.set(options.empty),
    toFile: () => options.toFile(value)
  }
  return draft
}
