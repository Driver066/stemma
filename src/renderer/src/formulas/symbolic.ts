import { EditorSelection } from '@codemirror/state'
import type { EditorState, TransactionSpec } from '@codemirror/state'
import { planSymbolic } from '../../../shared/symbolicCommands'
import type { Plan, PlanError, SymbolicCommand, Writing } from '../../../shared/symbolicCommands'
import { symbolName } from '../../../shared/formulas/expression'
import { contextAt } from '../editor/snippets/context'
import type { MathRange } from '../editor/snippets/context'
import { linePrefix } from '../editor/snippets/mathKeys'
import { editDocument } from '../editor/registry'
import { t } from '../i18n'
import { pickSymbols } from './symbolPicker'

/** Where the command was given: the formula, and the cursor in it. */
interface Target {
  math: MathRange
  pos: number
  /** The text from the formula's start to the cursor, and all of it. */
  before: string
  whole: string
}

function targetOf(state: EditorState): Target | null {
  const pos = state.selection.main.head
  const math = contextAt(state, pos).math
  if (!math) return null
  const unquote = (text: string): string => text.replace(/\n[ \t]*(?:>[ \t]?)+/g, '\n')
  return { math, pos, before: unquote(state.sliceDoc(math.from, pos)), whole: unquote(state.sliceDoc(math.from, math.to)) }
}

/** The symbols said to be positive earlier in the note, as `$x > 0$`. */
function positiveBefore(state: EditorState, pos: number): string[] {
  const names: string[] = []
  for (const match of state.sliceDoc(0, pos).matchAll(/\$\s*([^$<>=]+?)\s*>\s*0\s*\$/g)) {
    const name = symbolName(match[1])
    if (name && !names.includes(name)) names.push(name)
  }
  return names
}

function planMessage(error: PlanError): string {
  switch (error.error) {
    case 'unreadable':
      return error.near ? t('symbolic.unreadableNear', { near: error.near }) : t('symbolic.unreadable')
    case 'nothing':
      return t('symbolic.nothing')
    case 'noEquation':
      return t('symbolic.noEquation')
    case 'noMatrix':
      return t('symbolic.noMatrix')
    case 'units':
      return t('symbolic.units')
  }
}

/** The change that writes `writing` for the formula at `target`. */
function writeChange(state: EditorState, target: Target, writing: Writing): TransactionSpec {
  if (writing.where === 'cursor') {
    return {
      changes: { from: target.pos, insert: writing.text },
      selection: EditorSelection.cursor(target.pos + writing.text.length),
      scrollIntoView: true,
      userEvent: 'input.symbolic'
    }
  }
  const { math } = target
  if (!math.display || !math.closed) {
    const text = ` \\quad\\Rightarrow\\quad ${writing.text}`
    return {
      changes: { from: math.to, insert: text },
      selection: EditorSelection.cursor(math.to + text.length),
      scrollIntoView: true,
      userEvent: 'input.symbolic'
    }
  }
  // A formula of its own, below; in a quote, with the quote's marks.
  const prefix = linePrefix(state, math.outerTo)
  const lines = ['', '', '$$', `\\Rightarrow\\quad ${writing.text}`, '$$']
  const text = lines.join('\n' + prefix)
  const line = state.doc.lineAt(math.outerTo)
  const at = line.to
  return {
    changes: { from: at, insert: text },
    selection: EditorSelection.cursor(at + text.length),
    scrollIntoView: true,
    userEvent: 'input.symbolic'
  }
}

/**
 * Does a symbolic command on the math at the cursor of the note at `path`:
 * asks for a variable when one is to be chosen, asks SymPy, and writes the
 * answer in. `notify` shows a message.
 */
export async function runSymbolic(command: SymbolicCommand, path: string, notify: (message: string) => void): Promise<void> {
  let target: Target | null = null
  let positive: string[] = []
  editDocument(path, (state) => {
    target = targetOf(state)
    if (target) positive = positiveBefore(state, target.math.from)
    return null
  })
  const found = target as Target | null
  if (!found) {
    notify(t('symbolic.notInMath'))
    return
  }
  const plan: Plan | PlanError = planSymbolic(command, found.before, found.whole)
  if ('error' in plan) {
    notify(planMessage(plan))
    return
  }
  let chosen = plan.choose?.chosen ?? []
  if (plan.choose && (plan.choose.symbols.length > 1 || chosen.length === 0)) {
    const picked = await pickSymbols({
      title: t(command === 'solve' ? 'symbolic.pick.solve' : command === 'diff' ? 'symbolic.pick.diff' : 'symbolic.pick.integrate'),
      symbols: plan.choose.symbols,
      chosen,
      multiple: plan.choose.multiple
    })
    if (!picked || picked.length === 0) return
    chosen = picked
  }
  notify(t('symbolic.working'))
  const answer = await window.stemma.formulas.symbolic({ op: plan.op, exprs: plan.exprs, vars: plan.vars(chosen), positive })
  if (!answer.ok) {
    if (answer.noPython !== undefined) notify(t('symbolic.noPython', { command: answer.noPython }))
    else if (answer.missing) notify(t('symbolic.missing', { python: answer.python ?? 'python3' }))
    else if (answer.timeout) notify(t('symbolic.timeout'))
    else if (answer.unsupported === 'integral') notify(t('symbolic.noIntegral'))
    else if (answer.unsupported) notify(t('symbolic.unsupported', { what: answer.unsupported }))
    else notify(t('symbolic.failed', { error: answer.error ?? '' }))
    return
  }
  const writing = plan.write(answer, chosen)
  if ('error' in writing) {
    notify(t('symbolic.noSolution'))
    return
  }
  const changed = !editDocument(path, (state) => {
    const now = targetOf(state)
    // The note may have changed while SymPy worked.
    if (!now || now.whole !== found.whole || now.pos !== found.pos || now.math.from !== found.math.from) {
      notify(t('symbolic.changed'))
      return null
    }
    notify('')
    return writeChange(state, now, writing)
  })
  if (changed) notify(t('symbolic.changed'))
}
