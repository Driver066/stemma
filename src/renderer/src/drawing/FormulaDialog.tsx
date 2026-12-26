import { useEffect, useId, useRef, useState } from 'react'
import { describeError } from '../errors'
import { t } from '../i18n'
import { formulaPicture } from './formulaPicture'
import type { FormulaPicture } from './formulaPicture'

export interface PreparedFormula {
  tex: string
  picture: FormulaPicture
  restore: boolean
}

interface FormulaDialogProps {
  initial: string
  editing: boolean
  /** Only uncropped images can be compared with the full formula. */
  ratio?: number
  onDone(value: PreparedFormula | null): void
}

/** The preview is the same self-contained SVG that will go on the board. */
export function FormulaDialog({ initial, editing, ratio, onDone }: FormulaDialogProps) {
  const [tex, setTex] = useState(initial)
  const [preview, setPreview] = useState<{ source: string; picture?: FormulaPicture; error?: string } | null>(null)
  const [submit, setSubmit] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  const source = tex.trim()
  useEffect(() => {
    field.current?.focus()
    field.current?.select()
  }, [])

  useEffect(() => {
    if (!source) return
    let current = true
    const timer = setTimeout(() => {
      formulaPicture(source).then(
        (picture) => {
          if (current) setPreview({ source, picture, error: picture.error })
        },
        (error: unknown) => {
          if (current) setPreview({ source, error: describeError(error) })
        }
      )
    }, 120)
    return () => {
      clearTimeout(timer)
      current = false
    }
  }, [source])

  const ready = preview?.source === source ? preview : null
  const picture = ready?.picture
  const error = ready?.error
  const restore = !!picture && ratio !== undefined && source === initial.trim() && Math.abs(ratio * picture.height / picture.width - 1) > 0.01

  // Cmd/Ctrl+Enter can come before MathJax has loaded. Only commit the
  // current input, and cancel that request if the user continues typing.
  useEffect(() => {
    if (!submit || !ready) return
    setSubmit(false)
    if (error || !picture) field.current?.focus()
    else onDone({ tex: source, picture, restore })
  }, [submit, ready, error, picture, onDone, source, restore])

  return (
    <div
      className="drawing-formula"
      role="dialog"
      aria-labelledby={id + '-title'}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Escape') {
          event.preventDefault()
          onDone(null)
        } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault()
          if (source) setSubmit(true)
        }
      }}
    >
      <label id={id + '-title'} className="drawing-formula-label" htmlFor={id}>
        {editing ? t('drawing.editFormula') : t('drawing.addFormula')}
      </label>
      <textarea
        id={id}
        ref={field}
        className="drawing-formula-tex"
        value={tex}
        spellCheck={false}
        aria-invalid={!!error}
        aria-describedby={id + '-help'}
        rows={3}
        placeholder="\int_0^1 x^2\,dx = \frac{1}{3}"
        onChange={(event) => {
          setSubmit(false)
          setTex(event.target.value)
        }}
      />
      <div className="drawing-formula-preview" aria-busy={!!source && !ready}>
        {error ? (
          <span role="alert">{t('drawing.formulaFailed', { error })}</span>
        ) : picture ? (
          <img src={picture.dataURL} alt={source} />
        ) : source ? t('drawing.loading') : null}
      </div>
      <div className="drawing-formula-buttons">
        <span id={id + '-help'} className="muted">{restore ? t('drawing.restoreHint') : t('drawing.formulaHint')}</span>
        <button type="button" className="settings-button" onClick={() => onDone(null)}>
          {t('dialog.cancel')}
        </button>
        <button type="button" className="settings-button settings-button-primary" disabled={!source || !!error || submit} onClick={() => setSubmit(true)}>
          {restore ? t('drawing.restoreRatio') : editing ? t('drawing.updateFormula') : t('drawing.insertFormula')}
        </button>
      </div>
    </div>
  )
}
