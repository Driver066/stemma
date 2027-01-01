import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { formatGrid, gridRange } from './tableRanges'
import { Tree } from '@lezer/common'
import { ChangeSet, EditorSelection, EditorState } from '@codemirror/state'
import type { ChangeSpec, SelectionRange, TransactionSpec } from '@codemirror/state'
import { formatEntry, HTML_STYLES } from '../../../shared/formatting'
import type { FormatAction, FormatEntry, LineStyle } from '../../../shared/formatting'
import { withLinePrefix } from '../../../shared/formulas/latex'
import type { FileKind } from './languages'
import { contextAt, openCommands } from './snippets/context'
import { linePrefix } from './snippets/mathKeys'
import { insertExpansion } from './snippets/tabstops'
import { expansion, parseTemplate } from './snippets/template'
import { drawStructure, startDrawing } from './structureRequest'
import { readAnchor } from '../../../shared/inlineHtml'
import { anchorsOf } from '../../../shared/links'
import { noteCell, wholeNote } from './notePath'
import { centerPairs } from './centerBlocks'
import { CENTER_CLOSE_TAG, CENTER_OPEN_TAG, readCenterTag } from '../../../shared/centered'
import { BACKGROUND_SPAN_OPEN, COLOR_SPAN_OPEN, TEXT_COLOR_CLOSE, textColorOpen, textColorValue } from '../../../shared/textColors'
import type { Expansion } from './snippets/template'

/**
 * Applies the formatting aids of the format bar and the language menus to
 * the text: see `shared/formatting.ts` for what each one writes.
 */

/** The change an aid makes to the text, or null if it has nothing to do. */
export function applyFormat(state: EditorState, entry: FormatEntry, kind: FileKind): TransactionSpec | null {
  const range = state.field(gridRange, false)
  const action = entry.action
  if (range && action.kind === 'wrap' && action.before === action.after) return formatGrid(state, range, action.before)
  return applyAction(state, action, kind)
}

/** Applies the aid with this id; null if there is no such aid. */
export function applyFormatById(state: EditorState, id: string, kind: FileKind): TransactionSpec | null {
  const entry = formatEntry(id)
  return entry ? applyFormat(state, entry, kind) : null
}

function applyAction(state: EditorState, action: FormatAction, kind: FileKind): TransactionSpec | null {
  switch (action.kind) {
    case 'wrap':
      if (action.before.startsWith('<')) return wrapHtml(state, action.before, action.after)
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
    case 'clear':
      return clearFormatting(state)
    case 'anchor':
      return kind === 'markdown' ? insertAnchor(state) : null
    case 'blockId': {
      const line = state.doc.lineAt(state.selection.main.to)
      const id = /(?:^|\s)\^([a-zA-Z0-9-]+)$/.exec(line.text)
      if (id) return { selection: EditorSelection.single(line.to - id[1].length, line.to) }
      const prefix = !line.text || /\s$/.test(line.text) ? '^' : ' ^'
      return insertExpansion(state, line.to, line.to, expansion([prefix, 0]))
    }
    case 'color':
      if (kind !== 'markdown') return null
      return action.color === null ? removeTextColor(state, action.background) : textColor(state, action.color, action.background)
    case 'center':
      return kind === 'markdown' ? toggleCenter(state) : null
    case 'drawing':
      return kind === 'markdown' ? { effects: startDrawing.of(null) } : null
  }
}

