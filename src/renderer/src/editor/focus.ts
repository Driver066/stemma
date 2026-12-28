import { syntaxTree } from '@codemirror/language'
import { RangeSetBuilder, StateField } from '@codemirror/state'
import type { EditorState, Extension, Text } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, scrollPastEnd } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import type { SyntaxNode, Tree } from '@lezer/common'
import { texHeadings } from '../../../shared/outline'
import type { FocusUnit } from '../../../shared/settings'
import type { FileKind } from './languages'

/**
 * Focus mode: the part of the file being written stays as it is and the
 * rest is dimmed. The part is the cursor's line, its block or its section:
 *
 * - In a note a block is what Markdown makes one thing of: a paragraph, a
 *   heading, a block of math or code, a table, a whole callout or quote,
 *   and in a list the item with the items under it. A section is the text
 *   under the cursor's heading, with the headings below it.
 * - In LaTeX a block is a paragraph, grown to hold the whole of any
 *   environment it opens or closes; a section is the text under the
 *   cursor's `\section` (or other sectioning command).
 * - In code a block is the function or class the cursor is in, the
 *   innermost one; a section is the outermost. Outside any, a block is the
 *   run of lines without a blank line, and a section the code between the
 *   definitions around it.
 *
 * The dimming covers the lines before and after the part, and the pictures
 * of math, plots and tables drawn among them.
 */

/** A run of whole lines, as the positions where the first starts and the last ends. */
export interface FocusRange {
  from: number
  to: number
}

/** Lines further than this from the cursor are not looked at for a block of LaTeX or plain text. */
const SCAN_LIMIT = 400

/** The run of whole lines from the line at `from` to the line at `to`. */
function lines(doc: Text, from: number, to: number): FocusRange {
  return { from: doc.lineAt(from).from, to: doc.lineAt(Math.max(from, to)).to }
}

const isBlank = (doc: Text, line: number): boolean => doc.line(line).text.trim() === ''

/** A run of lines without the blank lines at its end, short of the line `keep`. */
function trimEnd(doc: Text, range: FocusRange, keep: number): FocusRange {
  let last = doc.lineAt(range.to).number
  const first = doc.lineAt(range.from).number
  while (last > Math.max(first, keep) && isBlank(doc, last)) last--
  return { from: range.from, to: doc.line(last).to }
}

/** The lines around `line` up to the nearest blank lines, or only `line` when it is blank. */
function paragraph(doc: Text, line: number): { first: number; last: number } {
  if (isBlank(doc, line)) return { first: line, last: line }
  let first = line
  let last = line
  while (first > 1 && line - first < SCAN_LIMIT && !isBlank(doc, first - 1)) first--
  while (last < doc.lines && last - line < SCAN_LIMIT && !isBlank(doc, last + 1)) last++
  return { first, last }
}

/** Where `line` starts its text, past its indentation, for the syntax tree to be asked about. */
function textStart(doc: Text, number: number): number {
  const line = doc.line(number)
  return line.from + (line.text.length - line.text.trimStart().length)
}

// ---- Notes ----------------------------------------------------------------

const LISTS = new Set(['BulletList', 'OrderedList'])

/** The block of a note at `pos`: the node at the top of the document it is in, or in a list its item. */
function noteBlock(tree: Tree, pos: number): SyntaxNode | null {
  let top: SyntaxNode | null = null
  let item: SyntaxNode | null = null
  for (let node: SyntaxNode | null = tree.resolveInner(pos, 1); node; node = node.parent) {
    if (node.name === 'ListItem' && !item) item = node
    if (node.parent && node.parent.type.isTop) top = node
  }
  if (top && LISTS.has(top.name)) return item ?? top
  return top
}

/** The level of a heading node, or 0 for another node. */
function headingLevel(node: SyntaxNode): number {
  const match = /^(?:ATXHeading|SetextHeading)(\d)$/.exec(node.name)
  return match ? Number(match[1]) : 0
}

/** The section of a note: from the cursor's heading to the next heading at its level or above. */
function noteSection(state: EditorState, tree: Tree, pos: number): FocusRange {
  const doc = state.doc
  let start = 0
  let level = 0
  let end = doc.length
  for (let node = tree.topNode.firstChild; node; node = node.nextSibling) {
    const nodeLevel = headingLevel(node)
    if (nodeLevel === 0) continue
    if (node.from <= pos) {
      start = node.from
      level = nodeLevel
    } else if (level === 0 || nodeLevel <= level) {
      // Before the first heading, the section ends where the first one starts.
      end = node.from - 1
      break
    }
  }
  return lines(doc, start, Math.max(start, end))
}

// ---- LaTeX ----------------------------------------------------------------

