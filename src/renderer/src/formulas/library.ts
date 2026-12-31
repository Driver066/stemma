import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Formula, FormulaPack } from '../../../shared/formulas/model'
import { indexFormulas } from '../../../shared/formulas/search'
import type { IndexedFormula } from '../../../shared/formulas/search'

/**
 * The formulas the library panel shows: the packs that come with the app,
 * and the `[!formula]` callouts in the notes of the open folder, which are
 * read again when notes change.
 */

const packs = import.meta.glob<FormulaPack | null>('../../../../formulas/*.yaml', {
  query: '?formula-pack',
  import: 'default',
  eager: true
})

export const PACKS: readonly FormulaPack[] = Object.entries(packs)
  .sort(([a], [b]) => a.localeCompare(b))
  .flatMap(([, pack]) => pack ? [pack] : [])

const packNames = new Map(PACKS.map((pack) => [pack.id, [pack.name.en, pack.name.zh]]))
const builtIn = PACKS.flatMap((pack) => pack.formulas)

export interface Library {
  /** The user's own formulas, then the packs' formulas. */
  index: readonly IndexedFormula[]
  own: readonly Formula[]
}

// Keep locale-sensitive pinyin collation in the renderer, once per window.
let builtInIndex: IndexedFormula[] | undefined
const empty: Library = { index: [], own: [] }
let library = empty
const listeners = new Set<() => void>()

function setOwn(own: Formula[]): void {
  if (!own.length && !library.own.length) return
  library = { index: [...indexFormulas(own), ...builtinEntries()], own }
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
      clearTimeout(scanTimer)
      scanning++
    }
  }
}

function builtinEntries(): IndexedFormula[] {
  return builtInIndex ??= indexFormulas(builtIn, packNames)
}

function getLibrary(): Library {
  if (library === empty) library = { index: builtinEntries(), own: [] }
  return library
}

const inactive = () => () => {}
const lastLibrary = () => library

/** The library, kept up to date while the component is shown. */
export function useLibrary(active: boolean): Library {
  // Defer the first scan until the library opens. Keep its search results
  // current after that, even while another panel covers the library: Enter
  // can insert a selected formula as soon as the user switches back.
  const [opened, setOpened] = useState(active)
  useEffect(() => {
    if (active) setOpened(true)
  }, [active])
  const ready = active || opened
  return useSyncExternalStore(ready ? subscribe : inactive, ready ? getLibrary : lastLibrary)
}

/** Forgets the formulas of the folder that was open before. */
export function resetOwnFormulas(): void {
  scanning++
  setOwn([])
  // The library may be showing, and the folder may be the same one again.
  if (watching) rescanOwnFormulas(0)
}
