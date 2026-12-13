import { useEffect, useMemo, useRef, useState } from 'react'
import { typesetDefinitions } from '../../../shared/formulas/latex'
import { t } from '../i18n'
import katex from '../katex'

/**
 * Where the LaTeX of a formula on a drawing is written, with the formula
 * typeset below it while typing. ⌘/Ctrl+Enter puts it on the board, Escape
 * leaves it.
 */
export function FormulaDialog({ initial, editing, onDone }: { initial: string; editing: boolean; onDone(tex: string | null): void }) {
  const [tex, setTex] = useState(initial)
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    field.current?.focus()
    field.current?.select()
  }, [])
  const preview = useMemo(
    () =>
      tex.trim() === ''
        ? ''
        : katex.renderToString(typesetDefinitions(tex), { displayMode: true, throwOnError: false, errorColor: 'var(--danger)', strict: 'ignore', trust: false }),
    [tex]
  )
  const done = (): void => onDone(tex.trim() === '' ? null : tex.trim())
  return (
    <div
      className="drawing-formula"
      role="dialog"
      aria-label={editing ? t('drawing.editFormula') : t('drawing.addFormula')}
      // Keys typed here are not the board's shortcuts.
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Escape') {
          event.preventDefault()
          onDone(null)
        } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault()
          done()
        }
      }}
    >
      <label className="drawing-formula-label" htmlFor="drawing-formula-tex">
        {editing ? t('drawing.editFormula') : t('drawing.addFormula')}
      </label>
      <textarea
        id="drawing-formula-tex"
        ref={field}
        className="drawing-formula-tex"
        value={tex}
        spellCheck={false}
        rows={3}
        placeholder="\int_0^1 x^2\,dx = \frac{1}{3}"
        onChange={(event) => setTex(event.target.value)}
      />
      <div className="drawing-formula-preview" dangerouslySetInnerHTML={{ __html: preview }} />
      <div className="drawing-formula-buttons">
        <span className="muted">{t('drawing.formulaHint')}</span>
        <button type="button" className="settings-button" onClick={() => onDone(null)}>
          {t('dialog.cancel')}
        </button>
        <button type="button" className="settings-button settings-button-primary" disabled={tex.trim() === ''} onClick={done}>
          {editing ? t('drawing.updateFormula') : t('drawing.insertFormula')}
        </button>
      </div>
    </div>
  )
}
