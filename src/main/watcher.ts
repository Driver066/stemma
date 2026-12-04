import { watch } from 'node:fs'
import type { FSWatcher } from 'node:fs'
import path from 'node:path'
import { isHiddenPath } from './workspace'

/** Changes are collected for this long and reported together. */
const DEBOUNCE_MS = 120

/**
 * Watches a workspace folder and everything below it. The listener gets the
 * changed paths, relative to the workspace and with forward slashes; '' means
 * that anything may have changed. Returns a function that stops watching.
 */
export function watchWorkspace(root: string, onChange: (paths: string[]) => void): () => void {
  let watcher: FSWatcher | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const pending = new Set<string>()

  const report = (relPath: string): void => {
    pending.add(relPath)
    clearTimeout(timer)
    timer = setTimeout(() => {
      const paths = [...pending]
      pending.clear()
      onChange(paths)
    }, DEBOUNCE_MS)
  }

  try {
    watcher = watch(root, { recursive: true }, (_event, filename) => {
      if (filename === null) {
        report('')
        return
      }
      const relPath = filename.split(path.sep).join('/')
      if (!isHiddenPath(relPath)) report(relPath)
    })
    // For example when the folder itself is removed. The tree's refresh
    // button still works without the watcher.
    watcher.on('error', () => watcher?.close())
  } catch {
    // Watching is a convenience; the app works without it.
  }

  return () => {
    clearTimeout(timer)
    watcher?.close()
  }
}
