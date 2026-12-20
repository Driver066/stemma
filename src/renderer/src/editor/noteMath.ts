import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { StateEffect } from '@codemirror/state'
import type { EditorState } from '@codemirror/state'
import type { SyntaxNode } from '@lezer/common'
import { scoped, visibleBefore } from '../../../shared/check/scope'
import type { Place, ValueScope } from '../../../shared/check/scope'
import type { MathItem } from '../../../shared/check/steps'
import { quantitiesIn } from '../../../shared/formulas/calculate'

/** Says that the user's own commands changed, so that formulas are typeset and checked again. */
export const macrosChanged = StateEffect.define<null>()

/**
 * The math of a note as the step check reads it: each formula with the
 * section it is in, whether it is in a Given callout, and whether it is
 * marked to be left alone.
 */

/** The kind a quote's first line names, as `given` in `> [!given]`, or null. */
export function calloutKindAt(state: EditorState, from: number): string | null {
  const line = state.sliceDoc(from, state.doc.lineAt(from).to)
  const match = /^[ \t]*>[ \t]?\[!([^\]|]+)/.exec(line)
  return match ? match[1].trim().toLowerCase() : null
}

/** Written after a formula in a line, or on the line before a block formula, it leaves the math unchecked. */
export const IGNORE_MARK = '%%nocheck%%'

/** The class of the step check's marks, for telling them from others. */
export const STEP_MARK = 'cm-step-mark'
/** The class of a step whose sides differ only by a choice of branch: a hint, shown on typeset math too. */
export const BRANCH_MARK = 'cm-step-branch'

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

/** Blank quote prefixes while preserving the offsets used by the checks. */
export function mathSource(text: string): string {
  return text.replace(/\n([ \t]*(?:>[ \t]?)+)/g, (_, prefix: string) => '\n' + ' '.repeat(prefix.length))
}

/** The math of a note, in order, with the section and callout each piece is in. */
export function mathItems(state: EditorState): MathItem[] {
  const { doc } = state
  const tree = ensureSyntaxTree(state, doc.length, 500) ?? syntaxTree(state)
  const items: MathItem[] = []
  /** The sections of the headings above, by level. */
  const open: { level: number; section: number }[] = []
  let section = 0
  // Ordinary quotes inherit their context. An explicit Given inside a prompt
  // supplies conditions even though the surrounding examples are only for display.
  const quotes: ('given' | 'exercise' | undefined)[] = []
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
        const kind = calloutKindAt(state, ref.from)
        quotes.push(kind === 'exercise' || kind === 'given' ? kind : quotes.at(-1))
        return undefined
      }
      if (ref.name !== 'InlineMath' && ref.name !== 'BlockMath') return undefined
      if (quotes.at(-1) === 'exercise') return false
      const marks = ref.node.getChildren('MathMark')
      if (marks.length !== 2) return false
      const from = marks[0].to
      const latex = mathSource(doc.sliceString(from, marks[1].from))
      items.push({
        latex,
        from,
        section,
        outer: [0, ...open.map((heading) => heading.section).filter((id) => id !== section)],
        given: quotes.at(-1) === 'given',
        ignored: ignoreRange(state, ref.node) !== null,
        display: ref.name === 'BlockMath' || marks[0].to - marks[0].from === 2
      })
      return false
    },
    leave(ref) {
      if (ref.name === 'Blockquote') quotes.pop()
    }
  })
  return items
}

/** What to remove to check the formula again, including a standalone marker's line break. */
export function ignoreRange(state: EditorState, node: SyntaxNode): { from: number; to: number } | null {
  const { doc } = state
  const end = doc.lineAt(node.to)
  const tail = doc.sliceString(node.to, end.to).trimStart()
  if (tail.startsWith(IGNORE_MARK)) {
    const from = end.to - tail.length
    return { from, to: from + IGNORE_MARK.length }
  }
  const start = doc.lineAt(node.from)
  if (start.number === 1) return null
  const before = doc.line(start.number - 1)
  return before.text.slice(quotePrefix(before.text).length).trim() === IGNORE_MARK
    ? { from: before.from, to: start.from }
    : null
}

/** The section that `pos` is in, counted as `mathItems` counts them. */
export function placeOf(state: EditorState, pos: number): Place {
  const { doc } = state
  const tree = ensureSyntaxTree(state, Math.min(doc.length, pos + 1), 500) ?? syntaxTree(state)
  const open: { level: number; section: number }[] = []
  let section = 0
  tree.iterate({
    to: pos,
    enter(ref) {
      if (ref.from >= pos) return false
      if (CODE.has(ref.name)) return false
      if (HEADING.test(ref.name)) {
        const level = levelOf(ref.name)
        while (open.length > 0 && open[open.length - 1].level >= level) open.pop()
        section++
        open.push({ level, section })
        return false
      }
      return undefined
    }
  })
  return { section, outer: [0, ...open.map((heading) => heading.section).filter((id) => id !== section)] }
}

/** The math of the notes seen lately, by their text and the scope they were read with. */
const read = new WeakMap<EditorState['doc'], { scope: ValueScope; items: MathItem[] }>()

/**
 * The values that the math before `pos` gives symbols, as `$g = 9.8$`, in
 * SI units: those the formula or block at `pos` can use, as `scope` says.
 */
export function noteValuesAt(state: EditorState, pos: number, scope: ValueScope): Map<string, number> {
  let found = read.get(state.doc)
  if (!found || found.scope !== scope) read.set(state.doc, (found = { scope, items: scoped(mathItems(state), scope) }))
  const place: Place = scope === 'file' ? { section: 0 } : placeOf(state, pos)
  return quantitiesIn(visibleBefore(found.items, pos, place).map((item) => item.latex)).values
}

/**
 * The headings of the sections of a note, by the numbers `mathItems` and
 * `placeOf` give them, as written without their marks: `Problem 2` of
 * `## Problem 2`. Section 0, before the first heading, has none.
 */
export function sectionHeadings(state: EditorState, upTo = state.doc.length): Map<number, string> {
  const { doc } = state
  const tree = ensureSyntaxTree(state, Math.min(doc.length, upTo + 1), 500) ?? syntaxTree(state)
  const headings = new Map<number, string>()
  let section = 0
  tree.iterate({
    to: upTo,
    enter(ref) {
      if (ref.from > upTo) return false
      if (CODE.has(ref.name)) return false
      if (!HEADING.test(ref.name)) return undefined
      section++
      const text = doc.sliceString(ref.from, ref.to)
      const title = ref.name.startsWith('ATX')
        ? text.replace(/^[ \t]*(?:>[ \t]?)*#+[ \t]*/, '').replace(/[ \t]+#+[ \t]*$/, '')
        : text.split('\n')[0].replace(/^[ \t]*(?:>[ \t]?)*/, '')
      headings.set(section, title.trim())
      return false
    }
  })
  return headings
}
