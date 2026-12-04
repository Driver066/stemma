/**
 * Helpers for workspace-relative paths. These paths always use forward
 * slashes, and '' is the workspace root.
 */

export function baseName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

export function parentDir(path: string): string {
  const slash = path.lastIndexOf('/')
  return slash < 0 ? '' : path.slice(0, slash)
}

export function joinPath(dir: string, name: string): string {
  return dir ? `${dir}/${name}` : name
}

/** Splits a file name into the part before the last dot and the extension with its dot. */
export function splitExtension(name: string): { stem: string; extension: string } {
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return { stem: name, extension: '' }
  return { stem: name.slice(0, dot), extension: name.slice(dot) }
}

/** True if `path` is `ancestor` itself or lies inside it. */
export function isSameOrInside(path: string, ancestor: string): boolean {
  return path === ancestor || path.startsWith(`${ancestor}/`)
}

/**
 * Where `path` ends up after `from` was renamed or moved to `to`. Returns
 * null if `path` is not affected.
 */
export function pathAfterMove(path: string, from: string, to: string): string | null {
  if (!isSameOrInside(path, from)) return null
  return to + path.slice(from.length)
}

/**
 * Checks a name for a new or renamed file or folder. Hidden names are refused
 * because the file tree does not show them.
 */
export function isValidName(name: string): boolean {
  if (name.length === 0 || name.length > 255) return false
  if (name !== name.trim()) return false
  if (name.startsWith('.')) return false
  return !/[/\\:\u0000-\u001f]/.test(name)
}
