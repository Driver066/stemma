import { EditorSelection } from '@codemirror/state'
import type { EditorState, TransactionSpec } from '@codemirror/state'
import { plotSourceFromMath } from '../../../shared/plot/fromMath'
import { noteValuesAt } from '../editor/noteMath'
import { contextAt } from '../editor/snippets/context'
import { getSettings } from '../settings'

/**
 * Plot Math: below the formula at the cursor, a ```plot block that draws
 * it, with sliders only for the symbols the note gave no value earlier;
 * away from math, a block to fill in. Null, with why, when the formula
 * has nothing to draw.
 */
export function plotAtCursor(state: EditorState): { change: TransactionSpec | null; problem: 'nothing' | null } {
  const pos = state.selection.main.head
  const math = contextAt(state, pos).math
  if (!math) {
    const line = state.doc.lineAt(pos)
    const before = line.text.trim() === '' ? '' : '\n\n'
    const start = '```plot\n'
    const body = 'y = \\sin x'
    const text = `${before}${start}${body}\n\`\`\`\n`
    const at = line.text.trim() === '' ? line.from : line.to
    return {
      change: {
        changes: { from: at, to: line.text.trim() === '' ? line.to : at, insert: text },
        selection: EditorSelection.cursor(at + before.length + start.length + body.length),
        scrollIntoView: true,
        userEvent: 'input.plot'
      },
      problem: null
    }
  }
  const whole = state.sliceDoc(math.from, math.to).replace(/\n[ \t]*(?:>[ \t]?)+/g, '\n')
  const source = plotSourceFromMath(whole, noteValuesAt(state, math.from, getSettings().valueScope))
  if (source === null) return { change: null, problem: 'nothing' }
  // After the formula's closing dollars, which may be lines below the cursor.
  const line = state.doc.lineAt(math.outerTo)
  const next = line.number < state.doc.lines ? state.doc.line(line.number + 1) : null
  const after = next && next.text.trim() !== '' ? '\n' : ''
  const text = `\n\n\`\`\`plot\n${source}\n\`\`\`${after}`
  return { change: { changes: { from: line.to, insert: text }, scrollIntoView: true, userEvent: 'input.plot' }, problem: null }
}
