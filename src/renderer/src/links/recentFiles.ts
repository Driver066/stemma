/**
 * The files opened lately in the workspace, newest first, which the search
 * box lists before anything is typed. Kept for each workspace folder in the
 * page's local storage, so that they last from one start to the next.
 */

const LIMIT = 30
let root: string | null = null
let recent: string[] = []

const key = (folder: string): string => `stemma.recent:${folder}`

/** Starts the list of a workspace folder, as it was left. */
export function openRecentList(folder: string | null): void {
  if (folder === root) return
  root = folder
  try {
    const stored: unknown = folder ? JSON.parse(localStorage.getItem(key(folder)) ?? '[]') : []
    recent = Array.isArray(stored) ? stored.filter((item): item is string => typeof item === 'string') : []
  } catch {
    recent = []
  }
}

/** Puts `path` first in the list. */
export function noteOpened(path: string | null): void {
  if (!path || !root) return
  recent = [path, ...recent.filter((item) => item !== path)].slice(0, LIMIT)
  try {
    localStorage.setItem(key(root), JSON.stringify(recent))
  } catch {
    // Storage full or unavailable: the list lasts until the app quits.
  }
}

export function recentFiles(): readonly string[] {
  return recent
}
