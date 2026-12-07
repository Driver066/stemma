import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { calculate, CalcError, CONSTANTS, exactForm, formatNumber, hintsFor } from '../../../shared/calculator'
import type { Hint } from '../../../shared/calculator'
import type { MessageKey } from '../../../shared/i18n'
import { forget, plainResult, run, setAngle, setInput, contextOf, useCalculator } from '../calculator/draft'
import type { Entry } from '../calculator/draft'
import { chemistryTarget } from '../chemistry/target'
import { editDocument } from '../editor/registry'
import { insertLatex } from '../formulas/insert'
import { t, useLocale } from '../i18n'
import { pick } from '../../../shared/formulas/model'
import { Tex } from './Tex'

/**
 * A scientific calculator: a line to type into, keys for what is awkward
 * to type, the calculations done so far, and the variables given values.
 * A calculation and its result can go into the note being edited.
 */

export interface CalculatorHandle {
  focus(): void
}

interface CalculatorProps {
  /** Whether it can be seen. */
  active: boolean
  /** The file in front, which results go into when it is a note. */
  activePath: string | null
}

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
  }
}

function hintText(hint: Hint): string {
  return hint.kind === 'pi-in-degrees' ? t('calc.hint.piInDegrees') : t('calc.hint.degreesInRadians', { angle: hint.angle })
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

function EntryRow(props: {
  entry: Entry
  onEdit(): void
  onUse(): void
  onInsert(): void
  onCopy(): void
}) {
  const { entry } = props
  const number = formatNumber(entry.value)
  const exact = exactForm(entry.value, entry.exact)
  return (
    <li className="calc-entry">
      <button type="button" className="calc-entry-input" title={t('calc.edit')} onClick={props.onEdit}>
        {entry.shown}
      </button>
      <div className="calc-entry-result">
        <button type="button" className="calc-entry-value" title={t('calc.useResult')} onClick={props.onUse}>
          = {number.shown}
          {entry.degrees && '°'}
          {exact && (
            <span className="calc-entry-exact">
              {' '}= {exact.shown}
              {entry.degrees && '°'}
            </span>
          )}
        </button>
        <span className="calc-entry-actions">
          <button type="button" className="icon-button" title={t('calc.insert')} aria-label={t('calc.insert')} onClick={props.onInsert}>
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10" />
            </svg>
          </button>
          <button type="button" className="icon-button" title={t('calc.copy')} aria-label={t('calc.copy')} onClick={props.onCopy}>
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
              <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
              <path d="M10.5 3.5v-.5a1 1 0 00-1-1h-6a1 1 0 00-1 1v6a1 1 0 001 1h.5" />
            </svg>
          </button>
        </span>
      </div>
    </li>
  )
}

export const CalculatorPanel = forwardRef<CalculatorHandle, CalculatorProps>(function CalculatorPanel(props, ref) {
  const locale = useLocale()
  const state = useCalculator()
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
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

  // The newest calculation stays in sight.
  useLayoutEffect(() => {
    const list = listRef.current
    if (list) list.scrollTop = list.scrollHeight
  }, [state.history.length, props.active])

  const context = useMemo(() => contextOf(state), [state])
  /** The result shown while typing, before Enter. */
  const preview = useMemo(() => {
    if (state.input.trim() === '') return null
    try {
      const outcome = calculate(state.input, context)
      const exact = exactForm(outcome.value, outcome.exact)
      const unit = outcome.degrees ? '°' : ''
      const text = `= ${formatNumber(outcome.value).shown}${unit}${exact ? ` = ${exact.shown}${unit}` : ''}`
      return { text, latex: outcome.latex, constants: outcome.constants }
    } catch {
      return null
    }
  }, [state.input, context])
  const hints = useMemo(() => {
    // A hint is extra: whatever it trips on must not stop the page.
    try {
      return hintsFor(state.input, context)
    } catch {
      return []
    }
  }, [state.input, context])

  /** Types `text` where the cursor is, in place of what is selected. */
  const type = (text: string): void => {
    const input = inputRef.current
    const value = state.input
    const from = input?.selectionStart ?? value.length
    const to = input?.selectionEnd ?? value.length
    const next = value.slice(0, from) + text + value.slice(to)
    setInput(next)
    setError(null)
    const caret = from + text.length
    requestAnimationFrame(() => {
      input?.focus()
      input?.setSelectionRange(caret, caret)
    })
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
    setInput(value.slice(0, from) + value.slice(to))
    setError(null)
    requestAnimationFrame(() => {
      input?.focus()
      input?.setSelectionRange(from, from)
    })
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

  const copy = (text: string): void => {
    void navigator.clipboard.writeText(text)
    setNotice(t('calc.copied'))
  }

  const insert = (latex: string): void => {
    if (!insertIntoNote(props.activePath, latex)) {
      void navigator.clipboard.writeText(latex)
      setNotice(t('calc.noNote'))
    }
  }

  const variables = Object.entries(state.variables)
  return (
    <section className="calculator-panel" aria-label={t('calc.title')}>
      <ol className="calc-history" ref={listRef} aria-live="polite">
        {state.history.length === 0 && <li className="calc-empty">{t('calc.empty')}</li>}
        {state.history.map((entry, index) => (
          <EntryRow
            key={index}
            entry={entry}
            onEdit={() => {
              setInput(entry.input)
              inputRef.current?.focus()
            }}
            onUse={() => type(plainResult(entry))}
            onInsert={() => insert(entry.latex)}
            onCopy={() => copy(plainResult(entry))}
          />
        ))}
      </ol>
      {notice && <p className="formula-notice calc-notice">{notice}</p>}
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
        <div className="calc-preview" data-error={error !== null ? 'true' : undefined}>
          {error ?? (preview ? <Tex latex={preview.latex} /> : null)}
          {!error && preview && <span className="calc-preview-value">{preview.text}</span>}
        </div>
        {!error && preview && preview.constants.some((constant) => !constant.math) && (
          <p className="calc-note">
            {t('calc.usesConstants', {
              list: preview.constants.filter((constant) => !constant.math).map((constant) => `${constant.name} = ${formatNumber(constant.value, 6).shown}${constant.unit ? ` ${constant.unit}` : ''}`).join(', ')
            })}
          </p>
        )}
        {hints.map((hint) => (
          <p key={hint.kind} className="calc-note calc-hint">
            {hintText(hint)}
          </p>
        ))}
      </div>
      <div className="calc-keys" role="group">
        {keys(inverse, state.angle).map((key, index) => (
          <button
            key={index}
            type="button"
            className="calc-key"
            data-kind={key.kind}
            data-action={key.action}
            data-on={(key.action === 'inverse' && inverse) || undefined}
            title={key.title ? t(key.title) : undefined}
            // Keeps the cursor where it is in the line.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => press(key)}
          >
            {key.label}
          </button>
        ))}
      </div>
      {variables.length > 0 && (
        <div className="calc-variables" aria-label={t('calc.variables')}>
          <span className="calc-section-title">{t('calc.variables')}</span>
          {variables.map(([name, variable]) => (
            <span key={name} className="calc-chip">
              <button type="button" className="calc-chip-name" onMouseDown={(event) => event.preventDefault()} onClick={() => type(name)}>
                {name} = {formatNumber(variable.value).shown}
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
                  {formatNumber(constant.value).shown}
                  {constant.unit && ` ${constant.unit}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </details>
    </section>
  )
})
