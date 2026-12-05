import { useSyncExternalStore } from 'react'
import type { Formula, FormulaPack } from '../../../shared/formulas/model'
import { parsePack } from '../../../shared/formulas/pack'
import { indexFormulas } from '../../../shared/formulas/search'
import type { IndexedFormula } from '../../../shared/formulas/search'

/**
 * The formulas the library panel shows: the packs that come with the app,
 * and the `[!formula]` callouts in the notes of the open folder, which are
 * read again when notes change.
 */

const sources = import.meta.glob('../../../../formulas/*.yaml', {
  query: '?raw',
  import: 'default',
  eager: true
}) as Record<string, string>

function loadPacks(): FormulaPack[] {
  const packs: FormulaPack[] = []
  for (const [file, source] of Object.entries(sources).sort(([a], [b]) => a.localeCompare(b))) {
    try {
      packs.push(parsePack(source, file.slice(file.lastIndexOf('/') + 1)))
    } catch (error) {
      // The tests read every pack, so this only happens while one is being written.
      console.error(error)
    }
  }
  return packs
}

export const PACKS: readonly FormulaPack[] = loadPacks()

const packNames = new Map(PACKS.map((pack) => [pack.id, [pack.name.en, pack.name.zh]]))
const builtIn = PACKS.flatMap((pack) => pack.formulas)

export interface Library {
  /** The user's own formulas, then the packs' formulas. */
  index: readonly IndexedFormula[]
  own: readonly Formula[]
}

let library: Library = { index: indexFormulas(builtIn, packNames), own: [] }
const listeners = new Set<() => void>()

function setOwn(own: Formula[]): void {
  library = { index: [...indexFormulas(own), ...indexFormulas(builtIn, packNames)], own }
  for (const listener of [...listeners]) listener()
}

let scanTimer: ReturnType<typeof setTimeout> | undefined
let scanning = 0

/** Reads the user's formulas from the notes again, soon. */
export function rescanOwnFormulas(delayMs = 400): void {
  clearTimeout(scanTimer)
  scanTimer = setTimeout(() => {
    const run = ++scanning
    window.stemma.formulas
      .scan()
      .then((own) => {
        if (run === scanning) setOwn(own)
      })
      .catch(() => undefined)
  }, delayMs)
}

let watching: (() => void) | null = null

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (!watching) {
    rescanOwnFormulas(0)
    watching = window.stemma.onFilesChanged((paths) => {
      if (paths.some((path) => path === '' || /\.(md|markdown)$/i.test(path) || !path.includes('.'))) {
        rescanOwnFormulas()
      }
    })
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && watching) {
      watching()
      watching = null
    }
  }
}

function getLibrary(): Library {
  return library
}

/** The library, kept up to date while the component is shown. */
export function useLibrary(): Library {
  return useSyncExternalStore(subscribe, getLibrary)
}

/** Forgets the formulas of the folder that was open before. */
export function resetOwnFormulas(): void {
  scanning++
  setOwn([])
  // The library may be showing, and the folder may be the same one again.
  if (watching) rescanOwnFormulas(0)
}
