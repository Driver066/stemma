import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import type { SyntaxNode } from '@lezer/common'
import type { MathItem } from '../../../shared/check/steps'

/**
 * The math of a note as the step check reads it: each formula with the
 * section it is in, whether it is in a Given callout, and whether it is
 * marked to be left alone.
 */

/** The kind a quote's first line names, as `given` in `> [!given]`, or null. */
export function calloutKindOf(line: string): string | null {
  const match = /^[ \t]*>[ \t]?\[!([^\]|]+)/.exec(line)
  return match ? match[1].trim().toLowerCase() : null
}

/** Written after a formula in a line, or on the line before a block formula, it leaves the math unchecked. */
export const IGNORE_MARK = '%%nocheck%%'

/** The class of the step check's marks, for telling them from others. */
export const STEP_MARK = 'cm-step-mark'

export const HEADING = /^(ATXHeading\d|SetextHeading\d)$/
const CODE = new Set(['FencedCode', 'CodeBlock', 'InlineCode', 'HTMLBlock', 'CommentBlock'])

/** The heading level of a heading node. */
function levelOf(name: string): number {
  return Number(name.slice(-1))
}

/** The quote marks at the start of a line, as `> ` or `> > `. */
export function quotePrefix(text: string): string {
  return /^[ \t]*(?:>[ \t]?)*/.exec(text)?.[0] ?? ''
}

/** The math of a note, in order, with the section and callout each piece is in. */
export function mathItems(state: EditorState): MathItem[] {
  const { doc } = state
  const tree = ensureSyntaxTree(state, doc.length, 500) ?? syntaxTree(state)
  const items: MathItem[] = []
  /** The sections of the headings above, by level. */
  const open: { level: number; section: number }[] = []
  let section = 0
  /** The ranges of `[!given]` callouts. */
  const given: { from: number; to: number }[] = []
  tree.iterate({
    enter(ref) {
      if (CODE.has(ref.name)) return false
      if (HEADING.test(ref.name)) {
        const level = levelOf(ref.name)
        while (open.length > 0 && open[open.length - 1].level >= level) open.pop()
        section++
        open.push({ level, section })
        return false
      }
      if (ref.name === 'Blockquote') {
        const line = doc.lineAt(ref.from)
        if (calloutKindOf(line.text.slice(ref.from - line.from)) === 'given') given.push({ from: ref.from, to: ref.to })
        return undefined
      }
      if (ref.name !== 'InlineMath' && ref.name !== 'BlockMath') return undefined
      const marks = ref.node.getChildren('MathMark')
      if (marks.length !== 2) return false
      const from = marks[0].to
      // Quote marks at the start of lines are blanked, so that offsets stay those of the note.
      const latex = doc
        .sliceString(from, marks[1].from)
        .replace(/\n([ \t]*(?:>[ \t]?)+)/g, (_, prefix: string) => '\n' + ' '.repeat(prefix.length))
      items.push({
        latex,
        from,
        section,
        outer: [0, ...open.map((heading) => heading.section).filter((id) => id !== section)],
        given: given.some((range) => range.from <= ref.from && ref.to <= range.to),
        ignored: ignoredMath(state, ref.node),
        display: ref.name === 'BlockMath' || marks[0].to - marks[0].from === 2
      })
      return false
    }
  })
  return items
}

/** Whether math is marked to be left unchecked. */
function ignoredMath(state: EditorState, node: SyntaxNode): boolean {
  const { doc } = state
  const end = doc.lineAt(node.to)
  if (doc.sliceString(node.to, end.to).trimStart().startsWith(IGNORE_MARK)) return true
  const start = doc.lineAt(node.from)
  if (start.number === 1) return false
  const before = doc.line(start.number - 1).text
  return before.slice(quotePrefix(before).length).trim() === IGNORE_MARK
}
