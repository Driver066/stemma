import { useMemo, useState } from 'react'
import {
  equationsOf,
  formatNumber,
  formatValue,
  isVectorSymbol,
  prepareValues,
  readInput,
  solveEquation,
  substitute,
  symbolName
} from '../../../shared/formulas/calculate'
import type { Solution } from '../../../shared/formulas/calculate'
import { isVector } from '../../../shared/formulas/evaluate'
import type { Value } from '../../../shared/formulas/evaluate'
import { applyNotation } from '../../../shared/formulas/latex'
import { pick } from '../../../shared/formulas/model'
import type { Formula, FormulaSymbol, VectorNotation } from '../../../shared/formulas/model'
import { checkDimensions, formatDimension, parseUnit, UnitError } from '../../../shared/formulas/units'
import type { Dimension } from '../../../shared/formulas/units'
import { t } from '../i18n'
import { Tex } from './Tex'

/**
 * Putting numbers into a formula: a field for each symbol of one of its
 * equations; with all but one filled in, the last is worked out. Also says
 * whether the units of the two sides agree. A symbol that is a vector takes
 * its components, as `1, 2, 0`, or one number for a component along a line.
 */

type Dimensions = 'auto' | 2 | 3

/** A value as typed into a field: a vector's components without brackets. */
function asTyped(value: Value): string {
  const plain = (n: number): string => formatNumber(n).replace(/ \\times 10\^\{(-?\d+)\}/, 'e$1')
  return isVector(value) ? value.map(plain).join(', ') : plain(value)
}

interface CalculatorProps {
  formula: Formula
  locale: string
  notation: VectorNotation
  /** Puts math into the note being edited. */
  onInsert(latex: string): void
}

function unitOf(symbol: FormulaSymbol | undefined): Dimension | null {
  if (!symbol?.unit) return null
  try {
    return parseUnit(symbol.unit)
  } catch (error) {
    if (error instanceof UnitError) return null
    throw error
  }
}

/** A unit as LaTeX to write after a number, as `\,\mathrm{m/s^{2}}`. */
export function unitLatex(unit: string | undefined): string {
  if (!unit || unit === '1' || unit === 'rad') return ''
  const body = unit
    .replace(/\^(-?\d+)/g, '^{$1}')
    .replace(/\*/g, '\\cdot ')
    .replace(/Ohm/g, '\\Omega')
  return `\\,\\mathrm{${body}}`
}

