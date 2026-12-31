import { parentPort, workerData } from 'node:worker_threads'
import { loadDictionary } from './dictionaryData'

// Keep both the decompressed text and its index off the main event loop.
const dictionary = loadDictionary(workerData)
parentPort!.on('message', ({ id, word }: { id: number; word: string }) => {
  parentPort!.postMessage({ id, entry: dictionary.lookUp(word) })
})
