import { ArrowDownToLine, ChevronDown, Copy, Delete } from 'lucide-react'
import { forwardRef, memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { calculate, CalcError, CONSTANTS, exactForm, formatNumber, hintsFor, reportResult } from '../../../shared/calculator'
import type { Hint, Outcome, Quantity } from '../../../shared/calculator'
import type { MessageKey } from '../../../shared/i18n'
import { macrosVersion } from '../../../shared/mathMacros'
import { forget, plainResult, run, setAngle, setInput, contextOf, useCalculator } from '../calculator/draft'
import type { Entry } from '../calculator/draft'
import { withPowers } from '../calculator/powers'
import { chemistryTarget } from '../chemistry/target'
import { editDocument } from '../editor/registry'
import { insertLatex } from '../formulas/insert'
import { t, useLocale } from '../i18n'
import { pick } from '../../../shared/formulas/model'
import type { DraftPageHandle, DraftPageProps } from '../drafts/types'
import { Tex } from './Tex'

/**
 * A scientific calculator: a line to type into, keys for what is awkward
 * to type, the calculations done so far, and the variables given values.
 * A calculation and its result can go into the note being edited.
 */

function isNote(path: string): boolean {
  return /\.(md|markdown)$/i.test(path)
}

/** What a CalcError says, in the interface language. */
export function describeCalcError(error: CalcError): string {
  const name = error.detail
  switch (error.code) {
    case 'empty':
      return t('calc.error.empty')
    case 'syntax':
      return name ? t('calc.error.syntax', { near: name }) : t('calc.error.syntaxEnd')
    case 'number-gap':
      return t('calc.error.numberGap')
    case 'combination-or-unit': {
      const [n, r] = name.split('C')
      return t('calc.error.combinationOrUnit', { n, r })
    }
    case 'unknown':
      return t('calc.error.unknown', { name })
    case 'arguments':
      return t('calc.error.arguments', { name })
    case 'divide-by-zero':
      return t('calc.error.divideByZero')
    case 'domain':
      return name ? t('calc.error.domain', { name }) : t('calc.error.domainPlain')
    case 'overflow':
      return t('calc.error.overflow')
    case 'not-integer':
      return t('calc.error.notInteger', { name })
    case 'reserved':
      return t('calc.error.reserved', { name })
    case 'no-ans':
      return t('calc.error.noAns')
    case 'dimension': {
      const [from, to] = name.split('|')
      return t('calc.error.dimension', { from: dimensionLabel(from), to: dimensionLabel(to) })
    }
    case 'units-add': {
      const [a, b] = name.split('|')
      return t('calc.error.unitsAdd', { a: dimensionLabel(a), b: dimensionLabel(b) })
    }
    case 'units-function':
      return t('calc.error.unitsFunction', { name })
    case 'turns-add':
      return t('calc.error.turnsAdd')
  }
}

/** A dimension as the calculator's errors give it, `length` or an SI unit, in the interface language. */
function dimensionLabel(text: string): string {
  return /^[a-zA-Z]+$/.test(text) && `units.dim.${text}` in UNIT_DIMENSIONS ? t(`units.dim.${text}` as MessageKey) : text
}

const UNIT_DIMENSIONS = Object.fromEntries(
  ['length', 'mass', 'time', 'current', 'temperature', 'amount', 'luminous', 'area', 'volume', 'speed', 'acceleration', 'force', 'pressure', 'energy', 'power', 'charge', 'voltage', 'resistance', 'capacitance', 'inductance', 'fluxDensity', 'flux', 'conductance', 'frequency', 'density', 'none'].map((name) => [`units.dim.${name}`, true])
)

/** The same quantity in other units, shortly: 104.6 km/h · 95.33 ft/s. */
function alternativesText(quantity: Quantity): string {
  return quantity.alternatives.map((part) => `${formatNumber(part.value, 4).shown} ${part.unit}`).join(' · ')
}

/** What a conversion says besides its result: the other units, and how a temperature or F and C were read. */
function QuantityNotes({ quantity }: { quantity: Quantity }) {
  return (
    <>
      {quantity.alternatives.length > 0 && (
        <p className="calc-note calc-alternatives">
          {t('calc.alsoIs')} {withPowers(alternativesText(quantity))}
        </p>
      )}
      {quantity.reading && <p className="calc-note calc-hint">{t('calc.reading')}</p>}
      {quantity.assumedScale && <p className="calc-note calc-hint">{t('calc.assumedScale')}</p>}
    </>
  )
}

function hintText(hint: Hint): string {
  switch (hint.kind) {
    case 'pi-in-degrees':
      return t('calc.hint.piInDegrees')
    case 'degrees-in-radians':
      return t('calc.hint.degreesInRadians', { angle: hint.angle })
    case 'gravity':
      return t('calc.hint.gravity')
    case 'planck':
      return t('calc.hint.planck')
    case 'percent-base':
      return t('calc.hint.percentBase')
    case 'divide-fraction':
      return t('calc.hint.divideFraction')
    case 'zero-power-zero':
      return t('calc.hint.zeroPowerZero')
  }
}

interface Key {
  /** As shown on the key. */
  label: string
  /** What it types; a function, as `sin(`. */
  text?: string
  /** What it does besides typing. */
  action?: 'clear' | 'backspace' | 'equals' | 'inverse' | 'angle'
  title?: MessageKey
  kind?: 'digit' | 'operator' | 'function' | 'control'
}

/** The keys, five to a row; the second of a pair is what Inv gives. */
function keys(inverse: boolean, angle: string): Key[] {
  const pick = (plain: Key, inverted: Key): Key => (inverse ? inverted : plain)
  const fn = (label: string, text: string): Key => ({ label, text, kind: 'function' })
  return [
    { label: angle === 'deg' ? 'DEG' : 'RAD', action: 'angle', title: 'calc.angle', kind: 'control' },
    { label: 'Inv', action: 'inverse', title: 'calc.inverse', kind: 'control' },
    { label: '(', text: '(', kind: 'operator' },
    { label: ')', text: ')', kind: 'operator' },
    { label: 'AC', action: 'clear', title: 'calc.clear', kind: 'control' },

    pick(fn('sin', 'sin('), fn('sin⁻¹', 'asin(')),
    pick(fn('cos', 'cos('), fn('cos⁻¹', 'acos(')),
    pick(fn('tan', 'tan('), fn('tan⁻¹', 'atan(')),
    pick(fn('ln', 'ln('), fn('eˣ', 'e^(')),
    pick(fn('log', 'log('), fn('10ˣ', '10^(')),

    pick(fn('x²', '²'), fn('x³', '³')),
    pick(fn('xʸ', '^'), fn('ʸ√x', 'root(')),
    pick(fn('√', '√('), fn('∛', '∛(')),
    pick(fn('n!', '!'), fn('nCr', 'nCr(')),
    pick(fn('π', 'π'), fn('nPr', 'nPr(')),

    { label: '7', text: '7', kind: 'digit' },
    { label: '8', text: '8', kind: 'digit' },
    { label: '9', text: '9', kind: 'digit' },
    { label: '⌫', action: 'backspace', title: 'calc.backspace', kind: 'control' },
    { label: '÷', text: '÷', kind: 'operator' },

    { label: '4', text: '4', kind: 'digit' },
    { label: '5', text: '5', kind: 'digit' },
    { label: '6', text: '6', kind: 'digit' },
    pick({ label: 'e', text: 'e', kind: 'function' }, fn('|x|', 'abs(')),
    { label: '×', text: '×', kind: 'operator' },

    { label: '1', text: '1', kind: 'digit' },
    { label: '2', text: '2', kind: 'digit' },
    { label: '3', text: '3', kind: 'digit' },
    pick({ label: 'Ans', text: 'Ans', title: 'calc.ans', kind: 'function' }, fn(',', ', ')),
    { label: '−', text: '−', kind: 'operator' },

    { label: '0', text: '0', kind: 'digit' },
    { label: '.', text: '.', kind: 'digit' },
    pick({ label: 'EE', text: 'E', title: 'calc.exponent', kind: 'function' }, fn('°', '°')),
    { label: '=', action: 'equals', kind: 'control' },
    { label: '+', text: '+', kind: 'operator' }
  ]
}

/** Puts math into the note in front, or copies it when there is none. Says which. */
function insertIntoNote(activePath: string | null, latex: string): boolean {
  const path = activePath ?? chemistryTarget()
  return path !== null && editDocument(path, (state) => insertLatex(state, latex, [], isNote(path)))
}

const EXAMPLES = [
  { input: '1/3 + 1/6', label: 'calc.fractions' },
  { input: 'sqrt(3^2 + 4^2)', label: 'calc.squareRoot' },
  { input: '10 deltaF to deltaC', label: 'calc.temperature' }
] as const

/** A conversion's destination belongs on the display, not in the equation copied into a note. */
const Expression = memo(function Expression({ latex, shown, quantity }: { latex?: string; shown: string; quantity?: Quantity }) {
  const plain = <>{withPowers(shown)}</>
  if (!latex) return plain
  const target = quantity?.explicitTarget ? ` \\to ${quantity.unitLatex}` : ''
  return <Tex latex={latex + target} display fallback={plain} />
})

function Examples({ onChoose }: { onChoose(input: string): void }) {
  return (
    <li className="calc-empty">
      <span className="calc-section-title">{t('calc.empty')}</span>
      {EXAMPLES.map(({ input, label }) => {
        const example = calculate(input, { angle: 'deg', variables: new Map(), ans: null })
        return (
          <button key={input} type="button" title={input} onClick={() => onChoose(input)}>
            <span>{t(label)}</span>
            <Expression {...example} />
          </button>
        )
      })}
    </li>
  )
}

/** Show the exact form before the decimal so that rounding never turns into an equality. */
const Result = memo(function Result({ result }: { result: Outcome | Entry }) {
  const { value, exact, quantity, degrees, approximate } = result
  const form = exactForm(value, exact)
  // Ans may already have been rounded on the left of the equation.
  const relation = approximate ? '≈' : '='
  if (quantity) {
    if (form && quantity.unit === 'rad' && !quantity.parts) {
      return <span>{relation} <Tex latex={`${form.latex}\\,\\mathrm{rad}`} fallback={<>{form.shown} rad</>} /></span>
    }
    const parts = quantity.parts ?? [{ value, unit: quantity.unit }]
    const formatted = parts.map((part) => ({ ...formatNumber(part.value), unit: part.unit }))
    const whole = formatted.every((part) => part.whole)
    const text = formatted.map(({ shown, unit }) => unit ? `${shown}${unit === '°' ? '' : ' '}${unit}` : shown).join(' ')
    return <span>{whole ? relation : '≈'} {withPowers(text)}</span>
  }
  const number = formatNumber(value)
  const decimalRelation = number.whole && (form || !approximate) ? '=' : '≈'
  return (
    <>
      {form && (
        <span className="calc-entry-exact">
          {relation} <Tex latex={form.latex} fallback={<>{form.shown}</>} />{degrees && '°'}
        </span>
      )}
      <span>{decimalRelation} {withPowers(number.shown)}{degrees && '°'}</span>
    </>
  )
})

function EntryRow(props: {
  entry: Entry
  onEdit(): void
  onUse(): void
  onInsert(): void
  onCopy(text: string): void
}) {
  const { entry } = props
  const copyRounded = async (): Promise<void> => {
    const options = ([3, 4, 6] as const).map((digits) => ({
      id: String(digits),
      text: reportResult(entry, digits)
    }))
    const choice = await window.stemma.showContextMenu(options.map(({ id, text }) => ({
      id,
      label: t('calc.copyDigits', { digits: id, text })
    })))
    const selected = options.find(({ id }) => id === choice)
    if (selected) props.onCopy(selected.text)
  }
  return (
    <li className="calc-entry">
      <button type="button" className="calc-entry-input" aria-label={entry.shown} title={`${t('calc.edit')} · ${entry.input}`} onClick={props.onEdit}>
        <Expression latex={entry.expressionLatex} shown={entry.shown} quantity={entry.quantity} />
      </button>
      <div className="calc-entry-result">
        <button type="button" className="calc-entry-value" title={t('calc.useResult')} onClick={props.onUse}>
          <Result result={entry} />
        </button>
        <span className="calc-entry-actions">
          <button type="button" className="icon-button" title={t('calc.insert')} aria-label={t('calc.insert')} onClick={props.onInsert}>
            <ArrowDownToLine size={15} />
          </button>
          <button
            type="button"
            className="icon-button"
            title={t('calc.copy')}
            aria-label={t('calc.copy')}
            onClick={() => props.onCopy(plainResult(entry))}
            onContextMenu={(event) => {
              event.preventDefault()
              void copyRounded()
            }}
          >
            <Copy size={14} />
          </button>
          <button
            type="button"
            className="icon-button calc-copy-digits"
            title={t('calc.copyRounded')}
            aria-label={t('calc.copyRounded')}
            aria-haspopup="menu"
            onClick={() => void copyRounded()}
          >
            <ChevronDown size={12} />
          </button>
          <button type="button" className="icon-button calc-copy-tex" title={t('ctx.copyLatex')} aria-label={t('ctx.copyLatex')} onClick={() => props.onCopy(entry.latex)}>
            TeX
          </button>
        </span>
      </div>
      {entry.quantity && entry.quantity.alternatives.length > 0 && <p className="calc-entry-alternatives">{withPowers(alternativesText(entry.quantity))}</p>}
    </li>
  )
}

export const CalculatorPanel = forwardRef<DraftPageHandle, DraftPageProps>(function CalculatorPanel(props, ref) {
  const locale = useLocale()
  const state = useCalculator()
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [inverse, setInverse] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  /** Which earlier calculation ↑ and ↓ have brought back, counted from the last; null when none. */
  const [recalled, setRecalled] = useState<number | null>(null)

  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus() }), [])

  useEffect(() => {
    if (notice === null) return
    const timer = setTimeout(() => setNotice(null), 2500)
    return () => clearTimeout(timer)
  }, [notice])

  // The newest calculation stays in sight: on each new list, not its length, which stops growing once it is full.
  useLayoutEffect(() => {
    const list = listRef.current
    if (list) list.scrollTop = 0
  }, [state.history, props.active])

  const context = useMemo(() => contextOf(state), [state])
  /** The result shown while typing, before Enter. */
  const checked = useMemo(() => {
    if (state.input.trim() === '') return null
    try {
      return calculate(state.input, context)
    } catch (caught) {
      if (caught instanceof CalcError &&
          (caught.code === 'combination-or-unit' || (caught.code === 'number-gap' && /\d\s+\d{3}/.test(state.input)))) return caught
      return null
    }
  }, [state.input, context])
  const preview = checked instanceof CalcError ? null : checked
  const hints = useMemo(() => {
    // A hint is extra: whatever it trips on must not stop the page.
    try {
      return hintsFor(state.input, context)
    } catch {
      return []
    }
  }, [state.input, context])

  // Set the caret as soon as React writes the new value. A callback on the
  // next frame can collapse a selection made after clicking a key or result.
  const editInput = (next: string, caret: number): void => {
    flushSync(() => {
      setInput(next)
      setError(null)
      setRecalled(null)
    })
    inputRef.current?.focus()
    inputRef.current?.setSelectionRange(caret, caret)
  }

  /** Types `text` where the cursor is, in place of what is selected. */
  const type = (text: string): void => {
    const input = inputRef.current
    const value = state.input
    const from = input?.selectionStart ?? value.length
    const to = input?.selectionEnd ?? value.length
    editInput(value.slice(0, from) + text + value.slice(to), from + text.length)
  }

  const backspace = (): void => {
    const input = inputRef.current
    const value = state.input
    let from = input?.selectionStart ?? value.length
    const to = input?.selectionEnd ?? value.length
    if (from === to) {
      // A function name and its bracket go together: `sin(`.
      const name = /[A-Za-z]+\($/.exec(value.slice(0, from))
      from = name ? from - name[0].length : Math.max(0, from - 1)
    }
    editInput(value.slice(0, from) + value.slice(to), from)
  }

  const equals = (): void => {
    if (state.input.trim() === '') return
    try {
      run(state.input)
      setError(null)
      setRecalled(null)
    } catch (caught) {
      if (!(caught instanceof CalcError)) throw caught
      setError(describeCalcError(caught))
    }
    inputRef.current?.focus()
  }

  const press = (key: Key): void => {
    switch (key.action) {
      case 'clear':
        setInput('')
        setError(null)
        inputRef.current?.focus()
        return
      case 'backspace':
        backspace()
        return
      case 'equals':
        equals()
        return
      case 'inverse':
        setInverse((on) => !on)
        return
      case 'angle':
        setError(null)
        setAngle(state.angle === 'deg' ? 'rad' : 'deg')
        return
    }
    if (key.text) type(key.text)
    // Inv is for one key, as on a calculator.
    if (inverse) setInverse(false)
  }

  const recall = (step: 1 | -1): void => {
    const count = state.history.length
    if (count === 0) return
    setError(null)
    const next = recalled === null ? (step === 1 ? 0 : null) : recalled + step
    if (next === null || next < 0) {
      setRecalled(null)
      setInput('')
      return
    }
    const index = Math.min(next, count - 1)
    setRecalled(index)
    setInput(state.history[count - 1 - index].input)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault()
      equals()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      recall(1)
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      recall(-1)
    } else if (event.key === 'Escape' && state.input !== '') {
      event.preventDefault()
      setInput('')
      setError(null)
    }
  }

  const copy = (text: string, message: MessageKey = 'calc.copied'): void => {
    void navigator.clipboard.writeText(text).then(
      () => setNotice(t(message)),
      () => setNotice(t('calc.copyFailed'))
    )
  }

  const insert = (latex: string): void => {
    if (!insertIntoNote(props.activePath, latex)) copy(latex, 'calc.noNote')
  }

  const variables = Object.entries(state.variables)
  // Reuse typeset history while typing, but render it afresh when the user's math commands change.
  const macros = macrosVersion()
  return (
    <section className="calculator-panel" aria-label={t('calc.title')}>
      <div className="calc-scroll" ref={listRef}>
        <ol className="calc-history" aria-live="polite">
          {state.history.length === 0 && !state.input && <Examples onChoose={(input) => editInput(input, input.length)} />}
          {state.history.map((entry, index) => (
            <EntryRow
              key={`${macros}:${index}`}
              entry={entry}
              onEdit={() => editInput(entry.input, entry.input.length)}
              onUse={() => type(plainResult(entry))}
              onInsert={() => insert(entry.latex)}
              onCopy={copy}
            />
          ))}
        </ol>
      </div>
      {notice && <p role="status" className="formula-notice calc-notice">{notice}</p>}
      <div className="calc-display">
        <input
          ref={inputRef}
          className="calc-input"
          value={state.input}
          placeholder={t('calc.input')}
          aria-label={t('calc.input')}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => {
            setInput(event.target.value)
            setError(null)
            setRecalled(null)
          }}
          onKeyDown={onKeyDown}
        />
        {error ? (
          <div role="alert" className="calc-preview" data-error="true">{error}</div>
        ) : preview && (
          <div className="calc-preview">
            <span className="calc-preview-expression"><Expression {...preview} /></span>
            <span className="calc-preview-value"><Result result={preview} /></span>
          </div>
        )}
        {!error && preview && preview.constants.some((constant) => !constant.math) && (
          <p className="calc-note">
            {withPowers(t('calc.usesConstants', {
              list: preview.constants.filter((constant) => !constant.math).map((constant) => `${constant.name} = ${formatNumber(constant.value, 6).shown}${constant.unit ? ` ${constant.unit}` : ''}`).join(', ')
            }))}
          </p>
        )}
        {!error && preview?.quantity && <QuantityNotes quantity={preview.quantity} />}
        {!error && checked instanceof CalcError && <p className="calc-note calc-hint">{describeCalcError(checked)}</p>}
        {hints.map((hint) => (
          <p key={hint.kind} className="calc-note calc-hint">
            {hintText(hint)}
          </p>
        ))}
      </div>
      <div className="calc-keys" role="group" aria-label={t('calc.keypad')}>
        {keys(inverse, state.angle).map((key, index) => (
          <button
            key={index}
            type="button"
            className="calc-key"
            data-kind={key.kind}
            data-action={key.action}
            aria-pressed={key.action === 'inverse' ? inverse : undefined}
            aria-label={key.action === 'backspace' ? t('calc.backspace') : undefined}
            title={key.title ? t(key.title) : undefined}
            // Keeps the cursor where it is in the line.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => press(key)}
          >
            {key.action === 'backspace' ? <Delete size={15} /> : key.label}
          </button>
        ))}
      </div>
      {variables.length > 0 && (
        <div className="calc-variables" aria-label={t('calc.variables')}>
          <span className="calc-section-title">{t('calc.variables')}</span>
          {variables.map(([name, variable]) => (
            <span key={name} className="calc-chip">
              <button type="button" className="calc-chip-name" onMouseDown={(event) => event.preventDefault()} onClick={() => type(name)}>
                {name} = {withPowers(formatNumber(variable.value).shown)}
              </button>
              <button type="button" className="calc-chip-forget" title={t('calc.forget', { name })} aria-label={t('calc.forget', { name })} onClick={() => forget(name)}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <details className="calc-constants">
        <summary>{t('calc.constants')}</summary>
        <ul>
          {CONSTANTS.map((constant) => (
            <li key={constant.name}>
              <button
                type="button"
                title={constant.title && pick(constant.title, locale)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => type(constant.name)}
              >
                <span className="calc-constant-name">{constant.name}</span>
                <span className="calc-constant-value">
                  {withPowers(formatNumber(constant.value).shown)}
                  {constant.unit && withPowers(` ${constant.unit}`)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </details>
    </section>
  )
})
