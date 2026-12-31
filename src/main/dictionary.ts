import { join } from 'node:path'
import type { Worker } from 'node:worker_threads'
import { app } from 'electron'
import createWorker from './dictionaryWorker?nodeWorker'
import type { Entry, Wordnet } from '../shared/dictionary/wordnet'
import { loadDictionary } from './dictionaryData'

let worker: Worker | null = null
let nextId = 0
const pending = new Map<number, { word: string; resolve(entry: Entry | null): void }>()
let fallback: Wordnet | undefined

function files() {
  return { built: join(__dirname, 'wordnet.txt.gz'), dict: join(app.getAppPath(), 'node_modules/wordnet-db/dict') }
}

// Keep the original lookup available if a host cannot start a worker.
function localLookup(word: string): Entry | null {
  try {
    fallback ??= loadDictionary(files())
    return fallback.lookUp(word)
  } catch (error) {
    console.error('The dictionary could not be read:', error)
    return null
  }
}

function start(): Worker {
  const current = createWorker({ workerData: files() })
  current.on('message', ({ id, entry }: { id: number; entry: Entry | null }) => {
    pending.get(id)?.resolve(entry)
    pending.delete(id)
  })
  current.on('error', (error) => console.error('Dictionary worker failed:', error))
  current.once('exit', () => {
    if (current !== worker) return
    worker = null
    for (const { word, resolve } of pending.values()) resolve(localLookup(word))
    pending.clear()
  })
  return current
}

/** Concurrent requests share a single lazy load and only transfer the requested senses. */
export function lookUpWord(given: string): Promise<Entry | null> {
  const word = given.slice(0, 100)
  if (fallback) return Promise.resolve(localLookup(word))
  return new Promise((resolve) => {
    const id = ++nextId
    try {
      worker ??= start()
      pending.set(id, { word, resolve })
      worker.postMessage({ id, word })
    } catch {
      pending.delete(id)
      resolve(localLookup(word))
    }
  })
}

export function stopDictionary(): void {
  const current = worker
  worker = null
  for (const { resolve } of pending.values()) resolve(null)
  pending.clear()
  void current?.terminate()
}
