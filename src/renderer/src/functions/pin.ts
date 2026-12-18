import { useEffect, useState } from 'react'
import type { FileFunctions } from '../../../shared/api'
import { functionSourceOf, functionsOf } from '../../../shared/functions'
import { isSameOrInside, pathAfterMove } from '../../../shared/paths'
import { diskChanges, moves } from '../fileOps'

/** A pin names a workspace file, even when its tab is replaced by a note. */
export function useFunctionPin() {
  const [pinned, setPinned] = useState<string | null>(null)
  useEffect(() => {
    if (pinned === null) return
    const stopMoves = moves.subscribe(({ from, to }) => {
      const moved = pathAfterMove(pinned, from, to)
      if (moved !== null) setPinned(functionSourceOf(moved) === null ? null : moved)
    })
    const stopChanges = diskChanges.subscribe((paths) => {
      if (!paths.some((path) => path === '' || isSameOrInside(pinned, path))) return
      void window.stemma.fs.mtime(pinned).then(
        (time) => {
          if (time === null) setPinned((now) => (now === pinned ? null : now))
        },
        () => undefined
      )
    })
    return () => {
      stopMoves()
      stopChanges()
    }
  }, [pinned])
  return { pinned, setPinned }
}

/** Read just the pinned file when it has no editor, without scanning the folder. */
export function useSavedFunctions(path: string | null) {
  const [saved, setSaved] = useState<FileFunctions | { path: string; error: true } | null>(null)
  useEffect(() => {
    setSaved(null)
    if (path === null) return
    let version = 0
    const read = (): void => {
      const run = ++version
      void window.stemma.fs.read(path).then(
        ({ content }) => {
          if (run === version) setSaved({ path, functions: functionsOf(path, content) })
        },
        () => {
          if (run === version) setSaved({ path, error: true })
        }
      )
    }
    read()
    const stop = diskChanges.subscribe((paths) => {
      if (paths.some((changed) => changed === '' || isSameOrInside(path, changed))) read()
    })
    return () => {
      version++
      stop()
    }
  }, [path])
  return saved?.path === path ? saved : null
}
