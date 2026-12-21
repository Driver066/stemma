import IndigoWorker from 'indigo-worker?worker'
import { workspaceFileUrl } from '../../../shared/api'
import { drawElectrons, ketStructure, pictureMarker, placeAtoms, withMarker } from '../../../shared/chemistry/electronPicture'
import { hasElectrons, splitCdx, splitElectrons } from '../../../shared/chemistry/electrons'
import type { Electrons } from '../../../shared/chemistry/electrons'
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

/** A structure in any format Indigo reads, as KET. */
export async function toKet(data: string): Promise<string> {
  return ask(CONVERT, { struct: data, format: 'ket', options: OPTIONS })
}

/**
 * The `<svg>` of a structure file's text, with the lone pairs, charges and
 * curved arrows kept in it drawn on; null when there is nothing drawn.
 */
export async function structureFileSvg(path: string, text: string): Promise<string | null> {
  const { structure, electrons } = /\.cdx$/i.test(path) ? splitCdx(text) : isBinaryStructure(path) ? { structure: text, electrons: null } : splitElectrons(path, text)
  if (!hasElectrons(electrons)) return structureSvg(structure)
  return withElectronsSvg(/\.ket$/i.test(path) ? structure : await toKet(structure), electrons)
}

async function withElectronsSvg(ketText: string, electrons: Electrons): Promise<string | null> {
  const ket = JSON.parse(ketText) as Record<string, unknown>
  const structure = ketStructure(ket)
  if (structure.atoms.length === 0) return structureSvg(ketText)
  const { atoms, bond } = placeAtoms(electrons, structure)
  // Among the atoms, so that it changes nothing of the picture's size.
  const marker = pictureMarker(structure)
  const svg = await structureSvg(JSON.stringify(withMarker(ket, marker)))
  if (svg === null) return null
  // If the marker cannot be located, never show it on the first atom.
  return drawElectrons(svg, marker, atoms, bond, electrons) ?? structureSvg(ketText)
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
 * same key: a file's path and version, or the SMILES itself. With the
 * file's path, what the file keeps besides the structure is drawn too.
 */
export function structurePicture(key: string, data: () => Promise<string>, path?: string): Promise<string | null> {
  let picture = pictures.get(key)
  if (!picture) {
    picture = data()
      .then((text) => (path === undefined ? structureSvg(text) : structureFileSvg(path, text)))
      .then((svg) => (svg === null ? null : `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`))
    // A failure is not kept: the next try may find the file mended.
    picture.catch(() => pictures.delete(key))
    pictures.set(key, picture)
    if (pictures.size > 200) pictures.delete(pictures.keys().next().value!)
  }
  return picture
}
