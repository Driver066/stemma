import { useEffect, useState } from 'react'
import type { FileFunctions } from '../../../shared/api'
import { functionSourceOf } from '../../../shared/functions'

/**
 * The functions of the open folder, for the function list. They are read
 * in the background, and again a moment after a code file changes, while
 * the list is shown.
 */

let files: FileFunctions[] = []
let loaded = false
const listeners = new Set<() => void>()
let scanTimer: ReturnType<typeof setTimeout> | undefined
let scanning = 0
let watching: (() => void) | null = null

function publish(next: FileFunctions[]): void {
  files = next
  loaded = true
  for (const listener of [...listeners]) listener()
}

/** Reads the functions of the folder again, soon. */
export function rescanFunctions(delayMs = 300): void {
  clearTimeout(scanTimer)
  scanTimer = setTimeout(() => {
    const run = ++scanning
    window.stemma.functions
      .scan()
      .then((found) => {
        if (run === scanning) publish(found)
      })
      .catch(() => undefined)
  }, delayMs)
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (!watching) {
    rescanFunctions(0)
    watching = window.stemma.onFilesChanged((paths) => {
      // '' and paths without an extension may be folders, which can hold code.
      if (paths.some((path) => path === '' || functionSourceOf(path) !== null || !/\.[^/]+$/.test(path))) rescanFunctions()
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

/** The functions of the folder while `active`, and whether they have been read once. */
export function useFolderFunctions(active: boolean): { files: readonly FileFunctions[]; loaded: boolean } {
  const [, setVersion] = useState(0)
  useEffect(() => {
    if (!active) return
    return subscribe(() => setVersion((version) => version + 1))
  }, [active])
  return { files, loaded }
}

/** Forgets the functions of the folder that was open before. */
export function resetFunctions(): void {
  scanning++
  files = []
  loaded = false
  for (const listener of [...listeners]) listener()
  if (watching) rescanFunctions(0)
}
