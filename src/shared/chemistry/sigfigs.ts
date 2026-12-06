import { splitFrontMatter } from '../templates'

/**
 * Whether a note counts significant figures: its front matter says
 * `sigfigs: true`. Off unless a note asks for it, as most of physics and
 * mathematics does not round to measured figures; a chemistry template can
 * carry the property.
 */

export const SIGFIGS_PROPERTY = 'sigfigs'

/** How much of the start of a note to read for its front matter. */
export const FRONT_MATTER_READ = 20_000

export function countsSignificantFigures(note: string): boolean {
  if (!note.startsWith('---')) return false
  return splitFrontMatter(note).data?.[SIGFIGS_PROPERTY] === true
}

/**
 * The change to a note that turns counting significant figures on or off:
 * the property set in its front matter, which is made when there is none,
 * or taken out.
 */
export function sigfigsChange(note: string, on: boolean): { from: number; to: number; insert: string } {
  const { raw } = splitFrontMatter(note)
  const line = new RegExp(`^${SIGFIGS_PROPERTY}[ \\t]*:.*(?:\\r?\\n|$)`, 'm')
  if (!raw) {
    return on ? { from: 0, to: 0, insert: `---\n${SIGFIGS_PROPERTY}: true\n---\n` } : { from: 0, to: 0, insert: '' }
  }
  const existing = line.exec(raw)
  if (existing) {
    if (on) return { from: existing.index, to: existing.index + existing[0].length, insert: `${SIGFIGS_PROPERTY}: true\n` }
    // The last property gone, the empty front matter goes too.
    if (raw.replace(existing[0], '').replace(/^---\r?\n/, '').replace(/^---[ \t]*(?:\r?\n|$)/, '').trim() === '') {
      return { from: 0, to: raw.length, insert: '' }
    }
    return { from: existing.index, to: existing.index + existing[0].length, insert: '' }
  }
  if (!on) return { from: 0, to: 0, insert: '' }
  // Before the closing line.
  const at = raw.lastIndexOf('\n---') + 1
  return { from: at, to: at, insert: `${SIGFIGS_PROPERTY}: true\n` }
}
