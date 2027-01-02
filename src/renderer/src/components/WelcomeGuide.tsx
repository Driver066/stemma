import { ArrowLeft, ArrowRight, BookOpen, FolderOpen, Globe, Monitor, SquareTerminal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { progressByFolder, progressChanges } from '../exercises/store'
import { t, useLocale } from '../i18n'
import type { WelcomeActions } from './WelcomePage'

/** How many exercises were done, in how many notes, as the exercises remember them. */
function useExercisesDone(): { done: number; notes: number } {
  const count = () => progressByFolder().get('sandbox')!
  const [done, setDone] = useState(count)
  useEffect(() => progressChanges.subscribe(() => setDone(count())), [])
  return done
}

const steps = ['look', 'environment', 'sandbox', 'folder'] as const

export function WelcomeGuide({ onOpenFolder, onOpenSandbox, onTool }: WelcomeActions) {
  useLocale()
  const [index, setIndex] = useState(0)
  const step = steps[index]
  const progress = useExercisesDone()

  return (
    <section className="welcome-guide" aria-label={t('guide.title')}>
      <div className="welcome-step-label">
        {t('guide.title')}<span>{String(index + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}</span>
      </div>
      <div className="welcome-step" aria-live="polite" aria-atomic="true">
        <h1>{t(`guide.${step}.title`)}</h1>
        <p>{t(`guide.${step}.text`)}</p>
        {step === 'sandbox' && progress.done > 0 && (
          <span className="welcome-guide-progress">
            {t('guide.sandbox.progress', { done: String(progress.done), notes: String(progress.notes) })}
          </span>
        )}
      </div>
      <div className="welcome-actions">
        {step === 'look' && (
          <>
            <button type="button" className="welcome-primary" onClick={(event) => onTool('language', event)}>
              <Globe />{t('settings.language')}
            </button>
            <button type="button" onClick={(event) => onTool('appearance', event)}>
              <Monitor />{t('settings.appearance')}
            </button>
          </>
        )}
        {step === 'environment' && (
          <button type="button" className="welcome-primary" onClick={(event) => onTool('environment', event)}>
            <SquareTerminal />{t('envCheck.title')}
          </button>
        )}
        {step === 'sandbox' && (
          <button type="button" className="welcome-primary" onClick={() => onOpenSandbox('learning-path')}>
            <BookOpen />{t('guide.sandbox.start')}
          </button>
        )}
        {step === 'folder' && (
          <button type="button" className="welcome-primary" onClick={onOpenFolder}>
            <FolderOpen />{t('welcome.openFolder')}
          </button>
        )}
      </div>
      <nav className="welcome-pager" aria-label={t('guide.title')}>
        <button type="button" aria-label={t('guide.previous')} disabled={index === 0} onClick={() => setIndex(index - 1)}>
          <ArrowLeft />
        </button>
        {steps.map((name, i) => (
          <button type="button" key={name} aria-label={t(`guide.${name}.title`)}
            title={t(`guide.${name}.title`)} aria-current={i === index ? 'step' : undefined} onClick={() => setIndex(i)} />
        ))}
        <button type="button" aria-label={t('guide.next')} disabled={index === steps.length - 1} onClick={() => setIndex(index + 1)}>
          <ArrowRight />
        </button>
      </nav>
    </section>
  )
}
