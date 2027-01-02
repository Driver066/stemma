import { useCallback, useEffect, useRef, useState } from 'react'
import { readAlternatives } from '../../../shared/studyCards'
import type { Library } from '../../../shared/studyCards'
import { t } from '../i18n'

// Keep a collection per workspace in the local profile. Structured cloning
// preserves FSRS dates. A revision check in the same transaction as each
// write prevents another window from silently replacing newer reviews.
let connection: Promise<IDBDatabase> | undefined
function open(): Promise<IDBDatabase> {
  if (!connection) connection = new Promise((resolve, reject) => {
    const request = indexedDB.open('stemma-study', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('libraries')
    request.onerror = () => { connection = undefined; reject(request.error) }
    request.onsuccess = () => resolve(request.result)
  })
  return connection
}

async function transaction(root: string, update?: Library): Promise<{ value: Library; applied: boolean }> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('libraries', update ? 'readwrite' : 'readonly')
    const store = tx.objectStore('libraries')
    const get = store.get(root)
    let result: Library
    let applied = false
    get.onsuccess = () => {
      const current: Library = get.result ?? {
        decks: [{ id: 'default', name: '', newLimit: 10 }], cards: [], revision: 0
      }
      for (const card of current.cards) card.alternatives = readAlternatives(card.alternatives)
      result = current
      if (!update || current.revision !== update.revision) return
      result = { ...update, revision: current.revision + 1 }
      store.put(result, root)
      applied = true
    }
    tx.oncomplete = () => resolve({ value: result, applied })
    tx.onabort = () => reject(tx.error)
  })
}

export function useLibrary(root: string) {
  const [data, setData] = useState<Library>()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const channel = useRef<BroadcastChannel | null>(null)
  const accept = (value: Library) => setData((old) => old && old.revision > value.revision ? old : value)
  const reload = useCallback(async () => {
    try {
      accept((await transaction(root)).value)
      setError('')
    } catch {
      setError(t('cards.storageError'))
    }
  }, [root])

  useEffect(() => {
    const sync = new BroadcastChannel('stemma-study')
    channel.current = sync
    sync.onmessage = (e) => { if (e.data === root) void reload() }
    void reload()
    return () => { sync.close(); channel.current = null }
  }, [root, reload])

  async function save(next: Library): Promise<boolean> {
    if (saving) return false
    setSaving(true)
    try {
      const { value, applied } = await transaction(root, next)
      accept(value)
      if (!applied) {
        setError(t('cards.changed'))
        return false
      }
      setError('')
      channel.current?.postMessage(root)
      return true
    } catch {
      setError(t('cards.storageError'))
      return false
    } finally {
      setSaving(false)
    }
  }
  return { data, saving, save, error, reload }
}
