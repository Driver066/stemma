import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { Facet, StateField } from '@codemirror/state'
import type { EditorState, Range } from '@codemirror/state'
import { linter } from '@codemirror/lint'
import type { Diagnostic } from '@codemirror/lint'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { isTexReference, labelsIn, planEquations, REFERENCE, referenceText, resolveReferences } from '../../../shared/equations'
import type { EquationPlan } from '../../../shared/equations'
import { outlineOf } from '../../../shared/outline'
import { cellBars } from '../../../shared/tableRows'
import { t } from '../i18n'
import katex from '../katex'
import { macrosChanged } from './noteMath'
import { headingPathAt } from './headingPath'
import { noteCell, noteChanged, notePath } from './notePath'
import { selectionTouches } from './reading'

/**
 * The numbers of a note's display math in the editor (equations.ts says
 * which formulas get one), and `\eqref{…}` and `\ref{…}` written in the
 * text, shown as the number they refer to while the cursor is elsewhere.
 * A click on such a number goes to its formula.
 */

/** A formula's TeX, without the quote marks of lines inside a quote, and whether it is display math. */
export function formulaSource(state: EditorState, node: SyntaxNode): { tex: string; display: boolean } | null {
  const marks = node.getChildren('MathMark')
  if (marks.length !== 2) return null
  const { doc } = state
  const pieces: [number, number][] = []
  let at = marks[0].to
  for (const quote of node.getChildren('QuoteMark')) {
    if (quote.from < at || quote.to > marks[1].from) continue
    pieces.push([at, quote.from])
    at = /[ \t]/.test(doc.sliceString(quote.to, quote.to + 1)) ? quote.to + 1 : quote.to
  }
  pieces.push([at, marks[1].from])
  const tex = pieces.map(([start, end]) => doc.sliceString(start, end)).join('')
  if (tex.trim() === '') return null
  return { tex, display: marks[0].to - marks[0].from === 2 }
}

interface Numbers {
  plan: EquationPlan
  /** The index in the plan of each display formula, by where it starts. */
  index: Map<number, number>
  /** Where the formula that has each label starts. */
  places: Map<string, number>
  /** The display formulas' TeX and where each starts, in order. */
  formulas: { tex: string; from: number }[]
  /** Each label outside this editor and its index in the whole plan. */
  away: Map<string, number>
}

type Surroundings = { before: Numbers['formulas']; after: Numbers['formulas'] }

/** A notebook's other Markdown cells, excluding code, raw cells and kernel output. */
interface OtherCells {
  around(): Surroundings
  follow(label: string): boolean
}

export const notebookEquations = Facet.define<OtherCells, OtherCells | null>({
  combine: (values) => values[0] ?? null
})

/** The display formulas of `state`'s own text, in order. */
export function displayFormulas(state: EditorState): { tex: string; from: number }[] {
  // All of the note, so that the numbers count every formula before; a long
  // note still being parsed is numbered again when its tree is complete.
  const tree = ensureSyntaxTree(state, state.doc.length, 40) ?? syntaxTree(state)
  const formulas: { tex: string; from: number }[] = []
  tree.iterate({
    enter(ref) {
      if (ref.name !== 'InlineMath' && ref.name !== 'BlockMath') return
      const source = formulaSource(state, ref.node)
      if (source?.display) formulas.push({ tex: source.tex, from: ref.from })
      return false
    }
  })
  return formulas
}

/**
 * The formulas of the note around a table cell's editor, before and after
 * the cell, from the note's own numbers. The note has yet to get the cell's
 * latest edit, but the bar after the cell is where its old text ends.
 */
function aroundCell(state: EditorState): Surroundings {
  const cell = state.facet(noteCell)
  const outer = (cell?.main.state ?? state).facet(notebookEquations)?.around() ?? { before: [], after: [] }
  const numbers = cell?.main.state.field(equationField, false)
  if (!cell || !numbers) return outer
  const start = cell.start()
  const line = cell.main.state.doc.lineAt(start)
  const bar = cellBars(line.text).find((at) => line.from + at >= start)
  const end = bar === undefined ? line.to : line.from + bar
  return {
    before: [...outer.before, ...numbers.formulas.filter((formula) => formula.from < start)],
    after: [...numbers.formulas.filter((formula) => formula.from >= end), ...outer.after]
  }
}

function numbersOf(state: EditorState): Numbers {
  const own = displayFormulas(state)
  // In a table cell's editor the numbers go on from the note's formulas before the cell.
  const { before, after } = aroundCell(state)
  const formulas = [...before, ...own, ...after]
  const plan = planEquations(formulas.map((formula) => formula.tex))
  const index = new Map<number, number>()
  own.forEach((formula, at) => index.set(formula.from, before.length + at))
  const places = new Map<string, number>()
  const away = new Map<string, number>()
  formulas.forEach((formula, at) => {
    const mine = at >= before.length && at < before.length + own.length
    for (const name of labelsIn(formula.tex)) {
      if (places.has(name) || away.has(name)) continue
      if (mine) places.set(name, formula.from)
      else away.set(name, at)
    }
  })
  return { plan, index, places, formulas: own, away }
}

