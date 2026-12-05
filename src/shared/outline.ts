import { headingsOf } from './links'
import type { Heading } from './links'

/**
 * The outline of a document: its headings, in order, with their level and
 * line. Notes give their `#` headings; LaTeX gives its sectioning commands.
 */

export type { Heading }

const TEX_LEVELS: Record<string, number> = {
  part: 1,
  chapter: 2,
  section: 3,
  subsection: 4,
  subsubsection: 5,
  paragraph: 6
}

/** The sectioning commands of a LaTeX file, outside comments, as headings. */
export function texHeadings(text: string): Heading[] {
  const headings: Heading[] = []
  const lines = text.split('\n')
  const used = new Set<number>()
  lines.forEach((raw, index) => {
    // What follows an unescaped % is a comment.
    const line = raw.replace(/(^|[^\\])%.*$/, '$1')
    const pattern = /\\(part|chapter|section|subsection|subsubsection|paragraph)\*?\s*(?:\[[^\]]*\]\s*)?\{/g
    for (let match = pattern.exec(line); match; match = pattern.exec(line)) {
      const start = match.index + match[0].length
      let depth = 1
      let end = start
      while (end < line.length && depth > 0) {
        if (line[end] === '\\') end++
        else if (line[end] === '{') depth++
        else if (line[end] === '}') depth--
        end++
      }
      const title = line.slice(start, depth === 0 ? end - 1 : end).trim()
      if (title !== '') {
        headings.push({ level: TEX_LEVELS[match[1]], text: title, line: index + 1 })
        used.add(TEX_LEVELS[match[1]])
      }
    }
  })
  // A document without parts and chapters starts its outline at its sections.
  const top = Math.min(...used)
  return headings.map((heading) => ({ ...heading, level: heading.level - top + 1 }))
}

/** A heading's text as it reads: without Markdown's marks around words and links. */
export function plainHeading(text: string): string {
  return text
    .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2')
    .replace(/\[\[([^\]]*)\]\]/g, (_, target: string) => target.replace(/#/g, ' › '))
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|==|~~)(.+?)\1/g, '$2')
    .replace(/(^|[^\\*])\*(?!\s)([^*]+?)\*/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+\^[\w-]+$/, '')
    .trim()
}

/** The outline of a file, by its kind; empty for kinds that have none. */
export function outlineOf(path: string, text: string): Heading[] {
  if (/\.(md|markdown)$/i.test(path)) {
    // Front matter is not part of the text.
    const front = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
    const skipped = front ? front[0].split('\n').length - 1 : 0
    const body = front ? '\n'.repeat(skipped) + text.slice(front[0].length) : text
    return headingsOf(body).map((heading) => ({ ...heading, text: plainHeading(heading.text) }))
  }
  if (/\.tex$/i.test(path)) return texHeadings(text)
  return []
}
