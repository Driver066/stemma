import { EditorSelection } from '@codemirror/state'
import type { EditorState, TransactionSpec } from '@codemirror/state'
import { planSymbolic } from '../../../shared/symbolicCommands'
import type { Plan, PlanError, SymbolicCommand, Writing } from '../../../shared/symbolicCommands'
import { scoped } from '../../../shared/check/scope'
import { ParseError } from '../../../shared/formulas/expression'
import { complexAt, complexSymbols, positiveBefore, readPoint } from '../../../shared/symbolic'
import type { SymbolicRequest } from '../../../shared/symbolic'
import { mathItems, placeOf } from '../editor/noteMath'
import { contextAt } from '../editor/snippets/context'
import type { MathRange } from '../editor/snippets/context'
import { linePrefix } from '../editor/snippets/mathKeys'
import { editDocument } from '../editor/registry'
import { t } from '../i18n'
import type { MessageKey } from '../../../shared/i18n'
import { getSettings } from '../settings'
import { pickSymbols } from './symbolPicker'

/** The title of the choice each command asks for. */
const PICK_TITLES: Partial<Record<SymbolicCommand, MessageKey>> = {
  solve: 'symbolic.pick.solve',
  diff: 'symbolic.pick.diff',
  integrate: 'symbolic.pick.integrate',
  series: 'symbolic.pick.series',
  lagrange: 'symbolic.pick.coordinates',
  hamilton: 'symbolic.pick.coordinates'
}

/** What to say when SymPy cannot do an algebra command. */
const ALGEBRA_MESSAGES: Record<string, MessageKey> = {
  minpoly: 'symbolic.noMinpoly',
  galois: 'symbolic.noGalois',
  'galois-degree': 'symbolic.galoisDegree',
  reducible: 'symbolic.reducible',
  congruence: 'symbolic.noCongruence',
  mod: 'symbolic.noMod',
  field: 'symbolic.noField',
  'no-inverse': 'symbolic.noInverse'
}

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
    case 'noVelocity':
      return t('symbolic.noVelocity')
    case 'units':
      return t('symbolic.units')
    case 'notNumber':
      return t('symbolic.notNumber')
    case 'notPolynomial':
      return t('symbolic.notPolynomial')
  }
}

/** The change that writes `writing` for the formula at `target`. */
function writeChange(state: EditorState, target: Target, writing: Writing): TransactionSpec {
  if (writing.where === 'cursor') {
    const at = target.pos - (writing.back ?? 0)
    return {
      changes: { from: at, insert: writing.text },
      selection: EditorSelection.cursor(at + writing.text.length),
      scrollIntoView: true,
      userEvent: 'input.symbolic'
    }
  }
  const { math } = target
  if (!math.display || !math.closed) {
    const text = ` \\quad\\Rightarrow\\quad ${[writing.text, ...(writing.more ?? [])].join(',\\quad ')}`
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
  for (const more of writing.more ?? []) lines.push('', '$$', more, '$$')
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
  let complex = false
  editDocument(path, (state) => {
    target = targetOf(state)
    if (target) {
      const scope = getSettings().valueScope
      const place = scope === 'file' ? { section: 0 } : placeOf(state, target.math.from)
      positive = positiveBefore(scoped(mathItems(state), scope), target.math.from, place)
      complex = complexAt(scoped(mathItems(state), scope), target.math.from, target.whole, place)
    }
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
  let pointText = '0'
  if (plan.choose && (plan.choose.symbols.length > 1 || chosen.length === 0 || plan.asksPoint)) {
    const picked = await pickSymbols({
      title: t(PICK_TITLES[command] ?? 'symbolic.pick.integrate'),
      symbols: plan.choose.symbols,
      chosen,
      multiple: plan.choose.multiple,
      ...(plan.asksPoint ? { point: '0' } : {})
    })
    if (!picked || picked.symbols.length === 0) return
    chosen = picked.symbols
    pointText = picked.point ?? '0'
  }
  const request: SymbolicRequest = { op: plan.op, exprs: plan.exprs, vars: plan.vars(chosen), positive }
  if (complex) request.complex = complexSymbols(plan.symbols).filter((name) => !positive.includes(name))
  if (plan.modulus !== undefined) request.modulus = plan.modulus
  if (plan.asksPoint) {
    try {
      const { point } = readPoint(pointText)
      request.point = point
    } catch (error) {
      if (!(error instanceof ParseError)) throw error
      notify(t('symbolic.unreadableNear', { near: pointText }))
      return
    }
  }
  notify(t('symbolic.working'))
  const moving = plan.coordinates?.(chosen)
  if (moving) {
    request.coordinates = moving.all
    request.wanted = moving.wanted
  }
  const answer = await window.stemma.formulas.symbolic(request)
  if (!answer.ok) {
    if (answer.noPython !== undefined) notify(t('symbolic.noPython', { command: answer.noPython }))
    else if (answer.missing) notify(t('symbolic.missing', { python: answer.python ?? 'python3' }))
    else if (answer.timeout) notify(t('symbolic.timeout'))
    else if (answer.unsupported === 'integral') notify(t('symbolic.noIntegral'))
    else if (answer.unsupported === 'limit') notify(t('symbolic.noLimit'))
    else if (answer.unsupported === 'residue' || answer.unsupported === 'series') notify(t('symbolic.noSeries'))
    else if (answer.unsupported === 'legendre') notify(t('symbolic.noLegendre'))
    else if (answer.unsupported && answer.unsupported in ALGEBRA_MESSAGES) notify(t(ALGEBRA_MESSAGES[answer.unsupported]))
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