export const equationField = StateField.define<Numbers>({
  create: numbersOf,
  update(value, transaction) {
    return transaction.docChanged ||
      syntaxTree(transaction.startState) !== syntaxTree(transaction.state) ||
      transaction.effects.some((effect) => effect.is(macrosChanged) || effect.is(noteChanged))
      ? numbersOf(transaction.state)
      : value
  }
})

/**
 * The TeX to typeset for the formula at `from`: for display math with its
 * number, and for any math with its references written out.
 */
export function numberedTex(state: EditorState, from: number, tex: string, display: boolean): string {
  const numbers = state.field(equationField, false)
  if (!numbers) return tex
  const at = display ? numbers.index.get(from) : undefined
  return at !== undefined ? (numbers.plan.display[at] ?? tex) : resolveReferences(tex, numbers.plan.labels)
}

/** A formula of the note that has a label: for the suggestions after `\eqref{` and for the preview of a reference. */
export interface LabeledFormula {
  label: string
  /** What `\eqref` to it shows, as "(3)". */
  eqref: string
  /** What `\ref` to it shows, as "3". */
  ref: string
  /** Its TeX with its number, to typeset as display math. */
  tex: string
  /** Where it starts, in the note (around a table cell's editor, in that note). */
  from: number
  /** In a different notebook cell: reveal that cell instead of moving this editor's cursor. */
  reveal?: () => void
  /** The headings it is under, as written, outermost first. */
  headings: string[]
}

/** The labeled formulas of the note `state` is of, or is a table cell of, in the order of the note. */
export function labeledFormulas(state: EditorState): LabeledFormula[] {
  const home = state.facet(noteCell)?.main.state ?? state
  const numbers = home.field(equationField, false)
  if (!numbers || (!numbers.places.size && !numbers.away.size)) return []
  const outline = outlineOf(home.facet(notePath)(), home.doc.toString())
  const labels = numbers.plan.labels
  const ordered: { label: string; at: number; from?: number }[] = []
  for (const [label, from] of numbers.places) {
    const at = numbers.index.get(from)
    if (at !== undefined) ordered.push({ label, at, from })
  }
  const others = home.facet(notebookEquations)
  if (others) {
    for (const [label, at] of numbers.away) ordered.push({ label, at })
    ordered.sort((a, b) => a.at - b.at)
  }
  return ordered.map(({ label, at, from }) => ({
    label,
    eqref: referenceText('eqref', label, labels),
    ref: referenceText('ref', label, labels),
    tex: numbers.plan.display[at],
    from: from ?? 0,
    reveal: from === undefined ? () => others?.follow(label) : undefined,
    headings: from === undefined ? [] : headingPathAt(outline, home.doc.lineAt(from).number).map((heading) => heading.markup)
  }))
}

/** What `\eqref{…}` or `\ref{…}` in the text shows, and where its formula is. */
class ReferenceWidget extends WidgetType {
  constructor(
    /** The label referred to. */
    readonly label: string,
    readonly text: string,
    readonly target: number | null,
    /**
     * The label, when its formula is in the note around a table cell's
     * editor rather than in the editor: looked up in the note when clicked,
     * as the note's positions move with each edit of the cell.
     */
    readonly away: string | null = null
  ) {
    super()
  }

  eq(other: ReferenceWidget): boolean {
    return other.label === this.label && other.text === this.text && other.target === this.target && other.away === this.away
  }

  toDOM(view: EditorView): HTMLElement {
    const span = document.createElement('span')
    span.className = this.target === null && this.away === null ? 'cm-equation-ref cm-equation-ref-missing' : 'cm-equation-ref'
    // For the preview of its formula.
    span.dataset.label = this.label
    // A tag of its own may be TeX, typeset as the formula's number is.
    if (isTexReference(this.text)) katex.render(`\\text{${this.text}}`, span, { throwOnError: false, strict: false, trust: false })
    else span.textContent = this.text
    span.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return
      event.preventDefault()
      const cell = this.away === null ? null : view.state.facet(noteCell)
      const target = cell?.main.state.field(equationField, false)?.places.get(this.label)
      if (cell && target !== undefined) {
        // A formula outside the table cell: in the note, which leaves the table.
        cell.main.dispatch({ selection: { anchor: target }, userEvent: 'select.reveal', effects: EditorView.scrollIntoView(target, { y: 'center' }) })
        cell.main.focus()
      } else if (this.away !== null) {
        const home = cell?.main.state ?? view.state
        // The notebook's mousedown handler would reselect the cell we just left.
        if (home.facet(notebookEquations)?.follow(this.away)) event.stopPropagation()
        return
      } else if (this.target === null) {
        // Nowhere to go: the source shows, to be put right.
        view.dispatch({ selection: { anchor: view.posAtDOM(span) + 1 } })
      } else {
        view.dispatch({ selection: { anchor: this.target }, userEvent: 'select.reveal', effects: EditorView.scrollIntoView(this.target, { y: 'center' }) })
      }
      view.focus()
    })
    return span
  }

  ignoreEvent(): boolean {
    return true
  }
}

