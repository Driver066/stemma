import { useMemo, useState } from 'react'
import {
  equationsOf,
  formatNumber,
  readValue,
  solveEquation,
  substitute,
  symbolName
} from '../../../shared/formulas/calculate'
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
 * whether the units of the two sides agree.
 */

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

  const values = new Map<string, number>()
  for (const name of equation.symbols) {
    const value = readValue(inputs[name] ?? '')
    if (value !== null) values.set(name, value)
  }
  const solution = solveEquation(equation, values)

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
    const byDeclared = new Map<string, number>()
    for (const [name, value] of values) {
      const symbol = byName.get(name)
      if (symbol) byDeclared.set(symbol.latex, value)
    }
    const substituted = applyNotation(substitute(equation.latex, declared, byDeclared), notation)
    const unit = unitLatex(byName.get(solution.unknown)?.unit)
    return `${substituted} \\quad\\Rightarrow\\quad ${latexOf(solution.unknown)} = ${formatNumber(solution.value)}${unit}`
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
      <table className="formula-symbols">
        <tbody>
          {equation.symbols.map((name) => {
            const symbol = byName.get(name)
            const solved = solution.ok && solution.unknown === name
            return (
              <tr key={name}>
                <td>
                  <Tex latex={latexOf(name)} />
                </td>
                <td>
                  <input
                    className="formula-calc-input"
                    aria-label={t('formulas.calculate.value', { symbol: name.replace(/ /g, '') })}
                    placeholder={solved ? formatNumber(solution.value).replace(/ \\times 10\^\{(-?\d+)\}/, 'e$1') : symbol ? pick(symbol.meaning, locale) : ''}
                    data-solved={solved}
                    value={inputs[name] ?? ''}
                    spellCheck={false}
                    onChange={(event) => setInputs({ ...inputs, [name]: event.target.value })}
                  />
                </td>
                <td className="formula-unit">{symbol?.unit && symbol.unit !== '1' ? symbol.unit : ''}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {solution.ok ? (
        <div className="formula-calc-result" role="status">
          <Tex latex={`${latexOf(solution.unknown)} = ${formatNumber(solution.value)}${unitLatex(byName.get(solution.unknown)?.unit)}`} />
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
