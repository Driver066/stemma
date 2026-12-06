import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { EditorSelection } from '@codemirror/state'
import type { EditorState, TransactionSpec } from '@codemirror/state'
import { evaluateMath, quantitiesIn } from '../../../shared/formulas/calculate'
import type { MathResult } from '../../../shared/formulas/calculate'
import { applyNotation, formulaExpansion, withLinePrefix } from '../../../shared/formulas/latex'
import type { Formula, FormulaForm, StatementKind, VectorNotation } from '../../../shared/formulas/model'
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
  const symbols = formula.symbols.map((symbol) => applyNotation(symbol.latex, notation))
  return insertLatex(state, formText(form, notation), symbols, isNote)
}

/**
 * Puts math in place of the selection, between dollars when it goes into
 * the text of a note; see `insertFormula`. `symbols` become stops.
 */
export function insertLatex(
  state: EditorState,
  latex: string,
  symbols: readonly string[],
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
  const expansion = formulaExpansion(latex, symbols, before, after)
  return insertExpansion(state, from, to, withLinePrefix(expansion, prefix))
}

/**
 * Puts a theorem or a definition into a note as a callout of its kind,
 * with its name as the title, on lines of its own below the cursor's line
 * unless that line is empty. Lines keep the quote marks of the line it
 * goes in, so that it can go inside another callout.
 */
export function insertStatement(state: EditorState, kind: StatementKind, name: string, statement: string, notation: VectorNotation): TransactionSpec {
  const { from } = state.selection.main
  const line = state.doc.lineAt(from)
  const prefix = /^[ \t]*(?:>[ \t]?)*/.exec(line.text)?.[0] ?? ''
  const empty = line.text.slice(prefix.length).trim() === ''
  const body = applyNotation(statement, notation)
    .split('\n')
    .map((text) => `${prefix}> ${text}`.trimEnd())
  const block = [`${prefix}> [!${kind}] ${name}`, ...body].join('\n')
  const insert = empty ? block : `\n${prefix}\n${block}`
  const at = empty ? line.from : line.to
  return {
    changes: { from: at, to: line.to, insert },
    selection: EditorSelection.cursor(at + insert.length),
    scrollIntoView: true,
    userEvent: 'input.formula'
  }
}

/** The math of a note before `pos`, each formula without its dollars; dollars in code do not count. */
function mathBefore(state: EditorState, pos: number): string[] {
  const math: string[] = []
  const tree = ensureSyntaxTree(state, pos, 200) ?? syntaxTree(state)
  tree.iterate({
    to: pos,
    enter: (node) => {
      if (node.name === 'FencedCode' || node.name === 'CodeBlock' || node.name === 'InlineCode') return false
      if (node.name !== 'InlineMath' && node.name !== 'BlockMath') return undefined
      const [open, close] = node.node.getChildren('MathMark')
      if (open && close && close.to <= pos) {
        // Quote marks at the start of lines are not part of the math.
        math.push(state.sliceDoc(open.to, close.from).replace(/\n[ \t]*(?:>[ \t]?)+/g, '\n'))
      }
      return false
    }
  })
  return math
}

/**
 * Works out the math that ends at the cursor, with the values that the
 * note gave symbols earlier, as in `$m = 2$`; see `evaluateMath`. A value
 * goes in at the cursor; a check of an equation, or why nothing could be
 * worked out, comes back without a change. Null outside math.
 */
export function evaluateAtCursor(state: EditorState): { result: MathResult; change: TransactionSpec | null } | null {
  const { main } = state.selection
  const math = contextAt(state, main.head).math
  if (!math) return null
  // The line the cursor is on, and in it what follows the last line break of
  // an environment such as aligned; alignment marks are left out.
  const line = state.doc.lineAt(main.head)
  const source = state
    .sliceDoc(Math.max(math.from, line.from + linePrefix(state, line.from).length), main.head)
    .split('\\\\')
    .pop()!
    .replace(/&/g, '')
  const result = evaluateMath(source, quantitiesIn(mathBefore(state, math.from)))
  if (result.kind !== 'value' && result.kind !== 'solved') return { result, change: null }
  return {
    result,
    change: {
      changes: { from: main.head, insert: result.text },
      selection: EditorSelection.cursor(main.head + result.text.length),
      scrollIntoView: true,
      userEvent: 'input.evaluate'
    }
  }
}
