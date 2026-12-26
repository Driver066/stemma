import { ensureSyntaxTree, language } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import { pairCenterTags, readCenterTag } from '../../../shared/centered'
import { paragraphPreview } from './paragraphPreview'
import type { ParagraphPreview } from './paragraphPreview'

export interface Paragraph extends ParagraphPreview {
  line: number
  from: number
  to: number
  text: string
  nodeName: string
  key: string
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
    result.push({
      line: start.number, from: start.from, to, text, nodeName: block.name, key: id + '.' + ordinal,
      ...paragraphPreview(doc, block)
    })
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

export type OrderIssue = 'frontMatter' | 'center' | 'boundary' | 'mergeLists'

/** Check the exact edit in memory, before it enters the undo history. Only a list merge is confirmable. */
export function orderIssue(
  state: EditorState, rows: Paragraph[], order: number[], changes: ReturnType<typeof paragraphEdits>
): OrderIssue | null {
  const tags = rows.flatMap((row, id) => {
    const tag = row.nodeName === 'CenterTag' && readCenterTag(row.text)
    return tag ? [{ id, tag, container: '' }] : []
  })
  if (tags.length) {
    const byId = new Map(tags.map((item) => [item.id, item]))
    const moved = order.flatMap((id) => byId.get(id) ?? [])
    const pairs = (items: typeof tags): string => pairCenterTags(items).map(([a, b]) => a.id + '-' + b.id).sort().join(',')
    if (pairs(tags) !== pairs(moved)) return 'center'
  }

  const doc = state.changes(changes).apply(state.doc)
  const tree = state.facet(language)?.parser.parse(doc.toString())
  if (!tree) return 'boundary'
  let index = 0
  let merged = false
  for (let block = tree.topNode.firstChild; block; block = block.nextSibling) {
    if (block.name === 'FrontMatter') {
      if (block.to > rows[0].from) return 'frontMatter'
      continue
    }
    const row = rows[order[index++]]
    if (!row || row.nodeName !== block.name) return 'boundary'
    const from = doc.lineAt(block.from).from
    const to = doc.lineAt(block.to).to
    let end = from + row.text.length
    if (end > to || doc.sliceString(from, end) !== row.text) return 'boundary'
    if (end === to) continue
    // Two lists with the same marker can become a single loose list despite a blank line.
    if (block.name !== 'BulletList' && block.name !== 'OrderedList') return 'boundary'
    while (end < to) {
      const next = rows[order[index++]]
      if (!next || next.nodeName !== block.name) return 'boundary'
      let line = doc.lineAt(end).number + 1
      while (line <= doc.lines && !doc.line(line).text.trim()) line++
      if (line > doc.lines) return 'boundary'
      const start = doc.line(line).from
      end = start + next.text.length
      if (end > to || doc.sliceString(start, end) !== next.text) return 'boundary'
      merged = true
    }
  }
  if (index !== rows.length) return 'boundary'
  return merged ? 'mergeLists' : null
}
