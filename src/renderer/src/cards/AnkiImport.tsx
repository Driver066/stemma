import { useMemo, useRef, useState } from 'react'
import { maxPackageBytes } from '../../../shared/anki'
import type { Library } from '../../../shared/studyCards'
import { t } from '../i18n'
import { PanelHelp } from '../panels/PanelHeader'
import { applyImport, planImport, previewImport, type ImportPlan } from './ankiImport'

export function AnkiImport({ data, cancel, save, lock }: {
  data: Library
  cancel: () => void
  save: (value: Library, deck: string) => Promise<void>
  lock: (busy: boolean) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [plan, setPlan] = useState<ImportPlan>()
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const preview = useMemo(() => plan && previewImport(data, plan), [data, plan])
  async function read(file?: File) {
    if (!file || busy || saving) return
    setPlan(undefined)
    setError('')
    if (file.size > maxPackageBytes) return setError(t('cards.ankiSize'))
    setBusy(true)
    try {
      const pkg = await window.stemma.readAnki(new Uint8Array(await file.arrayBuffer()))
      setPlan(await planImport(pkg, () => !!input.current))
    } catch { setError(t('cards.ankiInvalid')) } finally { setBusy(false) }
  }
  async function commit() {
    if (saving || !preview?.cards.length) return
    setSaving(true)
    lock(true)
    setError('')
    try {
      const { library, deckId } = await applyImport(data, preview)
      await save(library, deckId)
    } catch { setError(t('cards.ankiError')) } finally { setSaving(false); lock(false) }
  }
  return <div className="card-stack card-plan card-import">
    <div className="card-row"><strong>{t('cards.anki')}</strong><PanelHelp title={t('cards.anki')} help={t('cards.ankiInfo')}/></div>
    <input ref={input} type="file" hidden accept=".apkg" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = '' }}/>
    {!preview && <p>{t('cards.ankiIntro')}</p>}
    <button type="button" disabled={busy || saving} onClick={() => input.current?.click()}>
      {t(busy ? 'cards.ankiBusy' : 'cards.ankiChoose')}
    </button>
    {preview && <>
      <div className="card-stack card-import-list">
        {[...preview.decks].map(([deck, n]) => <div key={deck} className="card-row"><strong>{deck}</strong><span>{n}</span></div>)}
      </div>
      <small>{t('cards.ankiMedia', { n: String(preview.files.length), missing: String(preview.missing) })}</small>
      <small>{t('cards.ankiSkip', { dupes: String(preview.dupes), skipped: String(preview.skipped) })}</small>
      <p>{t('cards.ankiFresh')}</p>
    </>}
    {error && <span role="alert">{error}</span>}
    <div className="card-row card-actions">
      <button type="button" disabled={saving} onClick={cancel}>{t('dialog.cancel')}</button>
      {preview && <button type="button" className="card-primary" disabled={saving || !preview.cards.length} onClick={commit}>
        {t('cards.ankiImport', { n: String(preview.cards.length) })}
      </button>}
    </div>
  </div>
}
