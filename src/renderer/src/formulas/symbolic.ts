import { rootBounds } from '../../../shared/formulas/rootBounds'
import { compute } from './feedback'
import type { Notify } from './feedback'
import { EditorSelection } from '@codemirror/state'
import type { EditorState, TransactionSpec } from '@codemirror/state'
import { planSymbolic } from '../../../shared/symbolicCommands'
import type { Plan, PlanError, SymbolicCommand, Writing } from '../../../shared/symbolicCommands'
import { scoped, visibleBefore } from '../../../shared/check/scope'
import { ParseError } from '../../../shared/formulas/expression'
import { complexAt, complexSymbols, matrixNames, positiveBefore, readPoint } from '../../../shared/symbolic'
import type { MatrixNames, SymbolicAnswer, SymbolicRequest } from '../../../shared/symbolic'
import { mathItems, placeOf } from '../editor/noteMath'
import { contextAt } from '../editor/snippets/context'
import type { MathRange } from '../editor/snippets/context'
import { linePrefix } from '../editor/snippets/mathKeys'
import { asResult } from '../editor/flash'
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
  definite: 'symbolic.pick.definite',
  series: 'symbolic.pick.series',
  lagrange: 'symbolic.pick.coordinates',
  hamilton: 'symbolic.pick.coordinates'
}

/** What to say when SymPy cannot do an algebra command. */
const ALGEBRA_MESSAGES: Record<string, MessageKey> = {
  'rational-function': 'symbolic.notRationalFunction',
  analysis: 'symbolic.noAnalysis',
  'analysis-size': 'symbolic.analysisSize',
  minpoly: 'symbolic.noMinpoly',
  galois: 'symbolic.noGalois',
  'galois-degree': 'symbolic.galoisDegree',
  reducible: 'symbolic.reducible',
  congruence: 'symbolic.noCongruence',
  mod: 'symbolic.noMod',
  field: 'symbolic.noField',
  'no-inverse': 'symbolic.noInverse',
  singular: 'symbolic.singular',
  square: 'symbolic.notSquare',
  shape: 'symbolic.shape',
  'not-matrix': 'symbolic.noMatrix',
  'matrix-power': 'symbolic.matrixPower'
}

/** Why SymPy gave no answer, as a message. */
export function failureMessage(answer: Extract<SymbolicAnswer, { ok: false }>): string {
  if (answer.noPython !== undefined) return t('symbolic.noPython', { command: answer.noPython })
  if (answer.missing) return t('symbolic.missing', { python: answer.python ?? 'python3' })
  if (answer.timeout) return t('symbolic.timeout')
  if (answer.unsupported === 'identity') return t('symbolic.identity')
  if (answer.unsupported === 'infinite-roots') return t('symbolic.infiniteRoots')
  if (answer.unsupported === 'unresolved-roots') return t('symbolic.unresolvedRoots')
  if (answer.unsupported === 'undefined') return t('evaluate.notANumber')
  if (answer.unsupported === 'unknowns') return t('symbolic.noEquation')
  if (answer.unsupported === 'integral') return t('symbolic.noIntegral')
  if (answer.unsupported === 'limit') return t('symbolic.noLimit')
  if (answer.unsupported === 'residue' || answer.unsupported === 'series') return t('symbolic.noSeries')
  if (answer.unsupported === 'legendre') return t('symbolic.noLegendre')
  if (answer.unsupported && answer.unsupported in ALGEBRA_MESSAGES) return t(ALGEBRA_MESSAGES[answer.unsupported])
  if (answer.unsupported) return t('symbolic.unsupported', { what: answer.unsupported })
  return t('symbolic.failed', { error: answer.error ?? '' })
}

/** Where the command was given: the formula, and the cursor in it. */
export interface Target {
  math: MathRange
  pos: number
  /** The text from the formula's start to the cursor, and all of it. */
  before: string
  whole: string
  /** What is selected in the formula, when something is: the command works on that alone. */
  selected?: string
}

export function targetOf(state: EditorState): Target | null {
  const { head, from, to, empty } = state.selection.main
  const math = contextAt(state, head).math ?? (empty ? null : contextAt(state, head === from ? to : from).math)
  if (!math) return null
  const unquote = (text: string): string => text.replace(/\n[ \t]*(?:>[ \t]?)+/g, '\n')
  const whole = unquote(state.sliceDoc(math.from, math.to))
  // A selection in the formula: the answer is written after it.
  const selected = !empty && from >= math.from && to <= math.to ? unquote(state.sliceDoc(from, to)) : ''
  if (selected.trim() !== '') return { math, pos: to, before: unquote(state.sliceDoc(math.from, to)), whole, selected }
  if (head < math.from || head > math.to) return null
  return { math, pos: head, before: unquote(state.sliceDoc(math.from, head)), whole }
}

export function planMessage(error: PlanError): string {
  switch (error.error) {
    case 'unreadable':
      if (error.near === 'ambiguousMixedNumber') return t('evaluate.mixed')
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
    case 'notRationalFunction':
      return t('symbolic.notRationalFunction')
    case 'notPolynomial':
      return t('symbolic.notPolynomial')
    case 'undefinedDerivative':
      return t('symbolic.undefinedDerivative', { near: error.near ?? '' })
  }
}

