import { baseName } from './paths'

/**
 * Picks the files that match what was typed in the search field, best first.
 *
 * The query is split at spaces and every part has to match. A part matches
 * if the path contains it, or if its characters appear in the file name in
 * the same order ("hw3" finds "homework-3.md"). Matches in the file name
 * count for more than matches in the folders above it.
 */
export function rankFiles(paths: readonly string[], query: string, limit = 20): string[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return paths.slice(0, limit)

  const scored: { path: string; score: number }[] = []
  for (const path of paths) {
    const lowerPath = path.toLowerCase()
    const name = baseName(lowerPath)
    let score = 0
    for (const term of terms) {
      const part = scoreTerm(lowerPath, name, term)
      if (part === 0) {
        score = 0
        break
      }
      score += part
    }
    if (score > 0) scored.push({ path, score })
  }
  return scored
    .sort(
      (a, b) =>
        b.score - a.score || a.path.length - b.path.length || (a.path < b.path ? -1 : 1)
    )
    .slice(0, limit)
    .map((entry) => entry.path)
}

function scoreTerm(path: string, name: string, term: string): number {
  if (name === term) return 100
  // "notes.md" typed as "notes".
  if (name.startsWith(`${term}.`)) return 95
  if (name.startsWith(term)) return 80
  if (name.includes(term)) return 60
  if (path.includes(term)) return 40
  // Only in the name: across a whole path nearly any few letters appear in order.
  if (inOrder(name, term)) return 20
  return 0
}

/** True if the characters of `term` appear in `text` in the same order. */
function inOrder(text: string, term: string): boolean {
  let position = 0
  for (const character of term) {
    position = text.indexOf(character, position)
    if (position === -1) return false
    position += character.length
  }
  return true
}