/** Environments too large to be a block, which a paragraph is never grown to hold. */
const WHOLE_FILE_ENVIRONMENTS = new Set(['document'])

/** The environments a line opens and closes, in order, outside comments. */
function environmentTags(text: string): { open: boolean; name: string }[] {
  const line = text.replace(/(^|[^\\])%.*$/, '$1')
  const tags: { open: boolean; name: string }[] = []
  for (const match of line.matchAll(/\\(begin|end)\s*\{([^}]*)\}/g)) {
    if (!WHOLE_FILE_ENVIRONMENTS.has(match[2])) tags.push({ open: match[1] === 'begin', name: match[2] })
  }
  return tags
}

/** The nearest line before `line` (step -1) or after it (step 1) that is not blank, or null. */
function nextText(doc: Text, line: number, step: 1 | -1): number | null {
  for (let number = line + step, seen = 0; number >= 1 && number <= doc.lines && seen < SCAN_LIMIT; number += step, seen++) {
    if (!isBlank(doc, number)) return number
  }
  return null
}

/** A paragraph of LaTeX, grown until each environment it opens or closes is in it whole. */
function texBlock(doc: Text, line: number): FocusRange {
  let { first, last } = paragraph(doc, line)
  for (let guard = 0; guard < 20; guard++) {
    // Environments the run closes without opening, and ones it opens without closing.
    let unopened = 0
    let unclosed = 0
    for (let number = first; number <= last; number++) {
      for (const tag of environmentTags(doc.line(number).text)) {
        if (tag.open) unclosed++
        else if (unclosed > 0) unclosed--
        else unopened++
      }
    }
    const before = unopened > 0 ? nextText(doc, first, -1) : null
    const after = unclosed > 0 ? nextText(doc, last, 1) : null
    if (before === null && after === null) break
    if (before !== null) first = paragraph(doc, before).first
    if (after !== null) last = paragraph(doc, after).last
  }
  return lines(doc, doc.line(first).from, doc.line(last).to)
}

/** The sectioning commands of the last LaTeX text asked about, as reading them takes the whole text. */
let texCache: { doc: Text; headings: ReturnType<typeof texHeadings> } | null = null

/** The section of a LaTeX file: from the cursor's sectioning command to the next one at its level or above. */
function texSection(doc: Text, line: number): FocusRange {
  if (texCache?.doc !== doc) texCache = { doc, headings: texHeadings(doc.toString()) }
  const { headings } = texCache
  let start = 1
  let level = 0
  let end = doc.lines
  for (const heading of headings) {
    if (heading.line <= line) {
      start = heading.line
      level = heading.level
    } else if (level === 0 || heading.level <= level) {
      end = heading.line - 1
      break
    }
  }
  return lines(doc, doc.line(start).from, doc.line(Math.max(start, end)).to)
}

// ---- Code -----------------------------------------------------------------

/** The nodes that are a function or class, in Python and C++. */
export const DEFINITIONS: ReadonlySet<string> = new Set([
  'MethodDeclaration', 'ConstructorDeclaration', 'CompactConstructorDeclaration',
  'ClassDeclaration', 'InterfaceDeclaration', 'RecordDeclaration', 'EnumDeclaration',
  'FunctionDefinition',
  'ClassDefinition',
  'ClassSpecifier',
  'StructSpecifier',
  'UnionSpecifier',
  'EnumSpecifier'
])

/** Nodes that hold a definition with what belongs to it: its decorators, or its template line. */
const WRAPPERS = new Set(['DecoratedStatement', 'TemplateDeclaration'])

/** The definition a node holds, as a child, when it is a wrapper or a C++ declaration such as `class A { … };`. */
function heldDefinition(node: SyntaxNode): SyntaxNode | null {
  if (!WRAPPERS.has(node.name) && node.name !== 'Declaration') return null
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (DEFINITIONS.has(child.name)) return child
    const inner = heldDefinition(child)
    if (inner) return inner
  }
  return null
}

/** A definition with what is written around it and belongs to it: decorators, a template line, a declaration's `;`. */
function wrapped(node: SyntaxNode): SyntaxNode {
  let whole = node
  while (whole.parent && (WRAPPERS.has(whole.parent.name) || whole.parent.name === 'Declaration')) whole = whole.parent
  return whole
}

/** The functions and classes `pos` is in, the innermost first, also when it is on their decorators or template line. */
function definitionsAt(tree: Tree, pos: number): SyntaxNode[] {
  const found: SyntaxNode[] = []
  const add = (node: SyntaxNode): void => {
    const whole = wrapped(node)
    if (!found.some((each) => each.from === whole.from && each.to === whole.to)) found.push(whole)
  }
  for (let node: SyntaxNode | null = tree.resolveInner(pos, 1); node; node = node.parent) {
    if (DEFINITIONS.has(node.name)) add(node)
    else {
      const held = heldDefinition(node)
      if (held) add(held)
    }
  }
  return found
}