/** True if the text before a command ends in an odd run of backslashes, so the command's own is escaped. */
function escaped(before: string): boolean {
  return (/\\*$/.exec(before)?.[0].length ?? 0) % 2 === 1
}

/** Kinds of node whose text is not prose, where `\eqref` is not a reference. */
const NOT_PROSE = /^(?:InlineCode|FencedCode|CodeBlock|InlineMath|BlockMath|HTMLBlock|PageBreak|PercentComment|PercentCommentBlock|FrontMatter|URL|WikiLink|Embed)$/

function buildReferences(view: EditorView): DecorationSet {
  const { state } = view
  const numbers = state.field(equationField, false)
  if (!numbers) return Decoration.none
  const decorations: Range<Decoration>[] = []
  for (const { from, to } of view.visibleRanges) {
    const text = state.doc.sliceString(from, to)
    for (const match of text.matchAll(REFERENCE)) {
      // A replacement cannot span lines from a view plugin.
      if (match[0].includes('\n')) continue
      const start = from + (match.index ?? 0)
      if (escaped(state.doc.sliceString(Math.max(0, start - 64), start))) continue
      const end = start + match[0].length
      let prose = true
      for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(start, 1); node; node = node.parent) {
        if (NOT_PROSE.test(node.name)) {
          prose = false
          break
        }
      }
      if (!prose || selectionTouches(state, start, end)) continue
      const name = match[2].trim()
      const here = numbers.places.get(name)
      const away = here === undefined && numbers.away.has(name)
      const widget = new ReferenceWidget(name, referenceText(match[1], name, numbers.plan.labels), here ?? null, away ? name : null)
      decorations.push(Decoration.replace({ widget }).range(start, end))
    }
  }
  return Decoration.set(decorations, true)
}

/** `\eqref{…}` and `\ref{…}` in the text, as the numbers they refer to. */
export const equationReferences = [
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      constructor(view: EditorView) {
        this.decorations = buildReferences(view)
      }
      update(update: ViewUpdate): void {
        if (
          update.docChanged ||
          update.viewportChanged ||
          update.selectionSet ||
          update.startState.field(equationField, false) !== update.state.field(equationField, false)
        ) {
          this.decorations = buildReferences(update.view)
        }
      }
    },
    { decorations: (plugin) => plugin.decorations }
  ),
  EditorView.baseTheme({
    '.cm-equation-ref': { color: 'var(--accent)', cursor: 'pointer' },
    '.cm-equation-ref:hover': { textDecoration: 'underline' },
    '.cm-equation-ref-missing': { color: 'var(--danger)' }
  })
]

/** Kinds of node where nothing is a reference or a label: code, comments and front matter. */
const UNCHECKED = /^(?:InlineCode|FencedCode|CodeBlock|HTMLBlock|PageBreak|PercentComment|PercentCommentBlock|FrontMatter)$/

/**
 * Marks references to a label no formula has, and a label that a formula
 * before already has, for the problems panel too.
 */
function checkEquations(state: EditorState): Diagnostic[] {
  const numbers = state.field(equationField, false)
  if (!numbers) return []
  const tree = syntaxTree(state)
  const checked = (at: number): boolean => {
    for (let node: SyntaxNode | null = tree.resolveInner(at, 1); node; node = node.parent) {
      if (UNCHECKED.test(node.name)) return false
    }
    return true
  }
  const text = state.doc.toString()
  const found: Diagnostic[] = []
  const source = t('equations.source')
  for (const match of text.matchAll(REFERENCE)) {
    const name = match[2].trim()
    const from = match.index ?? 0
    if (escaped(text.slice(Math.max(0, from - 64), from))) continue
    if (numbers.plan.labels.has(name) || !checked(from)) continue
    found.push({ from, to: from + match[0].length, severity: 'warning', source, message: t('equations.missing', { name }) })
  }
  const seen = new Set<string>()
  for (const match of text.matchAll(/\\label\s*\{([^{}]*)\}/g)) {
    const name = match[1].trim()
    const from = match.index ?? 0
    if (name === '' || !checked(from)) continue
    // Not one in a TeX comment.
    if (/(^|[^\\])%/.test(text.slice(text.lastIndexOf('\n', from - 1) + 1, from))) continue
    // Only labels in display math count; one there twice is marked the second time.
    const at = numbers.places.get(name)
    if (at === undefined) continue
    if (seen.has(name)) found.push({ from, to: from + match[0].length, severity: 'warning', source, message: t('equations.repeated', { name }) })
    seen.add(name)
  }
  return found
}

/** Marks for references and labels that do not add up. */
export const equationCheck = [equationField, linter((view) => checkEquations(view.state), { delay: 600 })]
