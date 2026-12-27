import { CircleCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { mainKeys, showKeys } from '../../../shared/shortcuts'
import { LANGUAGE_CHOICES, THEME_CHOICES } from '../../../shared/settings'
import type { LanguageChoice, ThemeChoice } from '../../../shared/settings'
import { allProgress, progressChanges } from '../exercises/store'
import { t, useLocale } from '../i18n'
import { updateSettings, useSettings } from '../settings'
import { EnvironmentCheck } from './EnvironmentCheck'

/** Remembers that the guide was put away. */
const HIDDEN_KEY = 'stemma.welcomeGuide'

const LANGUAGE_NAMES: Record<Exclude<LanguageChoice, 'system'>, string> = {
  en: 'English',
  'zh-CN': '简体中文'
}

/** How many exercises were done, in how many notes, as the exercises remember them. */
function useExercisesDone(): { done: number; notes: number } {
  const count = (): { done: number; notes: number } => {
    const notes = Object.values(allProgress())
    return { done: notes.reduce((sum, note) => sum + note.done.length, 0), notes: notes.filter((note) => note.done.length > 0).length }
  }
  const [done, setDone] = useState(count)
  useEffect(() => progressChanges.subscribe(() => setDone(count())), [])
  return done
}

interface WelcomeGuideProps {
  /** Opens the settings on a page, without a folder. */
  onOpenSettings(page: string): void
  onOpenSandbox(): void
}

/**
 * The welcome page's guide for someone new: the look, the programs that
 * running code needs, then the sandbox's exercises, then their own folder.
 * It can be put away, and brought back.
 */
export function WelcomeGuide({ onOpenSettings, onOpenSandbox }: WelcomeGuideProps) {
  useLocale()
  const settings = useSettings()
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN_KEY) === 'hidden')
  const progress = useExercisesDone()

  const hide = (next: boolean): void => {
    setHidden(next)
    if (next) localStorage.setItem(HIDDEN_KEY, 'hidden')
    else localStorage.removeItem(HIDDEN_KEY)
  }

  if (hidden) {
    return (
      <button type="button" className="welcome-sandbox welcome-guide-show" onClick={() => hide(false)}>
        {t('guide.show')}
      </button>
    )
  }

  return (
    <section className="welcome-guide" aria-labelledby="welcome-guide-title">
      <header className="welcome-guide-head">
        <h2 id="welcome-guide-title">{t('guide.title')}</h2>
        <button type="button" className="welcome-guide-hide" onClick={() => hide(true)}>
          {t('guide.hide')}
        </button>
      </header>
      <ol className="welcome-guide-steps">
        <li className="welcome-guide-step" data-step="look">
          <h3>{t('guide.look.title')}</h3>
          <p>{t('guide.look.text', { settingsKey: showKeys(mainKeys('settings', window.stemma.platform), window.stemma.platform) })}</p>
          <div className="welcome-guide-row">
            <label>
              <span>{t('settings.language')}</span>
              <select
                value={settings.language}
                onChange={(event) => void updateSettings({ language: event.target.value as LanguageChoice })}
              >
                {LANGUAGE_CHOICES.map((choice) => (
                  <option key={choice} value={choice}>
                    {choice === 'system' ? t('settings.language.system') : LANGUAGE_NAMES[choice]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t('settings.theme')}</span>
              <select value={settings.theme} onChange={(event) => void updateSettings({ theme: event.target.value as ThemeChoice })}>
                {THEME_CHOICES.map((choice) => (
                  <option key={choice} value={choice}>
                    {t(`settings.theme.${choice}`)}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="settings-button" onClick={() => onOpenSettings('general')}>
              {t('guide.allSettings')}
            </button>
          </div>
        </li>
        <li className="welcome-guide-step" data-step="environment">
          <h3>{t('guide.environment.title')}</h3>
          <p className="guide-available"><CircleCheck size={16} aria-hidden="true" />{t('guide.environment.text')}</p>
          <EnvironmentCheck inGuide />
          <div className="welcome-guide-row">
            <button type="button" className="settings-button" onClick={() => onOpenSettings('run')}>
              {t('guide.environment.settings')}
            </button>
            <button type="button" className="settings-button" onClick={() => onOpenSettings('latex')}>
              {t('guide.environment.latex')}
            </button>
          </div>
        </li>
        <li className="welcome-guide-step" data-step="sandbox">
          <h3>{t('guide.sandbox.title')}</h3>
          <p>{t('guide.sandbox.text')}</p>
          <div className="welcome-guide-row">
            <button type="button" className="settings-button settings-button-primary" onClick={onOpenSandbox}>
              {t('guide.sandbox.start')}
            </button>
            {progress.done > 0 && (
              <span className="welcome-guide-progress" role="status">
                {t('guide.sandbox.progress', { done: String(progress.done), notes: String(progress.notes) })}
              </span>
            )}
          </div>
        </li>
        <li className="welcome-guide-step" data-step="folder">
          <h3>{t('guide.folder.title')}</h3>
          <p>{t('guide.folder.text')}</p>
        </li>
      </ol>
    </section>
  )
}
