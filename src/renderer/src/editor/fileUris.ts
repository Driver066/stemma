/** A `file:` URI for an absolute path, on any system. */
export function fileUri(absolute: string): string {
  const slashed = absolute.replace(/\\/g, '/')
  const parts = (slashed.startsWith('/') ? slashed : '/' + slashed).split('/').map((part) =>
    // A drive letter keeps its colon, as editors write it.
    /^[A-Za-z]:$/.test(part) ? part : encodeURIComponent(part)
  )
  return 'file://' + parts.join('/')
}

/**
 * Whether two `file:` URIs name the same file. A server may write one back
 * otherwise than it was sent: pyright gives `file:///D:/a` as `file:///d%3A/a`.
 * A Windows path, one with a drive letter, is compared without case.
 */
export function sameFile(a: string, b: string, root?: string | null, realRoot?: string): boolean {
  if (a === b) return true
  const first = uriKey(a)
  const second = uriKey(b)
  if (first === second) return true
  if (!root || !realRoot) return false
  // JDT LS reports diagnostics and edits under the canonical workspace
  // path, even when the editor opened a symlink to that directory.
  const prefix = (dir: string) => uriKey(fileUri(dir.replace(/[\\/]+$/, '') + '/'))
  const opened = prefix(root)
  const actual = prefix(realRoot)
  const canonical = (key: string) => key.startsWith(opened) ? actual + key.slice(opened.length) : key
  return canonical(first) === canonical(second)
}

function uriKey(uri: string): string {
  let decoded = uri
  try {
    decoded = decodeURIComponent(uri)
  } catch {
    // Kept as it came.
  }
  return /^file:\/\/\/[A-Za-z]:/.test(decoded) ? decoded.toLowerCase() : decoded
}
