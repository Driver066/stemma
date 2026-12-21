import { beforeRootBounds, rootBounds } from '../../../shared/formulas/rootBounds'
import { compute } from './feedback'
import type { Notify } from './feedback'
import type { MathResult } from '../../../shared/formulas/calculate'
import { scoped, visibleBefore } from '../../../shared/check/scope'
import { splitMath } from '../../../shared/check/structure'
import { callsDefined, complexAt, complexSymbols, definedFunctions, matrixNames, positiveBefore, tidyLatex } from '../../../shared/symbolic'
import type { FunctionDefinition, MatrixNames, SymbolicRequest, Tree } from '../../../shared/symbolic'
import { beforeSolved, givenBy, planEquality, planSymbolic, sameMath, symbolDefinitions, timeDependent } from '../../../shared/symbolicCommands'
import { mathItems, placeOf } from '../editor/noteMath'
import { editDocument } from '../editor/registry'
import { t } from '../i18n'
import { getSettings } from '../settings'
import { asResult } from '../editor/flash'
import { evaluateAtCursor } from './insert'
import { failureMessage, planMessage, targetOf, writeChange } from './symbolic'
import type { Target } from './symbolic'

/**
 * Work Out Result: one command for the math at the cursor, whatever it is.
 *
 * Numbers first, as `evaluateAtCursor` works them out, with units,
 * significant figures and uncertainties. What they cannot do goes to SymPy
 * (see `planSymbolic`'s `evaluate`), and its answer is written in the same
 * place: `\det A =` of a matrix named before, limits, complex numbers,
 * math with symbols that have no value (worked out with the symbols), and
 * equations with more than one solution, sums and products with bounds,
 * and functions the note defines, as `f(3)`; symbols the note defines, as
 * x of `x = r\cos\theta`, are put in, `\dot x` being its derivative by time. A value worked out from exact
 * numbers that is no fraction, as `\arctan 1`, is written exactly when
 * SymPy finds a closed form for it: `\frac{\pi}{4}`; else as before.
 *
 * Messages go to `notify`; `describe` says what a result of numbers means.
 */
