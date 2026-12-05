import type { EditorState, TransactionSpec } from '@codemirror/state'
import { applyNotation, formulaExpansion, withLinePrefix } from '../../../shared/formulas/latex'
import type { Formula, FormulaForm, VectorNotation } from '../../../shared/formulas/model'
import { contextAt } from '../editor/snippets/context'
import { linePrefix } from '../editor/snippets/mathKeys'
import { insertExpansion } from '../editor/snippets/tabstops'

/** A way of writing a formula, with its vectors written as the settings say. */
export function formText(form: FormulaForm, notation: VectorNotation): string {
  return applyNotation(form.latex, notation)
}

/**
 * Puts a formula in place of the selection. In the text of a note it goes
 * between dollars, on lines of its own if the line is empty; in math, or in
 * a file that is not a note, it goes in as it is. Each symbol becomes a
 * stop that holds it, for Tab to visit and typing to replace. Lines after
 * the first keep the quote marks or indentation of the line it goes in.
 */
export function insertFormula(
  state: EditorState,
  formula: Formula,
  form: FormulaForm,
  notation: VectorNotation,
  isNote: boolean
): TransactionSpec {
  const { from, to } = state.selection.main
  const prefix = linePrefix(state, from)
  let before = ''
  let after = ''
  if (isNote && contextAt(state, from).mode === 'text') {
    const line = state.doc.lineAt(from)
    // Empty but for the quote marks or indentation it is in.
    const empty = line.text.slice(prefix.length).trim() === '' && to <= line.to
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
  const expansion = formulaExpansion(latex, symbols, before, after)
  return insertExpansion(state, from, to, withLinePrefix(expansion, prefix))
}
