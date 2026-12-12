import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { EditorSelection } from '@codemirror/state'
import type { ChangeSpec, EditorState, SelectionRange, TransactionSpec } from '@codemirror/state'
import { formatEntry } from '../../../shared/formatting'
import type { FormatAction, FormatEntry, LineStyle } from '../../../shared/formatting'
import { withLinePrefix } from '../../../shared/formulas/latex'
import type { FileKind } from './languages'
import { contextAt, openCommands } from './snippets/context'
import { linePrefix } from './snippets/mathKeys'
import { insertExpansion } from './snippets/tabstops'
import { expansion, parseTemplate } from './snippets/template'
import { drawStructure, startDrawing } from './structureRequest'
import type { Expansion } from './snippets/template'

/**
 * Applies the formatting aids of the format bar and the language menus to
 * the text: see `shared/formatting.ts` for what each one writes.
 */

/** The change an aid makes to the text, or null if it has nothing to do. */
export function applyFormat(state: EditorState, entry: FormatEntry, kind: FileKind): TransactionSpec | null {
  return applyAction(state, entry.action, kind)
}

/** Applies the aid with this id; null if there is no such aid. */
export function applyFormatById(state: EditorState, id: string, kind: FileKind): TransactionSpec | null {
  const entry = formatEntry(id)
  return entry ? applyFormat(state, entry, kind) : null
}

function applyAction(state: EditorState, action: FormatAction, kind: FileKind): TransactionSpec | null {
  switch (action.kind) {
    case 'wrap':
      return wrap(state, action.before, action.after)
    case 'line':
      return lineStyle(state, action.style)
    case 'insert':
      return insert(state, action.template, action.selected, kind, false)
    case 'block':
      return insert(state, action.template, action.selected, kind, true)
    case 'math':
      return insertMath(state, action.template, action.selected, kind)
    case 'callout':
      return callout(state, action.type, kind)
    case 'chem':
      return insertChemistry(state, action.template, action.selected, kind)
    case 'structure':
      // Notes only: the file is made and embedded once the change is made.
      return kind === 'markdown' ? { effects: drawStructure.of(null) } : null
    case 'drawing':
      return kind === 'markdown' ? { effects: startDrawing.of(null) } : null
  }
}

// ---------------------------------------------------------------------------
// Around the selection
// ---------------------------------------------------------------------------

/**
 * Whether `marker` sits right before `from` on its own, and not as part of a
 * longer run of its character, so that italics' `*` is not read out of bold's `**`.
 */
function markerBefore(state: EditorState, from: number, marker: string): boolean {
  if (from < marker.length || state.sliceDoc(from - marker.length, from) !== marker) return false
  const single = marker.split('').every((char) => char === marker[0])
  return !single || state.sliceDoc(from - marker.length - 1, from - marker.length) !== marker[0]
}

/**
 * Whether `rest`, the text just inside a marker made of one character
 * repeated, goes on with that character, as `**word**` does inside `*`.
 */
function longerRun(rest: string, marker: string): boolean {
  const single = marker.split('').every((char) => char === marker[0])
  return single && rest.startsWith(marker[0])
}

function markerAfter(state: EditorState, to: number, marker: string): boolean {
  if (state.sliceDoc(to, to + marker.length) !== marker) return false
  const single = marker.split('').every((char) => char === marker[0])
  return !single || state.sliceDoc(to + marker.length, to + marker.length + 1) !== marker[0]
}

/**
 * Puts `before` and `after` around each selected stretch, or takes them
 * away where they are already there. With nothing selected the cursor
 * goes between them, and Tab leaves them.
 */
function wrap(state: EditorState, before: string, after: string): TransactionSpec {
  const { main } = state.selection
  if (state.selection.ranges.length === 1 && main.empty) {
    if (markerBefore(state, main.from, before) && markerAfter(state, main.to, after)) {
      // The cursor is in an empty pair: take it away again.
      return {
        changes: { from: main.from - before.length, to: main.to + after.length },
        selection: EditorSelection.cursor(main.from - before.length),
        userEvent: 'input.format'
      }
    }
    return insertExpansion(state, main.from, main.to, expansion([before, 0, after, 1]))
  }
  const spec = state.changeByRange((range: SelectionRange) => {
    const text = state.sliceDoc(range.from, range.to)
    if (range.empty) {
      return {
        changes: { from: range.from, insert: before + after },
        range: EditorSelection.cursor(range.from + before.length)
      }
    }
    if (markerBefore(state, range.from, before) && markerAfter(state, range.to, after)) {
      return {
        changes: [
          { from: range.from - before.length, to: range.from },
          { from: range.to, to: range.to + after.length }
        ],
        range: EditorSelection.range(range.from - before.length, range.to - before.length)
      }
    }
    if (
      text.length >= before.length + after.length &&
      text.startsWith(before) &&
      text.endsWith(after) &&
      !longerRun(text.slice(before.length), before) &&
      !longerRun([...text.slice(0, text.length - after.length)].reverse().join(''), after)
    ) {
      return {
        changes: { from: range.from, to: range.to, insert: text.slice(before.length, text.length - after.length) },
        range: EditorSelection.range(range.from, range.to - before.length - after.length)
      }
    }
    return {
      changes: [
        { from: range.from, insert: before },
        { from: range.to, insert: after }
      ],
      range: EditorSelection.range(range.from + before.length, range.to + before.length)
    }
  })
  return { ...spec, userEvent: 'input.format' }
}

