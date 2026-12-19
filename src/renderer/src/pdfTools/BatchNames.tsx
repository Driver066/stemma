import { useRef, useState } from 'react'
import { ClipboardList, ListOrdered } from 'lucide-react'
import { pastedNames, RULES } from '../../../shared/splitNames'
import type { NamingRule } from '../../../shared/splitNames'
import { t } from '../i18n'

interface Props {
  rows: { id: string }[]
  edits: Map<string, string>
  setEdits: (edits: Map<string, string>) => void
  rule: NamingRule
  setRule: (rule: NamingRule) => void
}

export function BatchNames({ rows, edits, setEdits, rule, setRule }: Props) {
  const [showRule, setShowRule] = useState(false)
  const [text, setText] = useState('')
  const paste = useRef<HTMLDialogElement>(null)
  const lines = pastedNames(text)
  const count = lines.filter(Boolean).length
  const tooMany = lines.length > rows.length
  const manual = rows.some(row => edits.has(row.id))

  function applyPaste() {
    if (!count || tooMany) return
    const next = new Map(edits)
    lines.forEach((value, i) => {
      if (value) next.set(rows[i].id, value)
    })
    setEdits(next)
    setText('')
    paste.current?.close()
  }

  return (
    <>
      <button className="pdf-toolbox-button" aria-expanded={showRule} onClick={() => setShowRule(!showRule)}>
        <ListOrdered size={15} />{t('pdfTools.names.rule')}
      </button>
      <button className="pdf-toolbox-button" onClick={() => paste.current?.showModal()}>
        <ClipboardList size={15} />{t('pdfTools.names.paste')}
      </button>
      {showRule && <RuleEditor key={JSON.stringify(rule)} rule={rule} manual={manual}
        apply={(nextRule, keep) => {
          if (!keep) {
            const next = new Map(edits)
            for (const row of rows) next.delete(row.id)
            setEdits(next)
          }
          setRule(nextRule)
        }} />}
      <dialog ref={paste} className="split-dialog split-paste" aria-label={t('pdfTools.names.paste')}>
        <strong>{t('pdfTools.names.paste')}</strong>
        <p>{t('pdfTools.names.pasteHint')}</p>
        <textarea aria-label={t('pdfTools.names.paste')} rows={8} spellCheck={false}
          value={text} onChange={event => setText(event.target.value)} />
        <div aria-live="polite">
          {t('pdfTools.names.count', { count: String(count), total: String(rows.length) })}
          {tooMany ? <p className="split-error">{t('pdfTools.names.extra')}</p> :
            count > 0 && count < rows.length && <p className="muted">{t('pdfTools.names.fewer')}</p>}
        </div>
        <div className="split-actions">
          <button className="dialog-button split-reset" onClick={() => paste.current?.close()}>{t('dialog.cancel')}</button>
          <button className="dialog-button" data-primary="true" disabled={!count || tooMany} onClick={applyPaste}>
            {t('pdfTools.names.apply')}
          </button>
        </div>
      </dialog>
    </>
  )
}

function RuleEditor({ rule, manual, apply }: {
  rule: NamingRule
  manual: boolean
  apply: (value: NamingRule, keep: boolean) => void
}) {
  const [draft, setDraft] = useState(rule)
  const [keep, setKeep] = useState(true)
  const { kind, start, digits, text, separator } = draft
  const numbered = kind === 'prefixNumber' || kind === 'numberSuffix' || kind === 'numberOnly'
  const custom = kind === 'prefixPages' || kind === 'prefixNumber' || kind === 'numberSuffix'
  return (
    <form className="split-rule" onSubmit={event => {
      event.preventDefault()
      apply(draft, keep)
    }}>
      <select aria-label={t('pdfTools.names.rule')} value={kind}
        onChange={event => setDraft({ ...draft, kind: event.target.value as NamingRule['kind'] })}>
        {RULES.map(key => <option key={key} value={key}>{t(`pdfTools.names.${key}`)}</option>)}
      </select>
      {custom && <label>{t(kind === 'numberSuffix' ? 'pdfTools.names.suffix' : 'pdfTools.names.prefix')}
        <input type="text" value={text} onChange={event => setDraft({ ...draft, text: event.target.value })} />
      </label>}
      {numbered && <>
        <label>{t('pdfTools.names.start')}
          <input type="number" required min={0} max={999999999} value={Number.isNaN(start) ? '' : start}
            onChange={event => setDraft({ ...draft, start: event.target.valueAsNumber })} />
        </label>
        <label>{t('pdfTools.names.digits')}
          <input type="number" required min={1} max={12} value={Number.isNaN(digits) ? '' : digits}
            onChange={event => setDraft({ ...draft, digits: event.target.valueAsNumber })} />
        </label>
      </>}
      {(custom || kind === 'original') && <label>{t('pdfTools.names.separator')}
        <input className="split-separator" value={separator} onFocus={event => event.target.select()}
          onChange={event => setDraft({ ...draft, separator: event.target.value })} />
        {separator === ' ' && <span className="muted">{t('pdfTools.names.space')}</span>}
      </label>}
      {manual && <label><input type="checkbox" checked={keep} onChange={event => setKeep(event.target.checked)} />
        {t('pdfTools.names.keep')}</label>}
      <button type="submit" className="dialog-button">{t('pdfTools.names.apply')}</button>
    </form>
  )
}