/** The top-level functions and classes of a file, those in its C++ namespaces too. */
function topDefinitions(tree: Tree): SyntaxNode[] {
  const found: SyntaxNode[] = []
  const visit = (parent: SyntaxNode, depth: number): void => {
    for (let node = parent.firstChild; node; node = node.nextSibling) {
      if (DEFINITIONS.has(node.name) || heldDefinition(node)) found.push(node)
      // The definitions in a C++ namespace count as being at the top.
      else if (node.name === 'NamespaceDefinition' && depth < 4) {
        const body = node.getChild('CompoundStatement') ?? node.getChild('DeclarationList')
        if (body) visit(body, depth + 1)
      }
    }
  }
  visit(tree.topNode, 0)
  return found
}

/** The code between the definitions before and after `line`, without blank lines at its ends. */
function codeBetween(doc: Text, tree: Tree, line: number): FocusRange {
  let first = 1
  let last = doc.lines
  for (const node of topDefinitions(tree)) {
    const start = doc.lineAt(node.from).number
    const end = doc.lineAt(node.to).number
    if (end < line) first = end + 1
    else if (start > line) {
      last = start - 1
      break
    }
  }
  while (first < line && isBlank(doc, first)) first++
  while (last > line && isBlank(doc, last)) last--
  return lines(doc, doc.line(first).from, doc.line(Math.max(first, last)).to)
}

// ---- The part in focus ----------------------------------------------------

/** The part of the file that focus mode leaves bright, around the main cursor. */
export function focusRange(state: EditorState, kind: FileKind, unit: FocusUnit, tree: Tree = syntaxTree(state)): FocusRange {
  const doc = state.doc
  const head = state.selection.main.head
  const line = doc.lineAt(head)
  if (unit === 'line') return { from: line.from, to: line.to }
  const at = textStart(doc, line.number)
  if (kind === 'markdown') {
    if (unit === 'section') return trimEnd(doc, noteSection(state, tree, at), line.number)
    const block = noteBlock(tree, at)
    if (!block) return { from: line.from, to: line.to }
    // Some blocks end after the line break of their last line.
    const end = block.to > block.from && doc.sliceString(block.to - 1, block.to) === '\n' ? block.to - 1 : block.to
    return lines(doc, block.from, end)
  }
  if (kind === 'latex') return unit === 'section' ? trimEnd(doc, texSection(doc, line.number), line.number) : texBlock(doc, line.number)
  if (kind === 'python' || kind === 'cpp' || kind === 'java') {
    const definitions = isBlank(doc, line.number) ? definitionsAt(tree, head) : definitionsAt(tree, at)
    const chosen = unit === 'block' ? definitions[0] : definitions[definitions.length - 1]
    if (chosen) return trimEnd(doc, lines(doc, chosen.from, chosen.to), line.number)
    if (unit === 'section') return codeBetween(doc, tree, line.number)
  }
  const { first, last } = paragraph(doc, line.number)
  return lines(doc, doc.line(first).from, doc.line(last).to)
}

// ---- The editor -----------------------------------------------------------

/** A selection can grow outside the cursor's unit, or span disjoint lines with multiple cursors. */
export function lineInFocus(state: EditorState, unit: FocusRange, line: FocusRange): boolean {
  if (line.to >= unit.from && line.from <= unit.to) return true
  // CodeMirror keeps ranges in order. Find the first one that doesn't end before this line.
  const ranges = state.selection.ranges
  let low = 0
  let high = ranges.length
  while (low < high) {
    const mid = (low + high) >>> 1
    const range = ranges[mid]
    if (range.to < line.from || (range.to === line.from && !range.empty)) low = mid + 1
    else high = mid
  }
  return low < ranges.length && ranges[low].from <= line.to
}

const dimmedLine = Decoration.line({ class: 'cm-focus-dim' })

/** The attribute that dims a picture of math, a plot or a table drawn among the lines. */
const DIM_ATTRIBUTE = 'data-focus-dim'

/**
 * Dims the lines away from the part in focus and the pictures among them.
 * Lines take a class, so that nothing is redrawn as the cursor moves and a
 * click lands where it was aimed; the pictures, which belong to other
 * parts of the editor, take an attribute once they are drawn.
 */