/** Puts `before` and `after` around the selection, or takes them away: see `wrap`. */
export function toggleWrap(state: EditorState, before: string, after: string): TransactionSpec {
  return wrap(state, before, after)
}

/**
 * Whether every selected stretch already has `before` and `after` around
 * it, or at its own ends, so that the aid would take them away.
 */
export function isWrapped(state: EditorState, before: string, after: string): boolean {
  return state.selection.ranges.every((range) => {
    if (range.empty) return false
    if (markerBefore(state, range.from, before) && markerAfter(state, range.to, after)) return true
    const text = state.sliceDoc(range.from, range.to)
    return (
      text.length >= before.length + after.length &&
      text.startsWith(before) &&
      text.endsWith(after) &&
      !longerRun(text.slice(before.length), before) &&
      !longerRun([...text.slice(0, text.length - after.length)].reverse().join(''), after)
    )
  })
}

/** The marks of Markdown's inline styles, longest first. */
const INLINE_MARKS = ['**', '__', '~~', '==', '*', '_', '`']

/**
 * Takes the inline styles off the selection: the marks around it and the
 * pairs of marks inside it, as Obsidian's Clear formatting does.
 */
export function clearFormatting(state: EditorState): TransactionSpec | null {
  if (state.selection.ranges.every((range) => range.empty)) return null
  const spec = state.changeByRange((range: SelectionRange) => {
    if (range.empty) return { range }
    let from = range.from
    let to = range.to
    // Marks just outside the selection, as live preview hides them.
    for (let found = true; found; ) {
      found = false
      for (const mark of INLINE_MARKS) {
        if (markerBefore(state, from, mark) && markerAfter(state, to, mark)) {
          from -= mark.length
          to += mark.length
          found = true
          break
        }
      }
    }
    const text = withoutStyles(state, from, to)
    return {
      changes: { from, to, insert: text },
      range: EditorSelection.range(from, from + text.length)
    }
  })
  return { ...spec, userEvent: 'input.format' }
}

/** Parts of a note whose stars and underscores are not styles: code and math. */
const LITERAL = new Set(['FencedCode', 'CodeBlock', 'InlineCode', 'InlineMath', 'BlockMath'])

/**
 * The text from `from` to `to` without its style marks. Code and math keep
 * what they hold, as their marks are literal there; inline code only loses
 * its backticks.
 */
