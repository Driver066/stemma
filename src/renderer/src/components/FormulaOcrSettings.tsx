import { useState } from 'react'
import { OCR_ENGINE_CHOICES, OCR_ENGINE_INFO, OCR_MODES } from '../../../shared/formulaOcr'
import type { OcrEngineChoice, OcrMode, OcrStatus } from '../../../shared/formulaOcr'
import { t, useLocale } from '../i18n'
import { recognizeFormula } from '../formulaOcr/request'
import { updateSettings, useSettings } from '../settings'
import { Group, Setting } from './SettingsPanel'

/** The settings for recognizing math in pictures: which model, in which Python, and what that Python has. */
export function FormulaOcrSettings() {
  useLocale()
  const settings = useSettings()
  const [status, setStatus] = useState<OcrStatus | 'checking' | null>(null)
  const check = (): void => {
    setStatus('checking')
    void window.stemma.formulas.ocrStatus().then(setStatus, (error: unknown) => setStatus({ ok: false, python: '', error: String(error) }))
  }
  return (
    <Group title={t('settings.group.ocr')} hint={t('settings.group.ocr.hint')}>
      <Setting label={t('settings.ocrMode')} hint={t('settings.ocrMode.hint')}>
        <select
          aria-label={t('settings.ocrMode')}
          value={settings.formulaOcrMode}
          onChange={(event) => void updateSettings({ formulaOcrMode: event.target.value as OcrMode })}
        >
          {OCR_MODES.map((mode) => (
            <option key={mode} value={mode}>{t(`ocr.mode.${mode}`)}</option>
          ))}
        </select>
      </Setting>
      <Setting label={t('settings.ocrEngine')} hint={t('settings.ocrEngine.hint')}>
        <select
          aria-label={t('settings.ocrEngine')}
          value={settings.formulaOcrEngine}
          onChange={(event) => void updateSettings({ formulaOcrEngine: event.target.value as OcrEngineChoice })}
        >
          {OCR_ENGINE_CHOICES.map((choice) => (
            <option key={choice} value={choice}>
              {choice === 'auto' ? t('settings.ocrEngine.auto') : OCR_ENGINE_INFO[choice].name}
            </option>
          ))}
        </select>
      </Setting>
      <Setting label={t('settings.ocrPython')} hint={t('settings.ocrPython.hint')} stacked>
        <input
          type="text"
          className="settings-text"
          aria-label={t('settings.ocrPython')}
          value={settings.formulaOcrPython}
          placeholder={settings.pythonPath || t('settings.ocrPython.placeholder')}
          spellCheck={false}
          onChange={(event) => void updateSettings({ formulaOcrPython: event.target.value })}
        />
      </Setting>
      <Setting label={t('settings.ocrCheck')} hint={t('settings.ocrCheck.hint')} stacked>
        <div className="settings-inline">
          <button type="button" className="settings-button" disabled={status === 'checking'} onClick={check}>
            {t('settings.ocrCheck.button')}
          </button>
          <button type="button" className="settings-button" onClick={() => recognizeFormula({ kind: 'empty' })}>
            {t('settings.ocrTry')}
          </button>
          <span className="settings-hint" role="status">
            {status === 'checking'
              ? t('settings.ocrCheck.checking')
              : status === null
                ? ''
                : status.ok
                  ? status.installed.length > 0
                    ? t('settings.ocrCheck.found', { python: status.python, engines: status.installed.map((engine) => OCR_ENGINE_INFO[engine].name).join(', ') })
                    : t('settings.ocrCheck.none', { python: status.python })
                  : 'noPython' in status
                    ? t('ocr.noPython', { command: status.noPython })
                    : t('ocr.failed', { error: status.error })}
          </span>
        </div>
      </Setting>
    </Group>
  )
}