/** Keep the paragraph (including any selected text) or enclosing block intact. */
function insertAnchor(state: EditorState): TransactionSpec | null {
  if (!parsedThroughSelection(state)) return null
  const { doc } = state
  const { from } = state.selection.main
  const line = doc.lineAt(from)
  let block = parsedTree(state).resolve(from, from === line.to ? -1 : 1)
  while (block.parent && !block.parent.type.isTop) block = block.parent
  if (block.name === 'FrontMatter') return null
  const existing = readAnchor(line.text)
  if (existing && (block.name === 'CustomAnchor' || block.name === 'Paragraph')) {
    const start = line.from + line.text.search(/["']/) + 1
    return { selection: EditorSelection.single(start, start + existing.length) }
  }
  const ids = new Set(anchorsOf(wholeNote(state)).map((anchor) => anchor.id))
  let id = 'anchor'
  for (let i = 2; ids.has(id); i++) id = 'anchor-' + i
  const first = block.type.isTop || !block.name ? line : doc.lineAt(block.from)
  // Leave a table cell on one line. Reuse a blank line if there is one.
  const cell = state.facet(noteCell)
  const to = !cell && !first.text.trim() ? Math.min(first.to + 1, doc.length) : first.from
  const tag = '<a id="${1:' + id + '}"></a>'
  return insertExpansion(state, first.from, to, expand(tag + (cell ? '$0' : '\n$0'), undefined, ''))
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

// HTML pairs cannot cross paragraph boundaries. Use the same line boundaries
// as text colors, leaving list markers, block ids, code and math alone.
function wrapHtml(state: EditorState, before: string, after: string): TransactionSpec {
  if (!parsedThroughSelection(state)) return { userEvent: 'input.format' }
  const { from, to } = state.selection.main
  if (state.selection.ranges.length === 1 && state.doc.lineAt(from).number !== state.doc.lineAt(to).number) {
    return {
      ...state.changeByRange(() => styledLines(state, from, to, (texts) => {
        const off = texts.every((text) => text.startsWith(before) && text.endsWith(after))
        return texts.map((text) => {
          if (off) return text.slice(before.length, -after.length)
          return text.startsWith(before) && text.endsWith(after) ? text : before + text + after
        })
      })),
      userEvent: 'input.format'
    }
  }
  for (const range of state.selection.ranges) {
    if (noColorAt(state, range.from, 1) || noColorAt(state, range.to, -1)) return { userEvent: 'input.format' }
    if (inTable(state, range.from) && /(?:^|[^\\])\|/.test(state.sliceDoc(range.from, range.to))) return { userEvent: 'input.format' }
  }
  return wrap(state, before, after)
}

/** Puts `before` and `after` around the selection, or takes them away: see `wrap`. */
export function toggleWrap(state: EditorState, before: string, after: string): TransactionSpec {
  const range = state.field(gridRange, false)
  if (range && before === after) return formatGrid(state, range, before) ?? {}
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
const INLINE_MARKS = [
  ...['**', '__', '~~', '==', '*', '_', '`'].map((mark) => [mark, mark]),
  ...HTML_STYLES.map(([, tag]) => [`<${tag}>`, `</${tag}>`])
]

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
    // Don't strip literal examples when the selection is inside code or math.
    for (let node = syntaxTree(state).resolveInner(from, 1); node; ) {
      if (node.name === 'InlineCode' && node.from + 1 === from && to + 1 === node.to) break
      if (LITERAL.has(node.name) && node.from < from && to < node.to) return { range }
      if (!node.parent) break
      node = node.parent
    }
    // Marks just outside the selection, as live preview hides them.
    for (let found = true; found; ) {
      found = false
      const line = state.doc.lineAt(from)
      const opening = state.sliceDoc(line.from, from)
      const color = COLOR_SPAN_BEFORE.exec(opening) ?? BACKGROUND_SPAN_BEFORE.exec(opening)
      if (color && state.sliceDoc(to, to + TEXT_COLOR_CLOSE.length) === TEXT_COLOR_CLOSE) {
        from -= color[0].length
        to += TEXT_COLOR_CLOSE.length
        found = true
        continue
      }
      for (const [before, after] of INLINE_MARKS) {
        if (markerBefore(state, from, before) && markerAfter(state, to, after)) {
          from -= before.length
          to += after.length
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
  let plain = state.update(spec)
  let changes = plain.changes
  for (const background of [false, true]) {
    if (!hasTextColor(plain.state, background)) continue
    plain = plain.state.update(removeTextColor(plain.state, background))
    changes = changes.compose(plain.changes)
  }
  return { changes, selection: plain.selection, userEvent: 'input.format' }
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
      .replace(/<(u|sup|sub|small|kbd)>([\s\S]*?)<\/\1>/gi, '$2')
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
  template: string | Expansion,
  selected: string | undefined,
  kind: FileKind,
  block: boolean
): TransactionSpec {
  const { from, to } = state.selection.main
  const prefix = prefixAt(state, from, kind)
  let result = typeof template === 'string' ? expand(template, selected, visualText(state, prefix)) : template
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
  let result = typeof template === 'string' ? expand(template, selected, visualText(state, prefix)) : template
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
    return insert(state, expansion([`> [!${type}] `, 0, '\n> ', 1]), undefined, kind, true)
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

// ---------------------------------------------------------------------------
// Text color
// ---------------------------------------------------------------------------

/** A color tag right before a place, as the end of the text before it. */
const BACKGROUND_SPAN_BEFORE = new RegExp(BACKGROUND_SPAN_OPEN.source.slice(1, -1) + '$', 'i')
const COLOR_SPAN_BEFORE = new RegExp(COLOR_SPAN_OPEN.source.slice(1, -1) + '$', 'i')

/** A `<span …>` or `</span>` tag in a line. */
const SPAN_TAG = /<span\b[^<>]*>|<\/span\s*>/gi

/**
 * The color spans of a stretch of text and where each ends: pairs of the
 * start of the opening tag and the end of the closing tag, with the color.
 */
function colorSpans(text: string, background = false): { from: number; openTo: number; closeFrom: number; to: number; color: string }[] {
  const spans: { from: number; openTo: number; closeFrom: number; to: number; color: string }[] = []
  const open: { from: number; openTo: number; color: string | null }[] = []
  // Tags written out in inline code or math are text, not color.
  const masked = text.replace(/(?<!`)(`+)(?!`)[^\n]*?(?<!`)\1(?!`)|\$(?:\\.|[^$\\\n])+\$/g, (literal) => ' '.repeat(literal.length))
  for (const match of masked.matchAll(SPAN_TAG)) {
    const at = match.index ?? 0
    if (match[0].startsWith('</')) {
      const start = open.pop()
      if (start && start.color !== null) {
        spans.push({ from: start.from, openTo: start.openTo, closeFrom: at, to: at + match[0].length, color: start.color })
      }
    } else {
      open.push({ from: at, openTo: at + match[0].length, color: (background ? BACKGROUND_SPAN_OPEN : COLOR_SPAN_OPEN).exec(match[0])?.[2] ?? null })
    }
  }
  return spans.sort((a, b) => a.from - b.from)
}

/** The text without the color spans in it, other spans kept. */
function withoutColors(text: string, background = false): string {
  const cuts = colorSpans(text, background).flatMap((span) => [
    [span.from, span.openTo],
    [span.closeFrom, span.to]
  ])
  cuts.sort((a, b) => b[0] - a[0])
  for (const [from, to] of cuts) text = text.slice(0, from) + text.slice(to)
  return text
}

/**
 * Gives the selection a color, or takes its color away (null, or the color
 * it already has). With nothing selected, the color span the cursor is in
 * changes; outside one, an empty pair is written with the cursor between.
 */
/** The note's syntax tree, parsed as far as it can be in a moment. */
const parsedTrees = new WeakMap<EditorState, Tree>()
function parsedTree(state: EditorState): Tree {
  let tree = parsedTrees.get(state)
  if (!tree) {
    tree = ensureSyntaxTree(state, state.doc.length, 500) ?? syntaxTree(state)
    parsedTrees.set(state, tree)
  }
  return tree
}

/**
 * False if the note is not parsed yet as far as the selection goes, so
 * that code and math there cannot be told apart from text. (A state with
 * no language at all, as for a line on its own, has nothing to wait for.)
 */
function parsedThroughSelection(state: EditorState): boolean {
  if (syntaxTree(state) === Tree.empty) return true
  return parsedTree(state).length >= state.selection.ranges.reduce((end, range) => Math.max(end, range.to), 0)
}

function textColor(state: EditorState, color: string | null, background = false): TransactionSpec {
  if (!parsedThroughSelection(state)) return { userEvent: 'input.format' }
  // Several selections may share a span: one after another, each on the
  // text the ones before it left.
  if (state.selection.ranges.length > 1) {
    let current = state
    let changes = ChangeSet.empty(state.doc.length)
    let ranges = state.selection.ranges.slice()
    const done: SelectionRange[] = []
    // Cursors in one span change it once, as the first of them does.
    const spanOf = (range: SelectionRange): number | null => {
      if (!range.empty) return null
      const line = state.doc.lineAt(range.from)
      const span = colorSpans(line.text, background)
        .filter((span) => line.from + span.openTo <= range.from && range.from <= line.from + span.closeFrom)
        .pop()
      return span ? line.from + span.from : null
    }
    const keys = ranges.map(spanOf)
    for (let index = 0; index < ranges.length; index++) {
      if (keys[index] !== null && keys.indexOf(keys[index]) < index) {
        done.push(ranges[index])
        continue
      }
      const one = current.update({ selection: EditorSelection.create([ranges[index]]) }).state
      const tr = one.update(textColor(one, color, background))
      // The change cut down to what really differs, so that the other
      // selections in a span it rewrote keep their place.
      const before = current.doc.toString()
      const after = tr.state.doc.toString()
      let start = 0
      while (start < before.length && start < after.length && before[start] === after[start]) start++
      let end = 0
      while (end < before.length - start && end < after.length - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++
      const step = ChangeSet.of({ from: start, to: before.length - end, insert: after.slice(start, after.length - end) }, before.length)
      changes = changes.compose(step)
      for (let at = 0; at < done.length; at++) done[at] = done[at].map(step)
      done.push(tr.state.selection.main)
      ranges = ranges.map((range, at) => (at > index ? range.map(step) : range))
      current = current.update({ changes: step, selection: tr.state.selection }).state
    }
    return { changes, selection: EditorSelection.create(done, state.selection.mainIndex), userEvent: 'input.format' }
  }
  const value = color === null ? null : textColorValue(color, background)
  const spec = state.changeByRange((range: SelectionRange) => {
    const line = state.doc.lineAt(range.from)
    let { from, to } = range
    // Code, math and the like are left as they are.
    if (state.doc.lineAt(to).number === line.number && (noColorAt(state, from, 1) || noColorAt(state, to, -1))) return { range }
    // In a table, a span stays within one cell: over a `|` it would change the row's cells.
    if (state.doc.lineAt(to).number === line.number && inTable(state, from) && /(?:^|[^\\])\|/.test(state.sliceDoc(from, to))) return { range }
    if (range.empty) {
      // The innermost color span on the line around the cursor.
      const around = colorSpans(line.text, background)
        .filter((span) => line.from + span.openTo <= from && from <= line.from + span.closeFrom)
        .pop()
      if (around) {
        from = line.from + around.openTo
        to = line.from + around.closeFrom
      } else if (value === null) {
        return { range }
      } else {
        const open = textColorOpen(color!, background)
        return {
          changes: { from, insert: open + TEXT_COLOR_CLOSE },
          range: EditorSelection.cursor(from + open.length)
        }
      }
    }
    // Over several lines: each line's text gets its own span, so that no
    // span runs from one paragraph into the next.
    if (state.doc.lineAt(to).number > line.number) return colorLines(state, from, to, color, background)
    // Heading, list and quote marks in the selection stay outside the span.
    const marks = line.from + (LINE_MARKS.exec(line.text)?.[0].length ?? 0)
    if (from < marks && to > marks) from = marks
    const closing = line.to - lineEndMarks(line.text)
    if (to > closing && from < closing) to = closing
    // A span that starts or ends inside the selection is cut there first,
    // so that the selection holds whole spans, or lies inside one.
    const cut = cutCrossingSpans(line.text, from - line.from, to - line.from, background)
    if (cut) {
      const inner = EditorState.create({ doc: cut.text, selection: EditorSelection.single(cut.from, cut.to) })
      const result = inner.update(textColor(inner, color, background)).state
      const { main } = result.selection
      return {
        changes: { from: line.from, to: line.to, insert: result.doc.toString() },
        range: EditorSelection.range(line.from + main.anchor, line.from + main.head)
      }
    }
    // A color span right around the text: change it, or take it away.
    const before = (background ? BACKGROUND_SPAN_BEFORE : COLOR_SPAN_BEFORE).exec(state.sliceDoc(line.from, from))
    if (before && state.sliceDoc(to, to + TEXT_COLOR_CLOSE.length) === TEXT_COLOR_CLOSE) {
      const openFrom = from - before[0].length
      if (value === null || before[2].replace(/\s+/g, '') === value.replace(/\s+/g, '')) {
        return {
          changes: [
            { from: openFrom, to: from },
            { from: to, to: to + TEXT_COLOR_CLOSE.length }
          ],
          range: range.empty ? EditorSelection.cursor(range.from - before[0].length) : EditorSelection.range(openFrom, to - before[0].length)
        }
      }
      const open = textColorOpen(color!, background)
      const shift = open.length - before[0].length
      return {
        changes: { from: openFrom, to: from, insert: open },
        range: range.empty ? EditorSelection.cursor(range.from + shift) : EditorSelection.range(from + shift, to + shift)
      }
    }
    // Part of a longer color span: that span is cut around the selection.
    const enclosing = colorSpans(line.text, background)
      .filter((span) => line.from + span.openTo <= from && to <= line.from + span.closeFrom)
      .pop()
    if (enclosing) {
      const spanFrom = line.from + enclosing.from
      const spanTo = line.from + enclosing.to
      const oldOpen = line.text.slice(enclosing.from, enclosing.openTo)
      let left = state.sliceDoc(line.from + enclosing.openTo, from)
      let right = state.sliceDoc(to, line.from + enclosing.closeFrom)
      // When changing part of an outer color, keep the inner palette in all
      // three pieces. Close and reopen it at the edges of the selection.
      const nested = colorSpans(line.text, !background).find((span) =>
        enclosing.openTo <= span.from && span.to <= enclosing.closeFrom &&
        line.from + span.openTo <= from && to <= line.from + span.closeFrom)
      const nestedOpen = nested ? line.text.slice(nested.from, nested.openTo) : ''
      if (nested) {
        left = left.endsWith(nestedOpen) ? left.slice(0, -nestedOpen.length) : left + TEXT_COLOR_CLOSE
        right = right.startsWith(TEXT_COLOR_CLOSE) ? right.slice(TEXT_COLOR_CLOSE.length) : nestedOpen + right
      }
      const plain = withoutColors(state.sliceDoc(from, to), background)
      const same = value !== null && enclosing.color.replace(/\s+/g, '') === value.replace(/\s+/g, '')
      const open = value === null || same ? '' : textColorOpen(color!, background)
      const head = (left ? oldOpen + left + TEXT_COLOR_CLOSE : '') + open + nestedOpen
      const tail = (nested ? TEXT_COLOR_CLOSE : '') + (open ? TEXT_COLOR_CLOSE : '')
      const insert = head + plain + tail + (right ? oldOpen + right + TEXT_COLOR_CLOSE : '')
      return {
        changes: { from: spanFrom, to: spanTo, insert },
        range: EditorSelection.range(spanFrom + head.length, spanFrom + head.length + plain.length)
      }
    }
    // The selection holds its own color span whole: the same, inside out.
    const text = state.sliceDoc(from, to)
    const own = colorSpans(text, background).find((span) => span.from === 0 && span.to === text.length)
    const inner = own ? text.slice(own.openTo, own.closeFrom) : text
    if (own && (value === null || own.color.replace(/\s+/g, '') === value.replace(/\s+/g, ''))) {
      return { changes: { from, to, insert: inner }, range: EditorSelection.range(from, from + inner.length) }
    }
    const plain = withoutColors(inner, background)
    if (value === null) return { changes: { from, to, insert: plain }, range: EditorSelection.range(from, from + plain.length) }
    const open = textColorOpen(color!, background)
    return {
      changes: { from, to, insert: open + plain + TEXT_COLOR_CLOSE },
      range: EditorSelection.range(from + open.length, from + open.length + plain.length)
    }
  })
  return { ...spec, userEvent: 'input.format' }
}

/**
 * Cuts each color span that only partly overlaps `from`–`to` in a line at
 * the edge of the selection, closing it there and opening it again, so the
 * part inside becomes a whole span. Null if no span needs it.
 */
function cutCrossingSpans(text: string, start: number, end: number, background = false): { text: string; from: number; to: number } | null {
  let from = start
  let to = end
  const inserts: { at: number; text: string; inside: boolean }[] = []
  for (const span of colorSpans(text, background)) {
    const opening = text.slice(span.from, span.openTo)
    const holdsFrom = span.openTo <= from && from <= span.closeFrom
    const holdsTo = span.openTo <= to && to <= span.closeFrom
    if (holdsFrom === holdsTo) continue
    if (holdsFrom && to >= span.to) {
      // Begins before the selection, ends in it.
      if (from === span.openTo) from = span.from
      else inserts.push({ at: from, text: TEXT_COLOR_CLOSE + opening, inside: false })
    } else if (holdsTo && from <= span.from) {
      // Begins in the selection, ends after it.
      if (to === span.closeFrom) to = span.to
      else inserts.push({ at: to, text: TEXT_COLOR_CLOSE + opening, inside: true })
    }
  }
  if (!inserts.length && from === start && to === end) return null
  let shiftFrom = 0
  let shiftTo = 0
  inserts.sort((a, b) => b.at - a.at)
  for (const insert of inserts) {
    text = text.slice(0, insert.at) + insert.text + text.slice(insert.at)
    // The selection starts after a closing tag put at its start, and ends
    // after one put at its end: the opening tags go with the text inside.
    if (insert.inside) shiftTo += TEXT_COLOR_CLOSE.length
    else {
      shiftFrom += TEXT_COLOR_CLOSE.length
      shiftTo += insert.text.length
    }
  }
  return { text, from: from + shiftFrom, to: to + shiftTo }
}

/**
 * How long the marks at the end of a line are that a span must not take
 * in: a block identifier (`^abc-1`), a heading's closing `#` marks, or the
 * spaces or backslash of a hard line break (and any trailing spaces).
 */
function lineEndMarks(text: string): number {
  const blockId = /(?:^|[ \t]+)\^[A-Za-z0-9-]+[ \t]*$/.exec(text)?.[0].length ?? 0
  if (blockId) return blockId + lineEndMarks(text.slice(0, text.length - blockId))
  if (/^(?:[ \t]*(?:>[ \t]?|(?:[-*+]|\d+[.)])[ \t]+))*[ \t]*#{1,6}[ \t]/.test(text)) {
    const closing = /[ \t]+#+[ \t]*$/.exec(text)?.[0].length ?? 0
    if (closing) return closing
  }
  const spaces = /[ \t]*$/.exec(text)?.[0].length ?? 0
  const backslashes = /\\+$/.exec(text.slice(0, text.length - spaces))?.[0].length ?? 0
  return spaces + (backslashes % 2 === 1 ? 1 : 0)
}

/** List, quote and heading marks at the start of a line, nested in any order, which stay outside a span. */
export const LINE_MARKS = /^(?:[ \t]*(?:>[ \t]?|(?:[-*+]|\d+[.)])[ \t]+))*[ \t]*(?:\[![^\]]+\][+-]?[ \t]*|\[\^[^\]]+\]:[ \t]*)?(?:(?:[-*+]|\d+[.)])[ \t]+)?(?:\[[ xX]\][ \t]+)?(?:#{1,6}[ \t]+)?/

/** Blocks that centering takes in whole. */
const WHOLE_BLOCKS = new Set(['FencedCode', 'CodeBlock', 'BlockMath', 'HTMLBlock', 'Table', 'PercentCommentBlock'])

/** Blocks whose lines are not text that a span can go round. */
const NO_COLOR_BLOCKS = new Set([
  'LinkReference',
  'FencedCode',
  'CodeBlock',
  'BlockMath',
  'HTMLBlock',
  'CenterTag',
  'CustomAnchor',
  'PageBreak',
  'FrontMatter',
  'Table',
  'HorizontalRule',
  'PercentCommentBlock'
])

/** Places where a color span would change what the text is. */
const NO_COLOR_INLINE = new Set([...NO_COLOR_BLOCKS, 'InlineCode', 'InlineMath', 'URL'].filter((name) => name !== 'Table'))

/** Links whose inside, apart from a Markdown link's text, a span must not cut into. */
const LINKS = new Set(['Link', 'Image', 'Autolink', 'WikiLink', 'Embed'])

type TreeNode = { name: string; from: number; to: number; parent: unknown; firstChild?: TreeNode | null; nextSibling?: TreeNode | null }

/**
 * True if a span edge here would cut into a link: anywhere inside a wiki
 * link or autolink, and in a Markdown link or image anywhere after its
 * text (the `](address "title")` or `][label]` part).
 */
function cutsLink(state: EditorState, node: TreeNode, pos: number, side: -1 | 1): boolean {
  if (pos <= node.from || pos >= node.to) return false
  if (node.name !== 'Link' && node.name !== 'Image') return true
  // Where the text ends: the first `]` mark.
  let textEnd = -1
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.name === 'LinkMark' && state.sliceDoc(child.from, child.to) === ']') {
      textEnd = child.from
      break
    }
  }
  if (textEnd < 0) return true
  const textStart = state.sliceDoc(node.from, node.from + 2) === '![' ? node.from + 2 : node.from + 1
  if (pos < textStart) return true
  return side === 1 ? pos >= textEnd : pos > textEnd
}

/** True if a place is in code, math, HTML, a link's address or the like, inline or as a block. */
function noColorAt(state: EditorState, pos: number, side: -1 | 1): boolean {
  for (let node: TreeNode | null = parsedTree(state).resolveInner(pos, side) as TreeNode; node; node = node.parent as TreeNode | null) {
    if (NO_COLOR_INLINE.has(node.name)) return true
    if (LINKS.has(node.name) && cutsLink(state, node, pos, side)) return true
  }
  return false
}

/** The outermost inline code, math or link that a place lies strictly inside, if any. */
function inlineAtomAround(state: EditorState, pos: number, side: -1 | 1): { from: number; to: number } | null {
  let atom: TreeNode | null = null
  for (let node: TreeNode | null = parsedTree(state).resolveInner(pos, side) as TreeNode; node; node = node.parent as TreeNode | null) {
    if ((node.name === 'InlineCode' || node.name === 'InlineMath' || node.name === 'URL' || LINKS.has(node.name)) && node.from < pos && pos < node.to) atom = node
  }
  return atom
}

/** True if a place is in a table. */
function inTable(state: EditorState, pos: number): boolean {
  for (let node: { name: string; parent: unknown } | null = parsedTree(state).resolveInner(pos, 1); node; node = node.parent as typeof node) {
    if (node.name === 'Table') return true
  }
  return false
}

/** True if a place is in a code, math, HTML or table block, or the like. */
function inBlockWithoutColor(state: EditorState, pos: number): boolean {
  for (let node: { name: string; parent: unknown } | null = parsedTree(state).resolveInner(pos, 1); node; node = node.parent as typeof node) {
    if (NO_COLOR_BLOCKS.has(node.name)) return true
  }
  return false
}

/**
 * The color of a selection over several lines, one span to a line. If each
 * line already has just this color, it is taken away instead.
 */
function colorLines(state: EditorState, from: number, to: number, color: string | null, background = false): { changes: ChangeSpec; range: SelectionRange } {
  const value = color === null ? null : textColorValue(color, background)
  return styledLines(state, from, to, (texts) => {
    const off = value === null || texts.every((text) => {
      const own = colorSpans(text, background).find((span) => span.from === 0 && span.to === text.length)
      return own && own.color.replace(/\s+/g, '') === value.replace(/\s+/g, '')
    })
    const open = color === null ? '' : textColorOpen(color, background)
    return texts.map((text) => {
      const plain = withoutColors(text, background)
      return off ? plain : open + plain + TEXT_COLOR_CLOSE
    })
  }, background)
}

function styledLines(
  state: EditorState, from: number, to: number,
  style: (texts: string[]) => string[], background?: boolean
): { changes: ChangeSpec; range: SelectionRange } {
  const { doc } = state
  // Each line's part, with the spans that cross its edges cut there.
  const parts: { line: { from: number; to: number }; text: string; from: number; to: number }[] = []
  for (let number = doc.lineAt(from).number; number <= doc.lineAt(to).number; number++) {
    const line = doc.line(number)
    let start = Math.max(from, line.from) - line.from
    let end = Math.min(to, line.to - lineEndMarks(line.text)) - line.from
    if (start === 0) start += LINE_MARKS.exec(line.text)?.[0].length ?? 0
    // Inline code or math that runs over a line break stays whole: an edge
    // inside it moves out past it.
    const first = inlineAtomAround(state, line.from + start, 1)
    if (first) start = first.to - line.from + (/^[ \t]*/.exec(line.text.slice(first.to - line.from))?.[0].length ?? 0)
    const last = inlineAtomAround(state, line.from + end, -1)
    if (last) end = last.from - line.from - (/[ \t]*$/.exec(line.text.slice(0, last.from - line.from))?.[0].length ?? 0)
    if (start >= end || !line.text.slice(start, end).trim()) continue
    if (inBlockWithoutColor(state, line.from + start)) continue
    // The `===` or `---` under a heading stays as it is.
    if (/^[ \t]*(?:=+|-+)[ \t]*$/.test(line.text.slice(start))) continue
    const cut = (background === undefined ? null : cutCrossingSpans(line.text, start, end, background)) ?? { text: line.text, from: start, to: end }
    parts.push({ line, ...cut })
  }
  const middles = style(parts.map((part) => part.text.slice(part.from, part.to)))
  const changes = state.changes(
    parts.map((part, index) => ({
      from: part.line.from,
      to: part.line.to,
      insert: part.text.slice(0, part.from) + middles[index] + part.text.slice(part.to)
    }))
  )
  if (!parts.length) return { changes, range: EditorSelection.range(from, to) }
  // From the start of the first line's new text to the end of the last's.
  const first = parts[0]
  const last = parts[parts.length - 1]
  const start = changes.mapPos(first.line.from, -1) + first.from
  const end = changes.mapPos(last.line.from, -1) + last.from + middles[middles.length - 1].length
  return { changes, range: EditorSelection.range(start, end) }
}

/**
 * The color spans that a selection range takes in or touches: for a cursor,
 * those it is in, its tags counted, or right at the edge of; for a range,
 * those with any of their text or tags in it.
 */
function spansTouching(state: EditorState, range: SelectionRange, background = false): { line: number; span: ReturnType<typeof colorSpans>[number] }[] {
  const found: { line: number; span: ReturnType<typeof colorSpans>[number] }[] = []
  const first = state.doc.lineAt(range.from).number
  const last = state.doc.lineAt(range.to).number
  for (let number = first; number <= last; number++) {
    const line = state.doc.line(number)
    for (const span of colorSpans(line.text, background)) {
      const from = line.from + span.from
      const to = line.from + span.to
      if (range.empty ? from <= range.from && range.from <= to : from < range.to && range.from < to) found.push({ line: line.from, span })
    }
  }
  return found
}

/** Whether there is color to take away from the selection: a color span it touches. */
export function hasTextColor(state: EditorState, background = false): boolean {
  return state.selection.ranges.some((range) => spansTouching(state, range, background).length > 0)
}

/**
 * Takes the color away from the selected text, cutting the spans it is
 * part of around it, or, for a cursor, from the whole span the cursor is
 * in, even on its tags or at its edge, where live preview hides the tags.
 */
export function removeTextColor(state: EditorState, background = false): TransactionSpec {
  // A cursor on a tag or at the edge of a span moves into the span first.
  const ranges = state.selection.ranges.map((range) => {
    if (!range.empty) return range
    const around = spansTouching(state, range, background).pop()
    if (!around) return range
    const at = Math.min(Math.max(range.from, around.line + around.span.openTo), around.line + around.span.closeFrom)
    return EditorSelection.cursor(at)
  })
  const inside = state.update({ selection: EditorSelection.create(ranges, state.selection.mainIndex) }).state
  return textColor(inside, null, background)
}

/** The color of the selection's text, if all of it has one color from the menus. */
export function selectedTextColor(state: EditorState): string | null {
  const { main } = state.selection
  const line = state.doc.lineAt(main.from)
  const span = colorSpans(line.text)
    .filter((span) => line.from + span.openTo <= main.from && main.to <= line.from + span.closeFrom)
    .pop()
  return /^var\(--color-([\w-]+)\)$/.exec(span?.color.replace(/\s+/g, '') ?? '')?.[1] ?? null
}

// ---------------------------------------------------------------------------
// Centering
// ---------------------------------------------------------------------------

/** Quote marks and indentation at the start of a line. */
const QUOTE_LEAD = /^[ \t]*(?:>[ \t]?)*/

/** True if a line has nothing but its quote marks. */
const isBlankLine = (text: string): boolean => text.slice(QUOTE_LEAD.exec(text)?.[0].length ?? 0).trim() === ''

/** The innermost centered block that holds all of the main selection, as its two tags. */
export function centeredBlockAt(state: EditorState): ReturnType<typeof centerPairs>[number] | null {
  const { from, to } = state.selection.main
  const holding = centerPairs(state).filter(([open, close]) => open.to <= from && to <= close.from)
  return holding.pop() ?? null
}

/**
 * Centers the paragraphs of the selection: a tag line before and after,
 * with a blank line between each tag and the text, as CommonMark needs. In
 * a centered block, takes its tags away again.
 */
function toggleCenter(state: EditorState): TransactionSpec {
  if (!parsedThroughSelection(state)) return { userEvent: 'input.format' }
  const block = centeredBlockAt(state)
  const { doc } = state
  if (block) {
    const [open, close] = block
    const openLine = doc.lineAt(open.from)
    const closeLine = doc.lineAt(close.from)
    // Each tag goes with its line, and with the blank line that keeps it from the text.
    let removeFrom = openLine.from
    let removeTo = Math.min(doc.length, openLine.to + 1)
    if (openLine.number < doc.lines) {
      const next = doc.line(openLine.number + 1)
      if (next.number < closeLine.number && isBlankLine(next.text)) removeTo = Math.min(doc.length, next.to + 1)
    }
    // A list marker before the opening tag stays, and the text comes up to it.
    if (!/^[ \t>]*$/.test(doc.sliceString(openLine.from, open.from))) {
      removeFrom = open.from
      let line = doc.line(openLine.number + 1)
      while (line.number < closeLine.number && isBlankLine(line.text)) line = doc.line(line.number + 1)
      removeTo = line.number < closeLine.number ? line.from + (/^[ \t>]*/.exec(line.text)?.[0].length ?? 0) : openLine.to
    }
    let closeFrom = closeLine.from
    const closeTo = closeLine.to
    if (closeLine.number > 1) {
      const previous = doc.line(closeLine.number - 1)
      if (previous.number > openLine.number && isBlankLine(previous.text) && previous.from >= removeTo) closeFrom = previous.from
    }
    // Without a line after the closing tag, the line break before it goes instead.
    const changes: ChangeSpec[] = [{ from: removeFrom, to: removeTo }]
    if (closeTo < doc.length) changes.push({ from: closeFrom, to: closeTo + 1 })
    else changes.push({ from: Math.max(removeTo, closeFrom - 1), to: closeTo })
    const changeSet = state.changes(changes)
    return { changes: changeSet, selection: state.selection.map(changeSet), userEvent: 'input.format' }
  }

  const lines = selectedLines(state).map((number) => doc.line(number))
  let first = lines[0]
  let last = lines[lines.length - 1]
  const lead = QUOTE_LEAD.exec(first.text)?.[0] ?? ''
  const blank = lead.trimEnd()
  // A blank line inside a code, math, HTML or table block is part of that
  // block, which is centered whole below; in front matter nothing happens.
  const insideWhole = (pos: number): boolean => {
    for (let node: { name: string; from: number; to: number; parent: unknown } | null = parsedTree(state).resolveInner(pos, 1); node; node = node.parent as typeof node) {
      if (WHOLE_BLOCKS.has(node.name) && node.from < pos) return true
    }
    return false
  }
  const frontMatter = /^---[ \t]*\n(?:[^\n]*\n)*?(?:---|\.\.\.)[ \t]*(?=\n|$)/.exec(doc.sliceString(0, Math.min(doc.length, 20000)))
  if (lines.every((line) => isBlankLine(line.text)) && frontMatter && first.from < frontMatter[0].length) return { userEvent: 'input.format' }
  if (lines.every((line) => isBlankLine(line.text)) && !lines.some((line) => insideWhole(line.from))) {
    // Nothing to center yet: an empty centered block, with the cursor inside.
    const insert = `${lead}${CENTER_OPEN_TAG}\n${blank}\n${lead}\n${blank}\n${lead}${CENTER_CLOSE_TAG}`
    const cursor = first.from + `${lead}${CENTER_OPEN_TAG}\n${blank}\n${lead}`.length
    return { changes: { from: first.from, to: first.to, insert }, selection: EditorSelection.cursor(cursor), userEvent: 'input.format' }
  }
  // The whole paragraphs the selection is in.
  // A neighbouring line only joins if it is in the same quote as the line it joins.
  // A callout's header stays first in its quote, outside the block.
  const calloutHeader = (text: string): boolean => /^\[![^\]]+\]/.test(text.slice(QUOTE_LEAD.exec(text)?.[0].length ?? 0))
  const partOfParagraph = (text: string): boolean =>
    !isBlankLine(text) && !calloutHeader(text) && readCenterTag(text.slice(QUOTE_LEAD.exec(text)?.[0].length ?? 0)) === null
  const quoteDepth = (text: string): number => (QUOTE_LEAD.exec(text)?.[0].match(/>/g) ?? []).length
  if (calloutHeader(first.text)) {
    // The body starts at the first line in the callout with text, past
    // any blank `>` lines; a callout with no body stays as it is.
    const depth = quoteDepth(first.text)
    let number = first.number + 1
    while (number <= doc.lines && quoteDepth(doc.line(number).text) >= depth && isBlankLine(doc.line(number).text)) number++
    const body = number <= doc.lines && quoteDepth(doc.line(number).text) >= depth && partOfParagraph(doc.line(number).text)
    if (first.number === last.number) {
      if (!body) return { userEvent: 'input.format' }
      first = last = doc.line(number)
    } else {
      if (number > last.number) return { userEvent: 'input.format' }
      first = doc.line(number)
    }
  }
  const joins = (line: string, neighbour: string): boolean =>
    partOfParagraph(line) && partOfParagraph(neighbour) && quoteDepth(line) === quoteDepth(neighbour)
  // A plain line right under a quoted one, without `>`, still belongs to
  // its paragraph in the quote (a lazy continuation).
  // The syntax tree says whether the lower line goes on a paragraph that
  // started above it.
  const lazy = (upperNumber: number, lowerNumber: number): boolean => {
    const upper = doc.line(upperNumber)
    const lower = doc.line(lowerNumber)
    if (quoteDepth(lower.text) >= quoteDepth(upper.text) || isBlankLine(lower.text)) return false
    const at = lower.from + (/^[ \t]*/.exec(lower.text)?.[0].length ?? 0)
    for (let node: { name: string; from: number; parent: unknown } | null = parsedTree(state).resolveInner(at, 1); node; node = node.parent as typeof node) {
      if (node.name === 'Paragraph') return node.from <= upper.to && node.from < lower.from
    }
    return false
  }
  while (first.number > 1) {
    const previous = doc.line(first.number - 1).text
    if (!joins(first.text, previous) && !lazy(first.number - 1, first.number)) break
    first = doc.line(first.number - 1)
  }
  while (last.number < doc.lines) {
    const next = doc.line(last.number + 1).text
    if (!joins(last.text, next) && !lazy(last.number, last.number + 1)) break
    last = doc.line(last.number + 1)
  }
  // A code, math, HTML or table block goes in whole, never cut by a tag.
  for (let grown = true; grown; ) {
    grown = false
    for (const pos of [first.from, last.to]) {
      for (let node: { name: string; from: number; to: number; parent: unknown } | null = parsedTree(state).resolveInner(pos, pos === first.from ? 1 : -1); node; node = node.parent as typeof node) {
        if (!WHOLE_BLOCKS.has(node.name)) continue
        if (node.from < first.from) {
          first = doc.lineAt(node.from)
          grown = true
        }
        if (node.to > last.to) {
          last = doc.lineAt(node.to)
          grown = true
        }
      }
    }
    // Tags before a list item's marker go round the whole item, so that
    // what comes in it after a blank line stays in it.
    for (let number = first.number; number <= last.number; number++) {
      const line = doc.line(number)
      const at = line.from + (QUOTE_LEAD.exec(line.text)?.[0].length ?? 0)
      if (!/^(?:[-*+]|\d+[.)])(?:[ \t]|$)/.test(doc.sliceString(at, line.to))) continue
      for (let node: { name: string; from: number; to: number; parent: unknown } | null = parsedTree(state).resolveInner(at, 1); node; node = node.parent as typeof node) {
        if (node.name !== 'ListItem' || node.from !== at) continue
        if (node.to > last.to) {
          last = doc.lineAt(node.to)
          grown = true
        }
        break
      }
    }
  }
  // Front matter has to stay at the very start of the note.
  const front = frontMatter
  if (front && first.from < front[0].length) {
    let next = doc.lineAt(front[0].length).number + 1
    while (next <= last.number && isBlankLine(doc.line(next).text)) next++
    if (next > last.number) return { userEvent: 'input.format' }
    first = doc.line(next)
  }
  // Tags pair only in one container: a stretch over quotes of different
  // depths becomes one block for each run of lines at one depth.
  const runs: { first: number; last: number }[] = []
  let parted = false
  let afterBlank = false
  // The block a line is in, of those that stay whole.
  const wholeBlockAt = (pos: number): { from: number; to: number } | null => {
    for (let node: { name: string; from: number; to: number; parent: unknown } | null = parsedTree(state).resolveInner(pos, 1); node; node = node.parent as typeof node) {
      if (WHOLE_BLOCKS.has(node.name)) return node
    }
    return null
  }
  // The list item or quote that tags at the start of a line's text would
  // be in (a list item's own marker is outside it), or the whole note.
  const containerOf = (n: number): { from: number; to: number } => {
    const line = doc.line(n)
    const pos = line.from + (QUOTE_LEAD.exec(line.text)?.[0].length ?? 0)
    for (let node: { name: string; from: number; to: number; parent: unknown } | null = parsedTree(state).resolveInner(pos, 1); node; node = node.parent as typeof node) {
      if ((node.name === 'ListItem' || node.name === 'Blockquote') && node.from < pos) return node
    }
    return { from: 0, to: doc.length }
  }
  // A line in a list item or quote within the run's own container, which
  // the run's tags go round whole even after a blank line.
  const nestedDeeper = (runFirst: number, n: number): boolean => {
    const outer = containerOf(runFirst)
    const inner = containerOf(n)
    return inner.from >= outer.from && inner.to <= outer.to && (inner.from !== outer.from || inner.to !== outer.to)
  }
  for (let number = first.number; number <= last.number; number++) {
    const line = doc.line(number)
    const text = line.text
    const run = runs[runs.length - 1]
    // A line within such a block goes with the block's first line.
    const block = wholeBlockAt(line.from + (QUOTE_LEAD.exec(text)?.[0].length ?? 0))
    if (run && block && block.from < line.from && run.last >= doc.lineAt(block.from).number) {
      run.last = number
      continue
    }
    // A callout's header stays first in its quote: the run ends before it,
    // and the callout's body starts one of its own.
    // (A callout nested in the run's own list item goes in whole with it.)
    if (calloutHeader(text)) {
      if (run && !parted && nestedDeeper(run.first, number)) {
        run.last = number
        afterBlank = false
        continue
      }
      parted = true
      afterBlank = false
      continue
    }
    if (isBlankLine(text)) {
      // A blank line with fewer quote marks ends the quote it follows.
      if (run && quoteDepth(text) < quoteDepth(doc.line(run.last).text)) parted = true
      afterBlank = true
      continue
    }
    if (run && !afterBlank && !parted && run.last === number - 1 && lazy(number - 1, number)) {
      run.last = number
      continue
    }
    // After a blank line, a paragraph indented otherwise is in another list
    // item, or out of one: its own block.
    const leadOf = (n: number): string => QUOTE_LEAD.exec(doc.line(n).text)?.[0] ?? ''
    // A list item that starts less indented than the run is out of the
    // item the run is in, blank line or not.
    const newItem = run && /^(?:[-*+]|\d+[.)])(?:[ \t]|$)/.test(text.slice(leadOf(number).length)) && leadOf(number).length < leadOf(run.first).length
    // Nor may a line join that is out of the list item or quote the run's
    // tags go in, as a heading after a list item's paragraph is.
    const inside = (outer: { from: number; to: number }, inner: { from: number; to: number }): boolean => inner.from >= outer.from && inner.to <= outer.to
    const sameContainer =
      run &&
      !newItem &&
      inside(containerOf(run.first), containerOf(number)) &&
      (!afterBlank || leadOf(run.first) === leadOf(number) || nestedDeeper(run.first, number))
    if (run && !parted && sameContainer) run.last = number
    else runs.push({ first: number, last: number })
    parted = false
    afterBlank = false
  }
  const changeSet = state.changes(
    runs.flatMap((run) => {
      const start = doc.line(run.first)
      const end = doc.line(run.last)
      let runLead = QUOTE_LEAD.exec(start.text)?.[0] ?? lead
      // The indentation that makes indented code stays off the tags.
      let node: { name: string; parent: unknown } | null = parsedTree(state).resolveInner(start.from + runLead.length, 1)
      while (node && node.name !== 'CodeBlock') node = node.parent as typeof node
      if (node) runLead = runLead.replace(/(?: {4}|\t)$/, '')
      const runBlank = runLead.trimEnd()
      return [
        { from: start.from, insert: `${runLead}${CENTER_OPEN_TAG}\n${runBlank}\n` },
        { from: end.to, insert: `\n${runBlank}\n${runLead}${CENTER_CLOSE_TAG}` }
      ]
    })
  )
  return { changes: changeSet, selection: state.selection.map(changeSet, 1), userEvent: 'input.format' }
}
