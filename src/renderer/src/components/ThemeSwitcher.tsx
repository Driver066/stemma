import { Check, Image, ImageOff, Monitor, Moon, Palette, SlidersHorizontal, Sun } from 'lucide-react'
import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, RefObject } from 'react'
import { COLOR_THEME_INFO, colorThemeInfo, themesByLook } from '../../../shared/colorThemes'
import type { ColorTheme, Look } from '../../../shared/colorThemes'
import { THEME_CHOICES } from '../../../shared/settings'
import { openSettingsPage } from '../browser/tabs'
import { recordEvent } from '../exercises/facts'
import { t, useLocale } from '../i18n'
import { sampleLandscape } from '../illustrations/theme'
import { welcomeArt } from '../illustrations/welcome'
import { updateSettings, useSettings } from '../settings'
import { pickColorTheme, previewColorTheme, useDarkTheme } from '../theme'
import './themeSwitcher.css'

const icons = { system: Monitor, light: Sun, dark: Moon }

/** The title bar keeps the right sidebar and Settings buttons on either side. */
export function ThemeSwitcher() {
  useLocale()
  const id = useId()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const previous = useRef<HTMLElement | null>(null)
  const close = useCallback((restore = true) => {
    setOpen(false)
    if (restore) previous.current?.focus({ preventScroll: true })
  }, [])

  function show(): void {
    const active = document.activeElement
    previous.current = active instanceof HTMLElement && active !== document.body ? active : trigger.current
    setOpen(true)
  }

  return (
    <>
      <button
        type="button"
        ref={trigger}
        className="icon-button theme-switcher"
        title={t('titleBar.switchTheme')}
        aria-label={t('titleBar.switchTheme')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => open ? close() : show()}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            show()
          }
        }}
      >
        <Palette />
      </button>
      {open && <ThemePopup id={id} trigger={trigger} close={close} />}
    </>
  )
}

export interface PopupProps {
  id: string
  trigger: RefObject<HTMLButtonElement | null>
  close(restore?: boolean): void
}

/** Share focus and dismissal between the quick controls on the welcome page and title bar. */
export function usePopup(trigger: PopupProps['trigger'], close: PopupProps['close']) {
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const popup = panel.current!
    function outside(event: Event): void {
      const target = event.target as Node
      // Refocusing the trigger must not close and immediately reopen its panel on click.
      if (trigger.current?.contains(target)) return
      if (!popup.contains(target)) close(false)
    }
    const dismiss = (): void => close(false)
    popup.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus({ preventScroll: true })
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('focusin', outside, true)
    window.addEventListener('blur', dismiss)
    return () => {
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('focusin', outside, true)
      window.removeEventListener('blur', dismiss)
    }
  }, [close, trigger])
  return panel
}

export function ThemePopup({ id, trigger, close, welcome }: PopupProps & { welcome?: 'home' | 'guide' }) {
  const language = useLocale() === 'zh-CN' ? 'zh' : 'en'
  const settings = useSettings()
  const look: Look = useDarkTheme() ? 'dark' : 'light'
  const split = settings.darkColorTheme !== null
  const current = themesByLook(settings)[look]
  const label = split ? t(`settings.colorTheme.${look}`) : t('settings.colorTheme')
  const panel = usePopup(trigger, close)
  const timer = useRef<number | undefined>(undefined)
  const [preview, setPreview] = useState<ColorTheme | null>(null)
  const samples = useMemo(() => COLOR_THEME_INFO.map((theme) => ({
    ...theme,
    image: welcome ? `url("${welcomeArt(theme.id, look, welcome)}")` : sampleLandscape(theme.id, look),
    background: theme[look].chrome ?? (look === 'dark' ? '#1c1b1a' : '#f6f5f2')
  })), [look, welcome])

  useLayoutEffect(() => () => clearTimeout(timer.current), [])

  // Keep the chooser itself in the saved palette while the note changes behind it.
  useLayoutEffect(() => {
    if (!preview || preview === current) return
    const popup = panel.current!
    const saved = getComputedStyle(document.documentElement)
    const colors = ['chrome', 'surface', 'border', 'border-strong', 'text', 'text-muted', 'accent', 'on-accent', 'hover']
    for (const name of colors) popup.style.setProperty('--' + name, saved.getPropertyValue('--' + name))
    previewColorTheme(preview)
    return () => {
      previewColorTheme(null)
      for (const name of colors) popup.style.removeProperty('--' + name)
    }
  }, [preview, current, look])

  function sample(theme: ColorTheme | null, delay = 0): void {
    clearTimeout(timer.current)
    if (delay) timer.current = window.setTimeout(() => setPreview(theme), delay)
    else setPreview(theme)
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>): void {
    const { key } = event
    if (key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
      return
    }
    // Three buttons above the three-column grid. Move without committing a theme.
    const steps: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 }
    if (!Object.hasOwn(steps, key)) return
    event.preventDefault()
    const buttons = [...event.currentTarget.querySelectorAll('button')]
    const index = buttons.indexOf(event.target as HTMLButtonElement)
    buttons[(index + steps[key] + buttons.length) % buttons.length].focus()
  }

  return (
    <div id={id} ref={panel} className="theme-popup" role="dialog" tabIndex={-1} aria-label={t('titleBar.switchTheme')} onKeyDown={navigate}>
      <div className="theme-looks" role="group" aria-label={t('settings.theme')}>
        {THEME_CHOICES.map((theme) => {
          const Icon = icons[theme]
          return (
            <button
              key={theme}
              type="button"
              aria-label={t(`settings.theme.${theme}`)}
              aria-pressed={settings.theme === theme}
              onClick={() => void updateSettings({ theme })}
            >
              <Icon size={15} />
              {theme === 'system' ? t('titleBar.system') : t(`settings.theme.${theme}`)}
            </button>
          )
        })}
      </div>
      <div className="theme-popup-label">
        <strong>{label}</strong>
        <span>{colorThemeInfo(preview ?? current).looks[look][language]}</span>
      </div>
      <div className="theme-tiles" role="group" aria-label={label}>
        {samples.map((theme) => (
          <button
            type="button"
            key={theme.id}
            className="theme-tile"
            aria-pressed={current === theme.id}
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') sample(theme.id, 145) }}
            onPointerLeave={() => sample(null)}
            onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) sample(theme.id) }}
            onBlur={() => sample(null)}
            onClick={() => {
              pickColorTheme(theme.id, split ? look : undefined)
              recordEvent('settings:quick-theme')
              close()
            }}
          >
            <span className="theme-landscape" data-scene={theme.id} style={{ backgroundColor: theme.background, backgroundImage: theme.image }} />
            <span>{(split ? theme.looks[look] : theme.label)[language]}</span>
            {current === theme.id && <Check size={16} strokeWidth={3} />}
          </button>
        ))}
        {welcome ? (
          <button
            type="button"
            className="theme-tile theme-more"
            aria-pressed={settings.themeWelcome}
            onClick={() => void updateSettings({ themeWelcome: !settings.themeWelcome })}
          >
            <span className="theme-landscape">{settings.themeWelcome ? <Image size={21} /> : <ImageOff size={21} />}</span>
            <span>{t('settings.themeWelcome')}</span>
          </button>
        ) : (
          <button type="button" className="theme-tile theme-more" onClick={() => {
            close(false)
            openSettingsPage('appearance')
          }}>
            <span className="theme-landscape"><SlidersHorizontal size={21} /></span>
            <span>{t('titleBar.appearance')}</span>
          </button>
        )}
      </div>
    </div>
  )
}
