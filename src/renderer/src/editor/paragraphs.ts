import { ensureSyntaxTree, language } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import { plainHeading } from '../../../shared/outline'

export interface Paragraph {
  line: number
  from: number
  to: number
  text: string
  heading: boolean
  summary: string
  key: string
}

/** Keep punctuation and closing quotes. Avoid periods in initials, titles and decimal numbers. */
export function firstSentence(source: string): string {
  const text = plainHeading(source.replace(/\[\^[^\]]+\](?!:)/g, '').replace(/\s+/g, ' '))
  for (const match of text.matchAll(/[。！？!?]+[”’」』"')）]*|\.+[”’"')]*(?=\s|$)/gu)) {
    const prefix = text.slice(0, match.index + match[0].length)
    if (/(?:\b(?:Dr|Mr|Ms|Mrs|Prof|St|e\.g|i\.e|[A-Z])\.)$/i.test(prefix)) continue
    return prefix
  }
  return text
}

// Keep a short local anchor for a custom summary, never a second copy of the note.
function fingerprint(text: string): string {
  let n = 0
  for (let i = 0; i < text.length; i++) n = (Math.imul(n, 31) + text.charCodeAt(i)) | 0
  return text.length + '.' + n
}

export function paragraphsOf(state: EditorState): Paragraph[] {
  const doc = state.doc
  const tree = ensureSyntaxTree(state, doc.length, 100) ?? state.facet(language)?.parser.parse(doc.toString())
  const result: Paragraph[] = []
  const counts = new Map<string, number>()
  // Only top-level Markdown nodes. Never separate the lines of a table, list, quote or code fence.
  for (let block = tree?.topNode.firstChild; block; block = block.nextSibling) {
    if (block.name === 'FrontMatter') continue
    const start = doc.lineAt(block.from)
    const to = doc.lineAt(block.to).to
    if (start.from < (result.at(-1)?.to ?? 0)) continue
    const text = doc.sliceString(start.from, to)
    if (!text.trim()) continue
    const id = fingerprint(text)
    const ordinal = counts.get(id) ?? 0
    counts.set(id, ordinal + 1)
    const heading = /Heading\d$/.test(block.name)
    const clean = heading ? start.text.replace(/^#+\s+|\s+#+$/g, '') : text.replace(/^\s*(?:>\s*|[-+*]\s+|\d+\.\s+)/gm, '')
    const summary = firstSentence(clean) || start.text
    result.push({ line: start.number, from: start.from, to, text, heading, summary, key: id + '.' + ordinal })
  }
  return result
}

/** Insert before a gap in the original order. Noncontiguous selections keep their relative order. */
export function moveTo(order: number[], selected: Set<number>, gap: number): number[] {
  const keep = (id: number): boolean => !selected.has(id)
  return [...order.slice(0, gap).filter(keep), ...order.filter((id) => !keep(id)), ...order.slice(gap).filter(keep)]
}

/** Move each selected run one place, preserving the space between groups. */
export function stepOrder(order: number[], selected: Set<number>, direction: -1 | 1): number[] {
  const next = order.slice()
  if (direction === 1) next.reverse()
  for (let i = 1; i < next.length; i++) {
    if (selected.has(next[i]) && !selected.has(next[i - 1])) {
      const previous = next[i - 1]
      next[i - 1] = next[i]
      next[i] = previous
    }
  }
  return direction === 1 ? next.reverse() : next
}

/** Touch only changed slots. Preserve blank lines, front matter and the final newline. */
export function paragraphEdits(source: string, rows: Paragraph[], order: number[]) {
  const changes: { from: number; to: number; insert: string }[] = []
  rows.forEach(({ from, to }, index) => {
    if (order[index] !== index) changes.push({ from, to, insert: rows[order[index]].text })
    if (index && (order[index] !== index || order[index - 1] !== index - 1)) {
      const gap = source.slice(rows[index - 1].to, from)
      if (gap === '\n') {
        // Two paragraphs meeting at a former heading boundary must remain separate.
        changes.push({ from, to: from, insert: '\n' })
      }
    }
  })
  return changes.sort((a, b) => a.from - b.from || a.to - b.to)
}