function dimmer(part: StateField<FocusRange>) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      constructor(private readonly view: EditorView) {
        this.decorations = this.build()
        this.markPictures()
      }
      update(update: ViewUpdate): void {
        // Extending a selection can move its edge without changing the cursor's block.
        const changedSelection = update.selectionSet && (!update.state.selection.main.empty || !update.startState.selection.main.empty ||
          update.state.selection.ranges.length > 1 || update.startState.selection.ranges.length > 1)
        if (update.docChanged || update.viewportChanged || changedSelection || update.state.field(part) !== update.startState.field(part)) {
          this.decorations = this.build()
        }
        // Any update may draw a picture afresh.
        this.markPictures()
      }
      private build(): DecorationSet {
        const { state } = this.view
        const range = state.field(part)
        const builder = new RangeSetBuilder<Decoration>()
        // The lines drawn, which can be more than those in sight.
        const { from, to } = this.view.viewport
        for (let pos = from; pos <= to; ) {
          const line = state.doc.lineAt(pos)
          if (!lineInFocus(state, range, line)) builder.add(line.from, line.from, dimmedLine)
          pos = line.to + 1
        }
        return builder.finish()
      }
      private markPictures(): void {
        this.view.requestMeasure({
          key: this,
          read: () => null,
          write: () => {
            const range = this.view.state.field(part, false)
            if (!range) return
            for (const child of Array.from(this.view.contentDOM.children)) {
              if (child.classList.contains('cm-line')) continue
              let pos: number
              try {
                pos = this.view.posAtDOM(child)
              } catch {
                continue
              }
              // A table whose cell is being edited stays bright, as the line being written would.
              const editing = child.querySelector('.cm-table-cell-active') !== null
              child.toggleAttribute(DIM_ATTRIBUTE, !editing && !lineInFocus(this.view.state, range, this.view.state.doc.lineAt(pos)))
            }
          }
        })
      }
      destroy(): void {
        for (const child of Array.from(this.view.contentDOM.querySelectorAll(`[${DIM_ATTRIBUTE}]`))) child.removeAttribute(DIM_ATTRIBUTE)
      }
    },
    { decorations: (plugin) => plugin.decorations }
  )
}

/** How long after a press of the mouse a moved cursor counts as placed by it. */
const POINTER_GRACE_MS = 600

/** Keeps the line of the cursor in the middle of the editor as the text changes or the cursor moves by key. */
const typewriter = ViewPlugin.fromClass(
  class {
    private frame = 0
    /** When the mouse was last pressed in the editor, as widgets that place the cursor do not say it was a click. */
    private pressed = -Infinity
    private readonly onPress = (): void => {
      this.pressed = performance.now()
    }
    constructor(private readonly view: EditorView) {
      // Caught on the way down, before a picture of math or a plot handles the press itself.
      view.dom.addEventListener('mousedown', this.onPress, true)
    }
    update(update: ViewUpdate): void {
      if (!update.docChanged && !update.selectionSet) return
      // A click places the cursor where the eye already is; the text should not move from under it.
      if (update.transactions.some((tr) => tr.isUserEvent('select.pointer'))) return
      if (!update.docChanged && performance.now() - this.pressed < POINTER_GRACE_MS) return
      if (!update.view.hasFocus || this.frame) return
      this.frame = requestAnimationFrame(() => {
        this.frame = 0
        const { view } = this
        // Moving the text while an input method composes would disturb it; the end of composing moves it.
        if (view.composing) return
        view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head, { y: 'center' }) })
      })
    }
    destroy(): void {
      cancelAnimationFrame(this.frame)
      this.view.dom.removeEventListener('mousedown', this.onPress, true)
    }
  }
)

export interface FocusOptions {
  kind: FileKind
  unit: FocusUnit
  typewriter: boolean
}

function focusDimming(kind: FileKind, unit: FocusUnit): Extension {
  const part = StateField.define<FocusRange>({
    create: (state) => focusRange(state, kind, unit),
    update(value, tr) {
      // The tree grows as it is parsed further, which can make the block larger.
      if (!tr.docChanged && !tr.selection && syntaxTree(tr.state) === syntaxTree(tr.startState)) return value
      const range = focusRange(tr.state, kind, unit)
      return range.from === value.from && range.to === value.to ? value : range
    }
  })
  return [part, dimmer(part), EditorView.editorAttributes.of({ class: 'cm-focus-mode' })]
}

/** Focus mode for an editor of a file of `kind`. */
export function focusMode({ kind, unit, typewriter: centered }: FocusOptions): Extension {
  return [focusDimming(kind, unit), centered ? [typewriter, scrollPastEnd()] : []]
}

/** The notebook dims whole cells and provides the space to scroll past the last one. */
export function cellFocus(line: boolean, centered: boolean): Extension {
  return [line ? focusDimming('text', 'line') : [], centered ? typewriter : []]
}
