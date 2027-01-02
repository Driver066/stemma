import {
  ArrowLeft, BookOpen, Check, ChevronDown, FlaskConical, FolderOpen, Globe, Monitor, SquareTerminal
} from 'lucide-react'
import { useCallback, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { MouseEvent } from 'react'
import { LANGUAGE_CHOICES } from '../../../shared/settings'
import { t, useLocale } from '../i18n'
import { welcomeArt } from '../illustrations/welcome'
import { updateSettings, useSettings } from '../settings'
import { activeColorTheme, subscribeTheme, useDarkTheme } from '../theme'
import { EnvironmentCheck } from './EnvironmentCheck'
import { RecentFolders } from './RecentFolders'
import { LANGUAGE_NAMES, LatexSettings, RunSettings } from './SettingsPanel'
import { ThemePopup, usePopup } from './ThemeSwitcher'
import type { PopupProps } from './ThemeSwitcher'
import { WelcomeGuide } from './WelcomeGuide'
import './welcome.css'

const tools = [
  ['language', 'settings.language', Globe],
  ['appearance', 'settings.appearance', Monitor],
  ['environment', 'envCheck.title', SquareTerminal]
] as const

type Tool = typeof tools[number][0]

export interface WelcomeActions {
  onOpenFolder(): void
  onOpenSandbox(start?: 'learning-path'): void
  onTool(tool: Tool, event: MouseEvent<HTMLButtonElement>): void
}

interface WelcomePageProps extends Omit<WelcomeActions, 'onTool'> {
  onOpenRecent(path: string, newWindow: boolean): void
}

export function WelcomePage({ onOpenFolder, onOpenSandbox, onOpenRecent }: WelcomePageProps) {
  useLocale()
  const { themeWelcome } = useSettings()
  const look = useDarkTheme() ? 'dark' : 'light'
  const theme = useSyncExternalStore(subscribeTheme, () => activeColorTheme(look))
  const [guide, setGuide] = useState(false)
  const [tool, setTool] = useState<Tool | null>(null)
  const id = useId()
  const welcome = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const guideToggle = useRef<HTMLButtonElement>(null)
  const interacted = useRef(false)
  const screen = guide ? 'guide' : 'home'
  const src = welcomeArt(theme, look, screen)

  const close = useCallback((restore = true) => {
    setTool(null)
    if (restore) trigger.current?.focus({ preventScroll: true })
  }, [])

  const toggle: WelcomeActions['onTool'] = (next, event) => {
    if (tool === next) return close()
    trigger.current = event.currentTarget
    setTool(next)
  }

  useLayoutEffect(() => {
    if (interacted.current) guideToggle.current?.focus({ preventScroll: true })
  }, [guide])

  function changeScreen(): void {
    interacted.current = true
    setGuide(!guide)
  }

  useLayoutEffect(() => {
    if (!tool && !guide) return
    function escape(event: KeyboardEvent): void {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.repeat) return
      // Clicking text or disabling the last pager arrow can move focus to the body.
      if (event.target !== document.body && !welcome.current?.contains(event.target as Node)) return
      event.preventDefault()
      event.stopPropagation()
      if (tool) close()
      else setGuide(false)
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [tool, guide, close])

  return (
    <main className="welcome" ref={welcome}>
      {themeWelcome && src && <img className="welcome-art" alt="" draggable={false} src={src} />}
      {guide && (
        <button type="button" className="welcome-back" ref={guideToggle} onClick={changeScreen}>
          <ArrowLeft />{t('guide.hide')}
        </button>
      )}
      <div className="welcome-tools">
        {tools.map(([key, label, Icon]) => (
          <button
            type="button" key={key} className="welcome-tool"
            aria-haspopup="dialog" aria-expanded={tool === key} aria-controls={tool === key ? id : undefined}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => toggle(key, event)}
          >
            <Icon />{t(label)}
          </button>
        ))}
        {tool === 'appearance' && <ThemePopup id={id} trigger={trigger} close={close} welcome={screen} />}
        {tool === 'language' && <LanguagePopup id={id} trigger={trigger} close={close} />}
        {tool === 'environment' && <EnvironmentPopup id={id} trigger={trigger} close={close} />}
      </div>
      {guide ? (
        <WelcomeGuide onOpenFolder={onOpenFolder} onOpenSandbox={onOpenSandbox} onTool={toggle} />
      ) : (
        <div className="welcome-home">
          <h1><span aria-hidden="true" />Stemma</h1>
          <div className="welcome-actions">
            <button type="button" className="welcome-primary" onClick={onOpenFolder}>
              <FolderOpen />{t('welcome.openFolder')}
            </button>
            <button type="button" title={t('welcome.sandboxHint')} onClick={() => onOpenSandbox()}>
              <FlaskConical />{t('welcome.openSandbox')}
            </button>
            <button type="button" onClick={() => onOpenSandbox('learning-path')}>
              <BookOpen />{t('welcome.path')}
            </button>
          </div>
          <button type="button" ref={guideToggle} className="welcome-guide-show" aria-expanded={false} onClick={changeScreen}>
            {t('guide.title')}<ChevronDown />
          </button>
          <RecentFolders onOpen={onOpenRecent} />
        </div>
      )}
    </main>
  )
}

function LanguagePopup({ id, trigger, close }: PopupProps) {
  const panel = usePopup(trigger, close)
  const { language } = useSettings()
  return (
    <div ref={panel} id={id} className="welcome-popup welcome-language" role="dialog" aria-label={t('settings.language')}>
      {LANGUAGE_CHOICES.map((choice) => (
        <button key={choice} type="button" aria-pressed={language === choice} onClick={() => {
          void updateSettings({ language: choice })
          close()
        }}>
          {choice === 'system' ? t('settings.language.system') : LANGUAGE_NAMES[choice]}
          {language === choice && <Check size={16} />}
        </button>
      ))}
    </div>
  )
}

const sections = ['guide.environment.check', 'guide.environment.tools', 'LaTeX'] as const

function EnvironmentPopup({ id, trigger, close }: PopupProps) {
  const panel = usePopup(trigger, close)
  const [section, select] = useState<typeof sections[number]>(sections[0])
  return (
    <div id={id} ref={panel} className="welcome-popup welcome-environment" role="dialog" aria-label={t('envCheck.title')}>
      <div className="welcome-sections">
        {sections.map((name) => (
          <button key={name} type="button" aria-pressed={section === name} onClick={() => select(name)}>
            {name === 'LaTeX' ? name : t(name)}
          </button>
        ))}
      </div>
      <div className="settings" key={section}>
        {section === 'guide.environment.check' && <EnvironmentCheck inGuide />}
        {section === 'guide.environment.tools' && <RunSettings compact />}
        {section === 'LaTeX' && <LatexSettings />}
      </div>
    </div>
  )
}
