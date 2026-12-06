import type { EditorState, TransactionSpec } from '@codemirror/state'
import { GroupError, cayleyTable, readGroup } from '../../../shared/groups'
import { contextAt } from '../editor/snippets/context'
import { linePrefix } from '../editor/snippets/mathKeys'

export type CayleyProblem = 'notInMath' | 'unknown' | 'large'

/** The group a formula names: its last side, as `G = D_8` names D_8. */
export function groupText(latex: string): string {
  const sides = latex.replace(/\\cong|\\simeq|\\equiv/g, '=').split('=')
  return sides[sides.length - 1].replace(/[.,;\s]+$/, '').replace(/\\[,;!]$/, '').trim()
}

/** Cayley Table: below the formula at the cursor, the table of the group it names. */
export function cayleyAtCursor(state: EditorState): { change: TransactionSpec | null; problem: CayleyProblem | null } {
  const pos = state.selection.main.head
  const math = contextAt(state, pos).math
  if (!math) return { change: null, problem: 'notInMath' }
  const whole = state.sliceDoc(math.from, math.to).replace(/\n[ \t]*(?:>[ \t]?)+/g, '\n')
  let table: string
  try {
    table = cayleyTable(readGroup(groupText(whole)))
  } catch (error) {
    if (!(error instanceof GroupError)) throw error
    return { change: null, problem: error.reason }
  }
  // After the formula's closing dollars; in a quote, with the quote's marks.
  const line = state.doc.lineAt(math.outerTo)
  const prefix = linePrefix(state, math.outerTo)
  const next = line.number < state.doc.lines ? state.doc.line(line.number + 1) : null
  const after = next && next.text.trim() !== '' ? '\n' + prefix.trimEnd() : ''
  const text = ['', '', ...table.split('\n')].join('\n' + prefix) + after
  return { change: { changes: { from: line.to, insert: text }, scrollIntoView: true, userEvent: 'input.cayley' }, problem: null }
}