export function FormulaCalculator({ formula, locale, notation, onInsert }: CalculatorProps) {
  const declared = useMemo(() => formula.symbols.map((symbol) => symbol.latex), [formula])
  const byName = useMemo(
    () => new Map(formula.symbols.map((symbol) => [symbolName(symbol.latex), symbol])),
    [formula]
  )
  const equations = useMemo(
    () => formula.forms.flatMap((form) => equationsOf(form.latex, declared)),
    [formula, declared]
  )
  const [chosen, setChosen] = useState(0)
  const [dimensions, setDimensions] = useState<Dimensions>('auto')
  // Constants start out holding their value.
  const [inputs, setInputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      formula.symbols.flatMap((symbol) =>
        symbol.value === undefined ? [] : [[symbolName(symbol.latex), String(symbol.value)]]
      )
    )
  )

  if (equations.length === 0) return <p className="formula-calc-note">{t('formulas.calculate.none')}</p>
  const equation = equations[Math.min(chosen, equations.length - 1)]

  const typed = new Map<string, Value>()
  for (const name of equation.symbols) {
    const value = readInput(inputs[name] ?? '', isVectorSymbol(name))
    if (value !== null) typed.set(name, value)
  }
  const hasVectors = equation.symbols.some(isVectorSymbol)
  const { values, size, problems } = prepareValues(typed, dimensions)
  // A field typed wrong holds up the calculation rather than become the unknown.
  const solution: Solution = problems.size > 0 ? { ok: false, reason: 'one-unknown' } : solveEquation(equation, values, size)

  const units = new Map(
    equation.symbols.flatMap((name) => {
      const unit = unitOf(byName.get(name))
      return unit ? [[name, unit] as const] : []
    })
  )
  const check = checkDimensions(equation.sides, units)

  const latexOf = (name: string): string => applyNotation(byName.get(name)?.latex ?? name, notation)

  const working = (): string => {
    if (!solution.ok) return ''
    const byDeclared = new Map<string, Value>()
    for (const [name, value] of values) {
      const symbol = byName.get(name)
      if (symbol) byDeclared.set(symbol.latex, value)
    }
    const substituted = applyNotation(substitute(equation.latex, declared, byDeclared), notation)
    const unit = unitLatex(byName.get(solution.unknown)?.unit)
    return `${substituted} \\quad\\Rightarrow\\quad ${latexOf(solution.unknown)} = ${formatValue(solution.value)}${unit}`
  }

  return (
    <div className="formula-calc">
      {equations.length > 1 && (
        <select
          className="formula-scope"
          aria-label={t('formulas.calculate.equation')}
          value={chosen}
          onChange={(event) => setChosen(Number(event.target.value))}
        >
          {equations.map((candidate, index) => (
            <option key={index} value={index}>
              {candidate.latex}
            </option>
          ))}
        </select>
      )}
      <p className="formula-calc-note">{t('formulas.calculate.hint')}</p>
      {hasVectors && (
        <div className="formula-calc-vectors">
          <p className="formula-calc-note">{t('formulas.calculate.vectorHint')}</p>
          <select
            className="formula-scope"
            aria-label={t('formulas.calculate.dimensions')}
            value={String(dimensions)}
            onChange={(event) => {
              const chosenSize = event.target.value
              setDimensions(chosenSize === 'auto' ? 'auto' : (Number(chosenSize) as 2 | 3))
            }}
          >
            <option value="auto">
              {size === 1 ? t('formulas.calculate.dimensionsLine') : t('formulas.calculate.dimensionsAuto', { n: String(size) })}
            </option>
            <option value="2">2D</option>
            <option value="3">3D</option>
          </select>
        </div>
      )}
      <table className="formula-symbols">
        <tbody>
          {equation.symbols.map((name) => {
            const symbol = byName.get(name)
            const solved = solution.ok && solution.unknown === name
            const vector = isVectorSymbol(name)
            const entered = solved ? solution.value : typed.get(name)
            const problem = problems.get(name)
            const kind = problem === 'too-many'
              ? t('formulas.calculate.tooMany', { n: String(size) })
              : problem === 'needs-components'
                ? t('formulas.calculate.needsComponents')
                : !vector || entered === undefined
                  ? ''
                  : isVector(entered) && entered.length > 1
                    ? // A cross product of vectors in the plane points out of it.
                      t('formulas.calculate.vector', { n: String(Math.max(size, entered.length)) })
                    : t('formulas.calculate.component')
            return (
              <tr key={name}>
                <td>
                  <Tex latex={latexOf(name)} />
                </td>
                <td>
                  <input
                    className="formula-calc-input"
                    aria-label={t('formulas.calculate.value', { symbol: name.replace(/ /g, '') })}
                    placeholder={solved ? asTyped(solution.value) : symbol ? pick(symbol.meaning, locale) : ''}
                    data-solved={solved}
                    value={inputs[name] ?? ''}
                    spellCheck={false}
                    onChange={(event) => setInputs({ ...inputs, [name]: event.target.value })}
                  />
                </td>
                <td className="formula-unit">
                  {symbol?.unit && symbol.unit !== '1' ? symbol.unit : ''}
                  {kind && (
                    <span className="formula-calc-kind" data-problem={problem !== undefined}>
                      {kind}
                    </span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {solution.ok ? (
        <div className="formula-calc-result" role="status">
          <Tex latex={`${latexOf(solution.unknown)} = ${formatValue(solution.value)}${unitLatex(byName.get(solution.unknown)?.unit)}`} />
          <button type="button" className="formula-source" onClick={() => onInsert(working())}>
            {t('formulas.calculate.insert')}
          </button>
        </div>
      ) : solution.reason !== 'one-unknown' ? (
        <p className="formula-calc-note" role="status">
          {t(solution.reason === 'cannot-work-out' ? 'formulas.calculate.cannot' : 'formulas.calculate.noSolution')}
        </p>
      ) : null}
      {check.kind === 'agree' && (
        <p className="formula-calc-units" data-agree="true">
          {t('formulas.units.agree', { unit: formatDimension(check.dimension) })}
        </p>
      )}
      {check.kind === 'disagree' && (
        <p className="formula-calc-units" data-agree="false">
          {t('formulas.units.disagree', { left: formatDimension(check.left), right: formatDimension(check.right) })}
        </p>
      )}
    </div>
  )
}
