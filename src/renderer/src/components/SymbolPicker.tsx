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
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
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
          if (chosen.length > 0) choice.done(choice.symbols.filter((name) => chosen.includes(name)))
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            choice.done(null)
          } else if (event.key === 'Enter') {
            event.preventDefault()
            // With one to choose, Enter on a symbol chooses it.
            const name = (event.target as HTMLElement).dataset.symbol
            if (!choice.multiple && name !== undefined) choice.done([name])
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
                if (choice.multiple) toggle(name)
                else choice.done([name])
              }}
            >
              <Tex latex={symbolLatex(name)} />
            </button>
          ))}
        </div>
        <div className="command-prompt-footer">
          <span className="settings-hint">{t(choice.multiple ? 'symbolic.pick.hintMany' : 'symbolic.pick.hintOne')}</span>
          <button type="button" onClick={() => choice.done(null)}>
            {t('dialog.cancel')}
          </button>
          <button type="submit" className="primary-button" disabled={chosen.length === 0}>
            {t('symbolic.pick.go')}
          </button>
        </div>
      </form>
    </div>
  )
}
