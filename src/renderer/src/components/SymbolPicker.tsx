import { useEffect, useRef, useState } from 'react'
import { symbolLatex } from '../../../shared/symbolic'
import { useSymbolChoice } from '../formulas/symbolPicker'
import type { SymbolChoice } from '../formulas/symbolPicker'
import { t, useLocale } from '../i18n'
import { Tex } from './Tex'

/** Asks which symbols a symbolic command is about: what to differentiate by, what to solve for. */
export function SymbolPicker() {
  const choice = useSymbolChoice()
  return choice ? <PickerBox key={choice.title + choice.symbols.join(',')} choice={choice} /> : null
}

function PickerBox({ choice }: { choice: SymbolChoice }) {
  useLocale()
  const [chosen, setChosen] = useState<string[]>(choice.chosen)
  const [point, setPoint] = useState(choice.point ?? '')
  const [bounds, setBounds] = useState<[string, string]>(choice.bounds ?? ['', ''])
  const form = useRef<HTMLFormElement>(null)
  const asksPoint = choice.point !== undefined
  const asksBounds = choice.bounds !== undefined
  const boundsGiven = !asksBounds || (bounds[0].trim() !== '' && bounds[1].trim() !== '')
  // With a point or bounds to give too, a click chooses a symbol and Enter goes.
  const goesAtOnce = !choice.multiple && !asksPoint && !asksBounds
  const finish = (names: string[]): void => {
    const picked = choice.symbols.filter((name) => names.includes(name))
    if (asksBounds) {
      if (!boundsGiven) {
        form.current?.querySelector<HTMLInputElement>('.symbol-picker-bound input:placeholder-shown')?.focus()
        return
      }
      choice.done(picked, undefined, [bounds[0].trim(), bounds[1].trim()])
    } else if (asksPoint) choice.done(picked, point.trim() || '0')
    else choice.done(picked)
  }

  useEffect(() => {
    // The lower bound takes the focus when there are bounds to give and the variable is known.
    if (asksBounds && choice.chosen.length > 0) {
      form.current?.querySelector<HTMLInputElement>('.symbol-picker-bound input')?.focus()
      return
    }
    // The first chosen symbol, or the first, takes the focus, so that Enter goes at once.
    const buttons = form.current?.querySelectorAll<HTMLButtonElement>('.symbol-picker-symbol')
    const first = [...(buttons ?? [])].find((button) => button.getAttribute('aria-pressed') === 'true') ?? buttons?.[0]
    first?.focus()
  }, [])

  const toggle = (name: string): void => {
    if (!choice.multiple) setChosen([name])
    else setChosen((before) => (before.includes(name) ? before.filter((each) => each !== name) : [...before, name]))
  }

  return (
    <div className="command-prompt-backdrop" onMouseDown={() => choice.done(null)}>
      <form
        ref={form}
        className="command-prompt symbol-picker"
        role="dialog"
        aria-label={choice.title}
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault()
          if (chosen.length > 0) finish(chosen)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            choice.done(null)
          } else if (event.key === 'Enter') {
            event.preventDefault()
            // With one to choose, Enter on a symbol chooses it.
            const name = (event.target as HTMLElement).dataset.symbol
            if (!choice.multiple && name !== undefined) {
              setChosen([name])
              finish([name])
            }
            else form.current?.requestSubmit()
          }
        }}
      >
        <div className="command-prompt-title">{choice.title}</div>
        <div className="symbol-picker-symbols">
          {choice.symbols.map((name) => (
            <button
              key={name}
              type="button"
              className="symbol-picker-symbol"
              data-symbol={name}
              aria-pressed={chosen.includes(name)}
              aria-label={symbolLatex(name)}
              onClick={() => {
                if (goesAtOnce) choice.done([name])
                else toggle(name)
              }}
            >
              <Tex latex={symbolLatex(name)} />
            </button>
          ))}
        </div>
        {asksPoint && (
          <label className="symbol-picker-point">
            <span>{t('symbolic.pick.point')}</span>
            <input
              type="text"
              value={point}
              spellCheck={false}
              aria-label={t('symbolic.pick.point')}
              onChange={(event) => setPoint(event.target.value)}
            />
          </label>
        )}
        {asksBounds && (
          <div className="symbol-picker-bounds">
            {(['lower', 'upper'] as const).map((which, index) => (
              <label key={which} className="symbol-picker-point symbol-picker-bound">
                <span>{t(`symbolic.pick.${which}`)}</span>
                <input
                  type="text"
                  value={bounds[index]}
                  placeholder={index === 0 ? 'a' : 'b'}
                  spellCheck={false}
                  aria-label={t(`symbolic.pick.${which}`)}
                  onChange={(event) => {
                    const value = event.target.value
                    setBounds((before) => (index === 0 ? [value, before[1]] : [before[0], value]))
                  }}
                />
              </label>
            ))}
          </div>
        )}
        <div className="command-prompt-footer">
          <span className="settings-hint">
            {t(
              choice.multiple
                ? 'symbolic.pick.hintMany'
                : asksBounds
                  ? 'symbolic.pick.hintBounds'
                  : asksPoint
                    ? 'symbolic.pick.hintPoint'
                    : 'symbolic.pick.hintOne'
            )}
          </span>
          <button type="button" className="dialog-button" onClick={() => choice.done(null)}>
            {t('dialog.cancel')}
          </button>
          <button type="submit" className="dialog-button" data-primary="true" disabled={chosen.length === 0 || !boundsGiven}>
            {t('symbolic.pick.go')}
          </button>
        </div>
      </form>
    </div>
  )
}
