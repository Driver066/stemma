import { useState } from 'react'
import { recordEvent } from '../exercises/facts'
import { t } from '../i18n'
import { SettingsLocation } from './SettingsLocation'
import { describeError } from '../errors'
import { notices, toasts } from '../notifications'
import { applyLayout, layoutChanged, practisingLayout, restoreLayout, useSettings } from '../settings'
import type { PracticeLayout } from '../settings'

/** Shared by the two layout editors. Applying one never commits the other. */
export function LayoutPractice({ kind }: { kind: PracticeLayout }) {
  useSettings()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!practisingLayout()) return null
  const changed = layoutChanged(kind)
  const apply = async (): Promise<void> => {
    setBusy(true)
    try {
      await applyLayout(kind)
      toasts.publish(t('sandbox.applied'))
    } catch (error) {
      notices.publish(describeError(error))
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }
  return (
    <div className="settings-row" data-stacked="true" data-practice={kind}>
      <div className="settings-label">
        <span>{t('sandbox.layoutTitle')}</span>
        <span className="settings-hint" role="status">{t(confirming ? 'sandbox.applyDetail' : 'sandbox.layoutHint')}</span>
        <SettingsLocation name={t('sandbox.layoutTitle')} />
      </div>
      <div className="settings-control">
        <button type="button" className="settings-button" disabled={busy || (!changed && !confirming)} onClick={() => {
          if (confirming) return setConfirming(false)
          restoreLayout(kind)
          recordEvent(kind === 'panels' ? 'panels:restore' : 'format-bar:restore')
        }}>
          {t(confirming ? 'dialog.cancel' : 'sandbox.restore')}
        </button>
        <button type="button" className="settings-button" disabled={busy || !changed}
          onClick={() => confirming ? void apply() : setConfirming(true)}>
          {t(confirming ? 'sandbox.confirmApply' : 'sandbox.apply')}
        </button>
      </div>
    </div>
  )
}
