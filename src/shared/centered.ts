/**
 * Centered blocks in a note. Markdown has no way to center, so a note does
 * it as GitHub and HTML do, with a tag on a line of its own before and
 * after what is centered:
 *
 * ```
 * <div align="center">
 *
 * ![[picture.png]]
 *
 * </div>
 * ```
 *
 * The blank lines are what CommonMark needs for the Markdown between to be
 * read as Markdown, and the menu writes them; Stemma reads the lines
 * between as Markdown with or without them. `<p align="center">`,
 * `<div style="text-align: center">` and `<center>` are read too, each
 * closed by its own closing tag. Nothing else of HTML is applied.
 */

export interface CenterTag {
  closing: boolean
  /** The tag's name in lower case: div, p or center. */
  name: string
}

const OPEN =
  /^<(div|p)\s+(?:align\s*=\s*(?:"center"|'center'|center)|style\s*=\s*(?:"\s*text-align\s*:\s*center\s*;?\s*"|'\s*text-align\s*:\s*center\s*;?\s*'))\s*>$/i
const OPEN_CENTER = /^<(center)>$/i
const CLOSE = /^<\/(div|p|center)\s*>$/i

/** The tag a line is, with the marks of quotes already taken off; null for any other line. */
export function readCenterTag(line: string): CenterTag | null {
  const text = line.trim()
  if (!text.startsWith('<')) return null
  const close = CLOSE.exec(text)
  if (close) return { closing: true, name: close[1].toLowerCase() }
  const open = OPEN.exec(text) ?? OPEN_CENTER.exec(text)
  return open ? { closing: false, name: open[1].toLowerCase() } : null
}

/** What the menus write to start and end a centered block. */
export const CENTER_OPEN_TAG = '<div align="center">'
export const CENTER_CLOSE_TAG = '</div>'

/**
 * Pairs the tags of centered blocks, in the order they are written. Each
 * tag comes with its container, such as a quote, as a key: a pair is in one
 * container, and an opening tag is closed by the next closing tag of its
 * name there, so `</div>` closes `<div align="center">`. A tag without its
 * other half centers nothing.
 */
export function pairCenterTags<T extends { tag: CenterTag; container: string }>(tags: T[]): [T, T][] {
  const open = new Map<string, T[]>()
  const pairs: [T, T][] = []
  for (const item of tags) {
    const stack = open.get(item.container) ?? []
    open.set(item.container, stack)
    if (!item.tag.closing) {
      stack.push(item)
      continue
    }
    // The closest opening tag of the same name; others inside it are left without a pair.
    for (let index = stack.length - 1; index >= 0; index--) {
      if (stack[index].tag.name === item.tag.name) {
        pairs.push([stack[index], item])
        stack.length = index
        break
      }
    }
  }
  return pairs.sort((a, b) => tags.indexOf(a[0]) - tags.indexOf(b[0]))
}
