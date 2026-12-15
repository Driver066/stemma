import { pickedCompletion, startCompletion } from '@codemirror/autocomplete'
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import type { EditorView } from '@codemirror/view'
import { appendHeading } from '../headingText'
import { labeledFormulas } from './equationNumbers'
import type { LabeledFormula } from './equationNumbers'
import { formulaHtml } from './formulaHtml'
import { placeAt } from './snippets/context'

/**
 * Suggestions for references to the note's formulas. Inside `\eqref{…}`
 * and `\ref{…}`, in the text or in math: the labels of the note, each with
 * the number the reference will show (a tag of the formula's own, such as
 * ★, too), and beside the one chosen, the formula typeset and the headings
 * it is under. In the text, `\eq` or `\re` suggests the two commands, which
 * then go on to the labels.
 */

/** `\eqref{` or `\ref{` and the label typed so far, before the cursor. */
const OPEN_REFERENCE = /\\(eqref|ref)\s*\{([^{}\n]*)$/

/** True if the text ends in an odd run of backslashes, so that a command after it is escaped. */
function escaped(before: string): boolean {
  return (/\\*$/.exec(before)?.[0].length ?? 0) % 2 === 1
}

/** The formula and the headings it is under, shown beside the label chosen. */
function infoOf(formula: LabeledFormula): () => Node {
  return () => {
    const box = document.createElement('div')
    box.className = 'cm-reference-info'
    if (formula.headings.length > 0) {
      const where = document.createElement('div')
      where.className = 'cm-reference-info-headings'
      formula.headings.forEach((heading, index) => {
        if (index > 0) where.append(' › ')
        appendHeading(where, heading)
      })
      box.append(where)
    }
    const math = document.createElement('div')
    math.className = 'cm-reference-info-math'
    math.innerHTML = formulaHtml(formula.tex, true)
    box.append(math)
    return box
  }
}

/** Puts in the label, and the closing brace unless one follows, with the cursor after it. */
function applyLabel(view: EditorView, completion: Completion, from: number, to: number): void {
  const line = view.state.doc.lineAt(to)
  // What is left of a label being changed, up to its brace, goes too.
  const rest = /^[^{}\n]*\}/.exec(view.state.sliceDoc(to, line.to))
  const end = rest ? to + rest[0].length : to
  const insert = `${completion.label}}`
  view.dispatch({
    changes: { from, to: end, insert },
    selection: { anchor: from + insert.length },
    annotations: pickedCompletion.of(completion),
    userEvent: 'input.complete'
  })
}

function labelResult(context: CompletionContext): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos)
  const before = line.text.slice(Math.max(0, context.pos - line.from - 300), context.pos - line.from)
  const open = OPEN_REFERENCE.exec(before)
  if (!open || escaped(before.slice(0, open.index))) return null
  if (placeAt(context.state, context.pos) === 'code') return null
  const formulas = labeledFormulas(context.state)
  if (formulas.length === 0) return null
  const kind = open[1]
  const options: Completion[] = matching(formulas, open[2]).map((formula) => ({
    label: formula.label,
    detail: kind === 'eqref' ? formula.eqref : formula.ref,
    info: infoOf(formula),
    type: 'variable',
    apply: applyLabel
  }))
  if (options.length === 0) return null
  // Filtered here and asked again at each key, so that the order stays the note's.
  return { from: context.pos - open[2].length, options, filter: false }
}

/**
 * The formulas whose label has `typed` in it, or whose number is it, in the
 * order of the note: first those whose label, or its part after a prefix such
 * as `eq:`, begins with it.
 */
function matching(formulas: readonly LabeledFormula[], typed: string): LabeledFormula[] {
  const query = typed.trim().toLowerCase()
  if (query === '') return [...formulas]
  const begins = (formula: LabeledFormula): boolean => {
    const label = formula.label.toLowerCase()
    return label.startsWith(query) || label.split(/[:.\-_/]/u).some((part) => part.startsWith(query)) || formula.ref.toLowerCase() === query
  }
  const first = formulas.filter(begins)
  const rest = formulas.filter((formula) => !first.includes(formula) && formula.label.toLowerCase().includes(query))
  return [...first, ...rest]
}

/** Puts in `\eqref{}` or `\ref{}` with the cursor between the braces, and shows the labels. */
function applyCommand(name: string): Completion['apply'] {
  return (view, completion, from, to) => {
    // Braces there already are kept: the cursor goes inside them.
    const hasBraces = view.state.sliceDoc(to, to + 1) === '{'
    const insert = hasBraces ? `\\${name}` : `\\${name}{}`
    view.dispatch({
      changes: { from, to, insert },
      selection: { anchor: hasBraces ? from + insert.length + 1 : from + insert.length - 1 },
      annotations: pickedCompletion.of(completion),
      userEvent: 'input.complete'
    })
    if (labeledFormulas(view.state).length > 0) startCompletion(view)
  }
}

const COMMANDS: Completion[] = [
  { label: '\\eqref', detail: '(1)', type: 'function', apply: applyCommand('eqref') },
  { label: '\\ref', detail: '1', type: 'function', apply: applyCommand('ref') }
]

/** `\eq` or `\re` in the text, not in math (where the commands of math are suggested) nor code. */
function commandResult(context: CompletionContext): CompletionResult | null {
  const typed = context.matchBefore(/\\[A-Za-z]*$/)
  if (!typed || (typed.to - typed.from < 3 && !context.explicit)) return null
  if (escaped(context.state.sliceDoc(Math.max(0, typed.from - 64), typed.from))) return null
  if (placeAt(context.state, context.pos) !== null) return null
  return { from: typed.from, options: COMMANDS, validFor: /^\\[A-Za-z]*$/ }
}

/** References to the note's formulas: the labels inside `\eqref{…}` and `\ref{…}`, and those two commands in the text. */
export function referenceCompletion(context: CompletionContext): CompletionResult | null {
  return labelResult(context) ?? commandResult(context)
}
