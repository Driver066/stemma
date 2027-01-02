import { parentPort, workerData } from 'node:worker_threads'
import { readAnki } from './anki'

parentPort!.postMessage(readAnki(workerData))
