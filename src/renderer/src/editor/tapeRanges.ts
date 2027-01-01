import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { ChangeSpec, EditorState, Line } from '@codemirror/state'
import { IterMode } from '@lezer/common'
import type { Tree } from '@lezer/common'
import { HTML_STYLES } from '../../../shared/formatting'
import { readInlineTag } from '../../../shared/inlineHtml'
import { BACKGROUND_SPAN_OPEN, COLOR_SPAN_OPEN } from '../../../shared/textColors'
import { LINE_MARKS } from './formatting'

// Each end is an ordinary Obsidian comment. Existing exporters, word count
// and read-aloud skip the ends, leaving the original answer in place.
const OPEN = '%%tape%%'
const CLOSE = '%%/tape%%'

interface Span { from: number; to: number }
export interface Pair extends Span {
  start: number
  end: number
}

const styles = new Set(['StrongEmphasis', 'Emphasis', 'Strikethrough', 'Highlight'])
const containers = new Set(['Document', 'Paragraph', 'Blockquote', 'BulletList', 'OrderedList', 'ListItem', 'Task'])
const tags = new Set<string>(HTML_STYLES.map(([, name]) => name))

/** Work in source positions, never in the rendered text, which may have
 * folded markers, nested styles and widgets. Only pair marks on one line. */
export function lineTools(state: EditorState, line: Line, tree: Tree = syntaxTree(state)) {
  const tapes: Pair[] = [], formats: Pair[] = [], skip: Span[] = []
  const stack: (Span & { name: string; removable: boolean })[] = []
  let open: number | undefined
  tree.iterate({
    from: line.from, to: line.to, mode: IterMode.IgnoreMounts,
    enter(ref) {
      const { name, from, to } = ref
      if (to <= line.from || from >= line.to) return false
      if (containers.has(name) || /^(ATX|Setext)Heading\d$/.test(name)) return
      if (styles.has(name)) {
        const { firstChild, lastChild } = ref.node
        if (from >= line.from && to <= line.to && firstChild && lastChild && firstChild.to < lastChild.from) {
          formats.push({ from, start: firstChild.to, end: lastChild.from, to })
        }
        return
      }
      // Leave syntax, URLs, code, math, tables and other non-prose nodes intact.
      skip.push({ from, to })
      if (name === 'PercentComment') {
        const text = state.sliceDoc(from, to)
        if (text === OPEN) open = from
        if (text === CLOSE && open !== undefined) {
          if (open + OPEN.length < from) {
            tapes.push({ from: open, start: open + OPEN.length, end: from, to })
          }
          open = undefined
        }
      } else if (name === 'HTMLTag') {
        const text = state.sliceDoc(from, to)
        const tag = readInlineTag(text)
        if (!tag || (!tags.has(tag.name) && tag.name !== 'span')) return false
        if (!tag.closing) {
          // A span may carry a link target or other attributes that aren't formatting.
          const removable = tag.name === 'span'
            ? COLOR_SPAN_OPEN.test(text) || BACKGROUND_SPAN_OPEN.test(text)
            : !tag.attributes
          stack.push({ from, to, name: tag.name, removable })
        } else if (stack.at(-1)?.name === tag.name) {
          const first = stack.pop()!
          if (first.removable && first.to < from) formats.push({ from: first.from, start: first.to, end: from, to })
        }
      }
      return false
    }
  })
  return { tapes, formats, skip }
}

/** The visible runs a text drag can cover. Split at block boundaries and
 * syntax rather than inserting an endpoint in a Markdown delimiter. */
export function tapeTargets(state: EditorState, anchor: number, head: number): Span[] {
  const from = Math.min(anchor, head), to = Math.max(anchor, head)
  const result: Span[] = []
  if (from === to || state.readOnly) return result
  const last = state.doc.lineAt(to)
  const tree = ensureSyntaxTree(state, last.to, 50)
  if (!tree) return result
  for (let i = state.doc.lineAt(from).number; i <= last.number; i++) {
    const line = state.doc.line(i)
    const { skip, tapes } = lineTools(state, line, tree)
    let at = Math.max(from, line.from + (LINE_MARKS.exec(line.text)?.[0].length ?? 0))
    const end = Math.min(to, line.to)
    const take = (until: number): void => {
      if (until <= at) return
      const raw = state.sliceDoc(at, until)
      const text = raw.trim()
      if (!text) return
      const start = at + raw.indexOf(text)
      const finish = start + text.length
      // Don't form a new comment delimiter with a literal percent sign
      // or escape the opener with a trailing backslash.
      if (/[\\%]/.test(state.sliceDoc(Math.max(line.from, start - 1), start)) || /[\\%]$/.test(text)) return
      result.push({ from: start, to: finish })
    }
    for (const part of [...skip, ...tapes].sort((a, b) => a.from - b.from)) {
      if (part.from >= end) break
      take(part.from)
      at = Math.max(at, part.to)
    }
    take(end)
  }
  return result
}

export function addTape(targets: readonly Span[]): ChangeSpec {
  return targets.flatMap(({ from, to }) => [{ from, insert: OPEN }, { from: to, insert: CLOSE }])
}

/** Remove each pair of ends exactly once, preserving even nested contents. */
export function erasePairs(pairs: Iterable<Pair>): ChangeSpec {
  return [...pairs].flatMap(({ from, start, end, to }) => [{ from, to: start }, { from: end, to }])
}