export async function workOut(path: string, notify: Notify, describe: (result: MathResult) => string | null): Promise<void> {
  const scope = getSettings().valueScope
  let numeric: ReturnType<typeof evaluateAtCursor> = null
  let target: Target | null = null
  let names: MatrixNames = new Map()
  let functions: Map<string, FunctionDefinition> = new Map()
  let definitions: Map<string, Tree> = new Map()
  let moving: Set<string> = new Set()
  let positive: string[] = []
  let limits: SymbolicRequest['rootBounds']
  let complex = false
  let formula = ''
  let head = -1
  editDocument(path, (state) => {
    numeric = evaluateAtCursor(state, scope)
    target = targetOf(state)
    if (target) formula = state.sliceDoc(target.math.from, target.math.outerTo)
    head = state.selection.main.head
    if (numeric && target) {
      const place = placeOf(state, target.math.from, scope)
      const items = scoped(mathItems(state), scope)
      positive = positiveBefore(items, target.math.from, place)
      complex = complexAt(items, target.math.from, target.whole, place)
      const earlier = visibleBefore(items, target.math.from, place).map((item) => item.latex)
      const texts = [...earlier, target.before]
      limits = rootBounds(texts)
      names = matrixNames(texts, true)
      // A symbol with a value worked out keeps it in what others are defined as, as numbers do. What an
      // equation solved for a symbol in it says, as `a = b` of `a = b \implies b =`, defines nothing: it is solved.
      const own = beforeSolved(target.before, definedFunctions(texts, true))
      // Nor a function, as f of `f(x) = x + 1 \implies x =`.
      functions = definedFunctions([...earlier, own], own === target.before)
      // Cut there, the math holds no open statement to leave out.
      definitions = symbolDefinitions([...earlier, own], own === target.before, functions, new Set([...givenBy(numeric.known).values.keys(), ...givenBy(numeric.known).numbersOnly]))
      moving = timeDependent([...texts, target.whole])
    }
    return null
  })
  const found = numeric as ReturnType<typeof evaluateAtCursor>
  const at = target as Target | null
  if (!found) {
    notify(t('evaluate.notInMath'))
    return
  }
  const { result, known } = found
  const missing = result.kind === 'failure' && result.reason === 'missing'
  /**
   * Writes what numbers worked out where the command was given, or says why they could not, as the
   * command did before SymPy was asked; not if the formula changed meanwhile.
   */
  const withNumbers = (): void => {
    editDocument(path, (state) => {
      if (at && (at.math.outerTo > state.doc.length || state.sliceDoc(at.math.from, at.math.outerTo) !== formula)) {
        notify(t('symbolic.changed'))
        return null
      }
      notify(describe(result) ?? '', missing)
      if (!found.change) return null
      // Where the cursor was, it goes after what is written; where it has gone since, it stays.
      return asResult(state.selection.main.head === head ? found.change : { ...found.change, selection: undefined, scrollIntoView: false })
    })
  }
  const exactWanted = (result.kind === 'value' || result.kind === 'solved') && result.exactWanted === true
  // A function the note defines, as f(3) after `f(x) = x^2 + 1`, is put in by SymPy, on either side of an
  // equation: numbers would take f for a value, or solve for it.
  const statement = at ? splitMath(at.before.replace(/(?:=|\\approx)\s*$/, '')).statements.at(-1) : undefined
  const calls = callsDefined([found.expression, ...(statement?.sides.map((side) => side.text) ?? [])].join(' '), functions)
  if (result.kind === 'failure' && result.reason === 'unreadable' && result.near === 'ambiguousMixedNumber') {
    notify(describe(result) ?? '', 'mixed')
    return
  }
  const failed =
    (result.kind === 'failure' && SYMPY_CAN.has(result.reason) && !(result.reason === 'unreadable' && result.unknownUnit)) || calls
  // What is selected is worked out by the symbolic commands, not here.
  if ((!exactWanted && !failed) || !at || at.selected !== undefined) {
    withNumbers()
    return
  }
  const given = { ...givenBy(known), functions, definitions, moving }
  const plan = planSymbolic('evaluate', beforeRootBounds(at.before), at.whole, names, given)
  if ('error' in plan) {
    // An equality of known symbolic values (e.g. a calculator's binomial coefficient)
    // has no variable to solve for. Ask the same engine to check it, without rewriting it.
    if (plan.error === 'noEquation' && statement?.sides.length === 2 && statement.relations[0] === '=') {
      const check = planEquality(at.before, names, given)
      if (check) {
        const answer = await compute(check)
        if (answer.ok && answer.equal != null) {
          notify(t(answer.equal ? 'evaluate.symbolicEqual' : 'evaluate.symbolicUnequal'))
          return
        }
        if (!answer.ok) {
          notify(failureMessage(answer))
          return
        }
      }
    }
    // A function the note defines called with quantities with units, as V(x_0) of `V_0 = 4.00\,\mathrm{J}`: numbers put it in.
    // Not else numbers' reading of it; nor 0 for the derivative of y, which nothing defines.
    if (calls && found.change && plan.error === 'units') withNumbers()
    else if (calls || plan.error === 'undefinedDerivative') notify(planMessage(plan))
    else withNumbers()
    return
  }
  // Where significant figures are counted, measured numbers are worked out with numbers alone, which keep them.
  const measured = (plan.written ?? plan.symbols).some((name) => Number.isFinite(known.significance?.get(name)?.figures ?? Infinity))
  if (found.significant && (/\d*\.\d/.test(found.expression) || measured)) {
    withNumbers()
    return
  }
  const request: SymbolicRequest = { op: plan.op, exprs: plan.exprs, vars: plan.vars([]), positive }
  if (plan.op === 'solve' && limits?.length) request.rootBounds = limits
  if (complex) request.complex = complexSymbols(plan.written ?? plan.symbols).filter((name) => !positive.includes(name))
  if (plan.modulus !== undefined) request.modulus = plan.modulus
  // Symbols that change with time, as r and θ of x = r\cos\theta when \dot x is worked out.
  const timed = plan.coordinates?.([])
  if (timed) request.coordinates = timed.all
  if (timed?.values) request.timeValues = timed.values
  if (plan.present) request.present = true
  const answer = await compute(request)
  if (!answer.ok && answer.unsupported === 'undefined') {
    notify(failureMessage(answer))
    return
  }
  // Once SymPy has excluded a candidate or identified a non-finite solution
  // set, never replace its verdict by a sampled numerical root.
  if (plan.op === 'solve' && !answer.ok && answer.unsupported) {
    notify(failureMessage(answer))
    return
  }
  if (plan.op === 'solve' && answer.ok && !answer.solutions?.length) {
    notify(t('symbolic.noSolution'))
    return
  }
  if (exactWanted) {
    // An exact form only when there is one, as π/4 for arctan 1, and it is not what was written, as √2.
    // Solutions, as 4 - 2\\sqrt{2} or 4 + 2\\sqrt{2}: exact when no decimal was written.
    const solutions = answer.ok && plan.op === 'solve' && (answer.solutions?.length ?? 0) > 0 && !answer.decimals
    const exact = solutions || (answer.ok && answer.number && answer.closed && !answer.decimals && !sameMath(tidyLatex(answer.latex ?? ''), found.expression))
    if (!exact) {
      withNumbers()
      return
    }
  } else if (!answer.ok) {
    // Without SymPy, why numbers could not; else SymPy's reason when it has one, as a singular matrix.
    const noSympy = answer.missing || answer.noPython !== undefined
    const numbers = describe(result) ?? ''
    const reason = result.kind === 'failure' ? result.reason : null
    if (noSympy) notify(reason === 'missing' || reason === 'too-many-unknowns' ? numbers : `${numbers} ${failureMessage(answer)}`, missing)
    else notify(answer.unsupported ? failureMessage(answer) : numbers, !answer.unsupported && missing)
    return
  }
  if (!answer.ok) return
  const written = plan.write(answer, [])
  if ('error' in written) {
    notify(written.error === 'unchanged' ? (describe(result) ?? '') : t('evaluate.noSolution'), written.error === 'unchanged' && missing)
    return
  }
  // Symbols without a value were kept as symbols: said, so that a value can be given them.
  const kept = plan.op !== 'solve' && !answer.number ? plan.symbols : []
  const changed = !editDocument(path, (state) => {
    // The formula may have changed while SymPy worked; the cursor may have gone on, and stays where it is then.
    if (at.math.outerTo > state.doc.length || state.sliceDoc(at.math.from, at.math.outerTo) !== formula) {
      notify(t('symbolic.changed'))
      return null
    }
    const symbols = kept.map(tidyLatex).join(', ')
    const key = scope === 'section' ? 'evaluate.symbolic.section' : 'evaluate.symbolic'
    notify(kept.length === 0 ? '' : t(kept.length > 1 ? `${key}.many` : key, { symbols }), kept.length > 0)
    const change = writeChange(state, at, written, answer.domain)
    const { main } = state.selection
    return asResult(main.empty && main.head === at.pos ? change : { ...change, selection: undefined, scrollIntoView: false })
  })
  if (changed) notify(t('symbolic.changed'))
}

/** Why numbers could not work something out that SymPy may. */
const SYMPY_CAN: ReadonlySet<string> = new Set(['unreadable', 'missing', 'too-many-unknowns', 'not-a-number', 'no-solution', 'cannot-work-out'])

