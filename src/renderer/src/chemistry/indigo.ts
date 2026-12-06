import IndigoWorker from 'indigo-worker?worker'
import { workspaceFileUrl } from '../../../shared/api'
import { isBinaryStructure } from '../../../shared/links'
import { t } from '../i18n'
import { toBase64 } from './structureFiles'

/**
 * Indigo, the chemistry engine of the Ketcher editor, in a worker of its
 * own for pictures and conversions. It reads structure files (KET, MOL, RXN,
 * SDF, CDXML, CDX) and SMILES, and draws them as SVG for notes. Started the
 * first time it is needed.
 *
 * Not through Ketcher's engine: all of those share one worker, whose answers
 * go to the one made last, so the editors and the pictures would take each
 * other's.
 */

/** The worker's commands, as Ketcher's engine numbers them. */
const CONVERT = 1
const IMAGE = 10

interface Answer {
  type: number
  payload?: string
  hasError: boolean
  error?: string
}

let worker: Worker | null = null
let waiting: ((answer: Answer) => void) | null = null

function engine(): Worker {
  if (worker) return worker
  const started: Worker = new IndigoWorker()
  started.onmessage = (event: MessageEvent<Answer>) => {
    const answer = waiting
    waiting = null
    answer?.(event.data)
  }
  worker = started
  return started
}

let queue: Promise<unknown> = Promise.resolve()

/**
 * Asks the worker one thing at a time, as its answers say only what kind
 * they are. One never answered fails after a while, and the worker is
 * started again for the next.
 */
function ask(type: number, data: Record<string, unknown>): Promise<string> {
  const run = queue.then(
    () =>
      new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => {
          waiting = null
          worker?.terminate()
          worker = null
          reject(new Error(t('structure.timeout')))
        }, 20_000)
        waiting = (answer) => {
          clearTimeout(timer)
          if (answer.type !== type) reject(new Error(`Unexpected answer ${answer.type}`))
          else if (answer.hasError) reject(new Error(answer.error))
          else resolve(answer.payload ?? '')
        }
        engine().postMessage({ type, data })
      })
  )
  queue = run.catch(() => undefined)
  return run
}

const OPTIONS = {
  'aromaticity-model': 'generic',
  'aromatize-skip-superatoms': 'true',
  'ignore-stereochemistry-errors': 'true'
}

/** A structure file as Indigo and Ketcher take it: its text, or base64 for a binary CDX. */
export async function readStructureFile(path: string, version = 0): Promise<string> {
  if (isBinaryStructure(path)) {
    const response = await fetch(workspaceFileUrl(path, version || Date.now()))
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return toBase64(new Uint8Array(await response.arrayBuffer()))
  }
  return (await window.stemma.fs.read(path)).content
}

/** A structure in any format Indigo reads, as a molfile (or an RXN file for a reaction). */
export async function toMolfile(data: string): Promise<string> {
  return ask(CONVERT, { struct: data, format: 'molfile', options: OPTIONS })
}

function decodeBase64(base64: string): string {
  return new TextDecoder().decode(Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)))
}

/** The `<svg>` of a structure in any format Indigo reads; null when there is nothing drawn. */
export async function structureSvg(data: string): Promise<string | null> {
  if (data.trim() === '') return null
  const base64 = await ask(IMAGE, {
    struct: data,
    outputFormat: 'svg',
    options: {
      ...OPTIONS,
      'render-output-format': 'svg',
      'bond-length': '32',
      'bond-length-unit': 'px',
      'render-font-size': '12',
      'render-font-size-unit': 'px',
      'render-coloring': 'true'
    }
  })
  const svg = decodeBase64(base64)
  return /<(path|text|line|polygon|g)\b[^>]*>/.test(svg.replace(/<rect[^>]*>/g, '')) ? svg : null
}

const pictures = new Map<string, Promise<string | null>>()

/**
 * A picture of a structure as an address for an `<img>`, kept for the
 * same key: a file's path and version, or the SMILES itself.
 */
export function structurePicture(key: string, data: () => Promise<string>): Promise<string | null> {
  let picture = pictures.get(key)
  if (!picture) {
    picture = data()
      .then(structureSvg)
      .then((svg) => (svg === null ? null : `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`))
    // A failure is not kept: the next try may find the file mended.
    picture.catch(() => pictures.delete(key))
    pictures.set(key, picture)
    if (pictures.size > 200) pictures.delete(pictures.keys().next().value!)
  }
  return picture
}
