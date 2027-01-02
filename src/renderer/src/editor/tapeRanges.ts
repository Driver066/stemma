import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { ChangeSpec, EditorState, Line } from '@codemirror/state'
import { IterMode } from '@lezer/common'
import type { Tree } from '@lezer/common'
import { inlineContainers, inlineMarks } from './inlineStyles'
import type { Pair } from './inlineStyles'
import { LINE_MARKS } from './formatting'

// Each end is an ordinary Obsidian comment. Existing exporters, word count
// and read-aloud skip the ends, leaving the original answer in place.
const OPEN = '%%tape%%'
const CLOSE = '%%/tape%%'

interface Span { from: number; to: number }

/** Work in source positions, never in the rendered text, which may have
 * folded markers, nested styles and widgets. Only pair marks on one line. */
export function lineTools(state: EditorState, line: Line, tree: Tree = syntaxTree(state)) {
  const tapes: Pair[] = [], skip: Span[] = []
  let open: number | undefined
  tree.iterate({
    from: line.from, to: line.to, mode: IterMode.IgnoreMounts,
    enter(ref) {
      const { name, from, to } = ref
      if (to <= line.from || from >= line.to) return false
      if (inlineContainers.has(name) || inlineMarks.has(name) || /^(ATX|Setext)Heading\d$/.test(name)) return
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
      }
      return false
    }
  })
  return { tapes, skip }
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