function withoutStyles(state: EditorState, from: number, to: number): string {
  const tree = ensureSyntaxTree(state, to, 200) ?? syntaxTree(state)
  let text = ''
  let at = from
  tree.iterate({
    from,
    to,
    enter(node) {
      if (!LITERAL.has(node.name) || node.to <= at || node.from >= to) return undefined
      const start = Math.max(node.from, at)
      const end = Math.min(node.to, to)
      text += unstyled(state.sliceDoc(at, start))
      let literal = state.sliceDoc(start, end)
      if (node.name === 'InlineCode' && start === node.from && end === node.to) {
        literal = literal.replace(/^(`+)([\s\S]*?)\1$/, '$2')
      }
      text += literal
      at = end
      return false
    }
  })
  return text + unstyled(state.sliceDoc(at, to))
}

/** Text without the pairs of style marks in it. */
function unstyled(text: string): string {
  for (let before = ''; before !== text; ) {
    before = text
    text = text
      .replace(/(\*\*|__|~~|==)(?=\S)([\s\S]*?\S)\1/g, '$2')
      .replace(/(?<![*\w])([*_])(?=\S)([^*_\n]*?\S)\1(?![*\w])/g, '$2')
      .replace(/`([^`\n]+)`/g, '$1')
  }
  return text
}

// ---------------------------------------------------------------------------
// Whole lines
// ---------------------------------------------------------------------------

const LINE_MARKER = /^(#{1,6}[ \t]+|[-*+][ \t]+\[[ xX]\][ \t]+|[-*+][ \t]+|\d+[.)][ \t]+)/

function markerFor(style: LineStyle, index: number): string {
  switch (style) {
    case 'paragraph':
    case 'quote':
      return ''
    case 'bullet':
      return '- '
    case 'ordered':
      return `${index + 1}. `
    case 'task':
      return '- [ ] '
    default:
      return `${'#'.repeat(Number(style.slice(1)))} `
  }
}

function hasStyle(marker: string, style: LineStyle): boolean {
  switch (style) {
    case 'bullet':
      return /^[-*+][ \t]+$/.test(marker)
    case 'ordered':
      return /^\d+[.)][ \t]+$/.test(marker)
    case 'task':
      return /^[-*+][ \t]+\[[ xX]\][ \t]+$/.test(marker)
    case 'paragraph':
    case 'quote':
      return marker === ''
    default:
      return marker.trimEnd() === '#'.repeat(Number(style.slice(1)))
  }
}

/** The numbers of the lines that the selection touches, in order. */
function selectedLines(state: EditorState): number[] {
  const numbers = new Set<number>()
  for (const range of state.selection.ranges) {
    const first = state.doc.lineAt(range.from).number
    // A selection that ends at the very start of a line does not take that line in.
    const endLine = state.doc.lineAt(range.to)
    const last = range.to > range.from && endLine.from === range.to ? endLine.number - 1 : endLine.number
    for (let number = first; number <= Math.max(first, last); number++) numbers.add(number)
  }
  return [...numbers].sort((a, b) => a - b)
}

/**
 * Makes the selected lines headings, list items or quotes, or turns them
 * back into plain text when they all already are what is asked for.
 */
function lineStyle(state: EditorState, style: LineStyle): TransactionSpec {
  const lines = selectedLines(state).map((number) => state.doc.line(number))
  const changes: ChangeSpec[] = []
  if (style === 'quote') {
    const quoted = lines.every((line) => /^[ \t]*>/.test(line.text))
    for (const line of lines) {
      if (quoted) {
        const match = /^([ \t]*)>[ \t]?/.exec(line.text)
        if (match) changes.push({ from: line.from + match[1].length, to: line.from + match[0].length })
      } else {
        changes.push({ from: line.from, insert: '> ' })
      }
    }
  } else {
    // What comes before a marker: indentation and quote marks.
    const parts = lines.map((line) => {
      const lead = /^[ \t]*(?:>[ \t]?)*[ \t]*/.exec(line.text)?.[0] ?? ''
      const marker = LINE_MARKER.exec(line.text.slice(lead.length))?.[0] ?? ''
      return { line, lead, marker }
    })
    const already = style !== 'paragraph' && parts.every(({ marker }) => hasStyle(marker, style))
    parts.forEach(({ line, lead, marker }, index) => {
      const next = already ? '' : markerFor(style, index)
      if (next === marker) return
      changes.push({ from: line.from + lead.length, to: line.from + lead.length + marker.length, insert: next })
    })
  }
  const changeSet = state.changes(changes)
  return {
    changes: changeSet,
    selection: state.selection.map(changeSet, 1),
    userEvent: 'input.format'
  }
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

/** What lines after the first start with where `pos` is: quote marks and indentation. */
function prefixAt(state: EditorState, pos: number, kind: FileKind): string {
  if (kind === 'markdown') return linePrefix(state, pos)
  return /^[ \t]*/.exec(state.doc.lineAt(pos).text)?.[0] ?? ''
}

/** The selected text, without the line prefix that its later lines carry. */
function visualText(state: EditorState, prefix: string): string {
  const { from, to } = state.selection.main
  const text = state.sliceDoc(from, to)
  return prefix ? text.split('\n' + prefix).join('\n') : text
}

/**
 * The aids number their stops as VS Code does, with `$0` the last; the
 * snippets that the editor walks number them as LaTeX Suite does, where
 * `$0` comes first. So `$0` is moved to the end.
 */
function zeroLast(result: Expansion): Expansion {
  const last = Math.max(0, ...result.stops.map((stop) => stop.number)) + 1
  return { ...result, stops: result.stops.map((stop) => (stop.number === 0 ? { ...stop, number: last } : stop)) }
}

function expand(template: string, selected: string | undefined, visual: string): Expansion {
  return zeroLast(parseTemplate(visual && selected ? selected : template, visual))
}

/** An expansion with text put before and after it. */
function surround(inner: Expansion, before: string, after: string): Expansion {
  return {
    text: before + inner.text + after,
    stops: inner.stops.map((stop) => ({ ...stop, from: stop.from + before.length, to: stop.to + before.length }))
  }
}

/**
 * Inserts a template in place of the selection. With `block`, it goes on
 * lines of its own, so that a line holding other text is broken before and after it.
 */
function insert(
  state: EditorState,
  template: string,
  selected: string | undefined,
  kind: FileKind,
  block: boolean
): TransactionSpec {
  const { from, to } = state.selection.main
  const prefix = prefixAt(state, from, kind)
  let result = expand(template, selected, visualText(state, prefix))
  if (block) {
    const line = state.doc.lineAt(from)
    const endLine = state.doc.lineAt(to)
    const textBefore = state.sliceDoc(line.from, from).slice(prefix.length).trim() !== ''
    const textAfter = state.sliceDoc(to, endLine.to).trim() !== ''
    // A template that ends with a line break leaves the cursor on a new line already.
    const endsLine = result.text.endsWith('\n')
    result = surround(result, textBefore ? '\n' : '', textAfter && !endsLine ? '\n' : '')
    if (endsLine && !textAfter && to === endLine.to && endLine.number < state.doc.lines) {
      // Do not leave an empty line before the one that already follows.
      result = { text: result.text.slice(0, -1), stops: result.stops.map((stop) => clampStop(stop, result.text.length - 1)) }
    }
  }
  return insertExpansion(state, from, to, withLinePrefix(result, prefix))
}

function clampStop<T extends { from: number; to: number }>(stop: T, length: number): T {
  return { ...stop, from: Math.min(stop.from, length), to: Math.min(stop.to, length) }
}

/**
 * Inserts math. In the text of a note it goes between dollars, or between
 * double dollars on lines of its own if the line is empty or the math has
 * more than one line; elsewhere it goes in as it is.
 */
function insertMath(
  state: EditorState,
  template: string,
  selected: string | undefined,
  kind: FileKind
): TransactionSpec {
  const { from, to } = state.selection.main
  const prefix = prefixAt(state, from, kind)
  let result = expand(template, selected, visualText(state, prefix))
  if (kind === 'markdown' && contextAt(state, from).mode === 'text') {
    const line = state.doc.lineAt(from)
    const empty = line.text.slice(prefix.length).trim() === '' && to <= line.to
    if (empty || result.text.includes('\n')) {
      const textBefore = !empty && state.sliceDoc(line.from, from).slice(prefix.length).trim() !== ''
      const textAfter = !empty && state.sliceDoc(to, state.doc.lineAt(to).to).trim() !== ''
      result = surround(result, `${textBefore ? '\n' : ''}$$\n`, `\n$$${textAfter ? '\n' : ''}`)
    } else {
      result = surround(result, '$', '$')
    }
  }
  return insertExpansion(state, from, to, withLinePrefix(result, prefix))
}

/**
 * Inserts chemistry: as it is where the cursor is inside `\ce{}` or
 * `\pu{}`, and elsewhere in a `\ce{}` of its own, as math.
 */
function insertChemistry(
  state: EditorState,
  template: string,
  selected: string | undefined,
  kind: FileKind
): TransactionSpec {
  const { from } = state.selection.main
  const context = contextAt(state, from)
  const inside =
    kind === 'markdown'
      ? context.math !== null && openCommands(state.sliceDoc(context.math.from, from)).some((name) => name === 'ce' || name === 'pu')
      : openCommands(state.sliceDoc(Math.max(0, from - 2000), from)).some((name) => name === 'ce' || name === 'pu')
  if (inside) return insert(state, template, selected, kind, false)
  // Its own \ce{}, with a place before what it writes and one after: \ce{$1 -> $2}.
  let last = 0
  const shifted = template.replace(/\$(\d+)|\$\{(\d+)/g, (_whole, bare?: string, braced?: string) => {
    const number = Number(bare ?? braced) + 1
    last = Math.max(last, number)
    return bare !== undefined ? `$${number}` : `\${${number}`
  })
  return insertMath(state, `\\ce{$1${shifted}$${Math.max(last, 1) + 1}}$0`, undefined, kind)
}

/** Makes the selected lines the body of a callout, or starts an empty one. */
function callout(state: EditorState, type: string, kind: FileKind): TransactionSpec {
  const { from, to } = state.selection.main
  if (from === to) {
    return insert(state, `> [!${type}] $1\n> $0`, undefined, kind, true)
  }
  const first = state.doc.lineAt(from)
  const last = state.doc.lineAt(to > from && state.doc.lineAt(to).from === to ? to - 1 : to)
  const body = state
    .sliceDoc(first.from, last.to)
    .split('\n')
    .map((text) => (text === '' ? '>' : `> ${text}`))
    .join('\n')
  const text = `> [!${type}]\n${body}`
  return {
    changes: { from: first.from, to: last.to, insert: text },
    selection: EditorSelection.cursor(first.from + `> [!${type}]`.length),
    userEvent: 'input.format'
  }
}