/** The change that writes `writing` for the formula at `target`. */
export function writeChange(state: EditorState, target: Target, writing: Writing, domain?: string): TransactionSpec {
  if (domain) writing = { ...writing, text: writing.text + ' \\quad (' + domain + ')' }
  if (writing.where === 'cursor') {
    const at = target.pos - (writing.back ?? 0)
    const from = at - (writing.remove ?? 0)
    return {
      changes: { from, to: at, insert: writing.text },
      selection: EditorSelection.cursor(from + writing.text.length),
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

/** What begins or ends a side: a relation, a separator, or the formula's end. */
const SIDE_ENDS = String.raw`=|\\approx|\\equiv|<|>|\\(?:le|ge|leq|geq|ne|neq|Rightarrow|implies|q?quad)(?![a-zA-Z])|,|;|\\\\|&`

/**
 * What is written for a selection that is part of a side, as `(a + b)^2` of `(a + b)^2 + c`
 * or of `c + (a + b)^2`: after the formula, with what was selected, since after the selection
 * it would say what is not so.
 */
function afterSelection(writing: Writing, target: Target): Writing {
  if (writing.where !== 'cursor' || writing.back || writing.remove) return writing
  const rest = target.whole.slice(target.before.length)
  const ahead = target.before.slice(0, target.before.length - (target.selected ?? '').length)
  const wholeSide = new RegExp(String.raw`^\s*(?:$|${SIDE_ENDS})`).test(rest) && new RegExp(String.raw`(?:^|${SIDE_ENDS})\s*$`).test(ahead)
  if (wholeSide) return writing
  const text = writing.text.replace(/^,\\quad\s*/, '')
  return { text: /^\s*(?:=|\\approx|\\equiv)/.test(text) ? `${(target.selected ?? '').trim()}${text}` : text, where: 'after' }
}

/**
 * Does a symbolic command on the math at the cursor of the note at `path`:
 * asks for a variable when one is to be chosen, asks SymPy, and writes the
 * answer in. `notify` shows a message.
 */
export async function runSymbolic(command: SymbolicCommand, path: string, notify: Notify): Promise<void> {
  let target: Target | null = null
  let positive: string[] = []
  let limits: SymbolicRequest['rootBounds']
  let complex = false
  let names: MatrixNames = new Map()
  editDocument(path, (state) => {
    target = targetOf(state)
    if (target) {
      const scope = getSettings().valueScope
      const place = placeOf(state, target.math.from, scope)
      const items = scoped(mathItems(state), scope)
      positive = positiveBefore(items, target.math.from, place)
      complex = complexAt(items, target.math.from, target.whole, place)
      // The matrices named before, as A of `A = \begin{pmatrix}…`, in the formula too.
      const ahead = target.selected !== undefined ? target.before.slice(0, target.before.length - target.selected.length) : target.before
      const earlier = visibleBefore(items, target.math.from, place).map((item) => item.latex)
      if (command === 'solve') limits = rootBounds([...earlier, target.whole])
      names = matrixNames([...earlier, ahead], target.selected === undefined)
    }
    return null
  })
  const found = target as Target | null
  if (!found) {
    notify(t('symbolic.notInMath'))
    return
  }
  // What is selected is the expression, or the equations, the command works on.
  const plan: Plan | PlanError =
    found.selected !== undefined ? planSymbolic(command, found.selected, found.selected, names) : planSymbolic(command, found.before, found.whole, names)
  if ('error' in plan) {
    notify(planMessage(plan), plan.near === 'ambiguousMixedNumber' ? 'mixed' : undefined)
    return
  }
  let chosen = plan.choose?.chosen ?? []
  let pointText = '0'
  let bounds: [string, string] | undefined
  if (plan.choose && (plan.choose.symbols.length > 1 || chosen.length === 0 || plan.asksPoint || plan.asksBounds)) {
    const picked = await pickSymbols({
      title: t(PICK_TITLES[command] ?? 'symbolic.pick.integrate'),
      symbols: plan.choose.symbols,
      chosen,
      multiple: plan.choose.multiple,
      ...(plan.asksPoint ? { point: '0' } : {}),
      ...(plan.asksBounds ? { bounds: ['', ''] as [string, string] } : {})
    })
    if (!picked || picked.symbols.length === 0) return
    chosen = picked.symbols
    pointText = picked.point ?? '0'
    bounds = picked.bounds
  }
  const request: SymbolicRequest = { op: plan.op, exprs: plan.exprs, vars: plan.vars(chosen), positive }
  if (plan.op === 'solve' && limits?.length) request.rootBounds = limits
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
  if (plan.asksBounds) {
    if (!bounds) return
    for (const [index, text] of bounds.entries()) {
      try {
        request[index === 0 ? 'lower' : 'upper'] = readPoint(text).point
      } catch (error) {
        if (!(error instanceof ParseError)) throw error
        notify(t('symbolic.unreadableNear', { near: text }))
        return
      }
    }
  }
  const moving = plan.coordinates?.(chosen)
  if (moving) {
    request.coordinates = moving.all
    request.wanted = moving.wanted
  }
  const answer = await compute(request)
  if (!answer.ok) {
    notify(failureMessage(answer))
    return
  }
  const written = plan.write(answer, chosen, bounds)
  if ('error' in written) {
    notify(t('symbolic.noSolution'))
    return
  }
  const writing = found.selected !== undefined ? afterSelection(written, found) : written
  const changed = !editDocument(path, (state) => {
    const now = targetOf(state)
    // The note may have changed while SymPy worked.
    if (!now || now.whole !== found.whole || now.pos !== found.pos || now.math.from !== found.math.from || now.selected !== found.selected) {
      notify(t('symbolic.changed'))
      return null
    }
    notify('')
    return asResult(writeChange(state, now, writing, answer.domain))
  })
  if (changed) notify(t('symbolic.changed'))
}
