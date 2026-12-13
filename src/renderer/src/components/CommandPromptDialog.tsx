import { useEffect, useRef, useState } from 'react'
import { closePrompt, usePrompt } from '../languageCommands'
import type { CommandPrompt } from '../languageCommands'
import { t, useLocale } from '../i18n'

/** Asks for a command line, such as how to run a file, and runs it in a terminal. */
export function CommandPromptDialog() {
  const prompt = usePrompt()
  // A new prompt starts afresh.
  return prompt ? <PromptBox key={prompt.title + prompt.value} prompt={prompt} /> : null
}

function PromptBox({ prompt }: { prompt: CommandPrompt }) {
  useLocale()
  const [value, setValue] = useState(prompt.value)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const field = input.current
    if (!field) return
    field.focus()
    // The cursor at the end, so that arguments can be typed at once.
    field.setSelectionRange(field.value.length, field.value.length)
  }, [])

  const submit = (): void => {
    const line = value.trim()
    if (!line) return
    closePrompt()
    prompt.submit(line)
  }

  return (
    <div className="command-prompt-backdrop" onMouseDown={closePrompt}>
      <form
        className="command-prompt"
        role="dialog"
        aria-label={prompt.title}
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            closePrompt()
          }
        }}
      >
        <div className="command-prompt-title">{prompt.title}</div>
        <input
          ref={input}
          className="command-prompt-input"
          value={value}
          spellCheck={false}
          aria-label={prompt.title}
          onChange={(event) => setValue(event.target.value)}
        />
        <div className="command-prompt-footer">
          <span className="settings-hint">{prompt.hint}</span>
          <button type="button" className="dialog-button" onClick={closePrompt}>
            {t('dialog.cancel')}
          </button>
          <button type="submit" className="dialog-button" data-primary="true">
            {prompt.action ?? t('langMenu.prompt.run')}
          </button>
        </div>
      </form>
    </div>
  )
}
