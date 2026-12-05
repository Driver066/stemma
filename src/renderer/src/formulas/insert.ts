import type { EditorState, TransactionSpec } from '@codemirror/state'
import { applyNotation, formulaExpansion } from '../../../shared/formulas/latex'
import type { Formula, FormulaForm, VectorNotation } from '../../../shared/formulas/model'
import { contextAt } from '../editor/snippets/context'
import { insertExpansion } from '../editor/snippets/tabstops'

/** A way of writing a formula, with its vectors written as the settings say. */
export function formText(form: FormulaForm, notation: VectorNotation): string {
  return applyNotation(form.latex, notation)
}

/**
 * Puts a formula in place of the selection. In the text of a note it goes
 * between dollars, on lines of its own if the line is empty; in math, or in
 * a file that is not a note, it goes in as it is. Each symbol becomes a
 * stop that holds it, for Tab to visit and typing to replace.
 */
export function insertFormula(
  state: EditorState,
  formula: Formula,
  form: FormulaForm,
  notation: VectorNotation,
  isNote: boolean
): TransactionSpec {
  const { from, to } = state.selection.main
  let before = ''
  let after = ''
  if (isNote && contextAt(state, from).mode === 'text') {
    const line = state.doc.lineAt(from)
    const empty = line.text.trim() === '' && to <= line.to
    if (empty) {
      before = '$$\n'
      after = '\n$$'
    } else {
      before = '$'
      after = '$'
    }
  }
  const latex = formText(form, notation)
  const symbols = formula.symbols.map((symbol) => applyNotation(symbol.latex, notation))
  return insertExpansion(state, from, to, formulaExpansion(latex, symbols, before, after))
}
