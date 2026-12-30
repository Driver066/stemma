import { isImage } from '../../../shared/links'
import { isValidName, parentDir } from '../../../shared/paths'

/** Only relative references to local stylesheets and pictures, inside this workspace. */
export function previewAssetPath(from: string, reference: string, kind: 'style' | 'image'): string | null {
  const path = reference.trim().split(/[?#]/, 1)[0]
  if (!path || path.startsWith('/')) return null
  const folder = parentDir(from)
  const parts = folder ? folder.split('/') : []
  for (const segment of path.split('/')) {
    if (!segment || segment === '.') continue
    if (segment === '..') {
      if (!parts.pop()) return null
      continue
    }
    let name: string
    try {
      name = decodeURIComponent(segment)
    } catch {
      return null
    }
    // Also excludes schemes, hidden files, encoded separators and encoded dot segments.
    if (!isValidName(name)) return null
    parts.push(name)
  }
  const result = parts.join('/')
  return (kind === 'image' ? isImage(result) : /\.css$/i.test(result)) ? result : null
}

/** A stylesheet from disk is raw text, even when it contains HTML in a comment or a string. */
export function styleText(css: string): string {
  return css.replace(/<\/style/gi, (end) => '<\\/' + end.slice(2))
}
