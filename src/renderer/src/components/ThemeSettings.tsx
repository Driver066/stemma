import { useState } from 'react'
import { COLOR_THEME_INFO, STYLE_COLORS, colorThemeInfo, hexColor, shownStyleColor } from '../../../shared/colorThemes'
import type { ColorTheme, ColorThemeInfo, Look, StyleColor } from '../../../shared/colorThemes'
import type { Label } from '../../../shared/formatting'
import { getLocale, t } from '../i18n'
import { updateSettings, useSettings } from '../settings'
import { useDarkTheme } from '../theme'
import { Group, Setting } from './SettingsPanel'

const text = (label: Label): string => (getLocale() === 'zh-CN' ? label.zh : label.en)

/** A color of a theme, or the one styles.css gives when the theme leaves it as it is. */
function themeColor(theme: ColorThemeInfo, look: Look, name: string, fallback: Record<Look, string>): string {
  return theme[look][name] ?? fallback[look]
}

const CHROME = { light: '#f6f5f2', dark: '#1c1b1a' }
const SURFACE = { light: '#ffffff', dark: '#232221' }
const TEXT = { light: '#24231f', dark: '#e7e4dd' }
const MUTED = { light: '#a5a299', dark: '#6d6a63' }
const ACCENT = { light: '#3565c9', dark: '#7ea4f5' }

/** A small picture of a theme: a page of each look, with a heading, lines of text and math. */
function ThemeSample({ theme, look }: { theme: ColorThemeInfo; look: Look }) {
  const color = (name: string, fallback: Record<Look, string>): string => themeColor(theme, look, name, fallback)
  const textColor = color('text', TEXT)
  return (
    <span className="theme-sample" style={{ background: color('chrome', CHROME) }} aria-hidden="true">
      <span className="theme-sample-page" style={{ background: color('surface', SURFACE), color: textColor }}>
        <span className="theme-sample-heading" style={{ color: color('h2-color', { light: textColor, dark: textColor }) }}>
          Aa 标题
        </span>
        <span className="theme-sample-line">
          <b style={{ color: color('bold-color', { light: textColor, dark: textColor }) }}>F</b>
          <span style={{ color: color('text-faint', MUTED) }}> = </span>
          <i style={{ color: color('math-color', { light: textColor, dark: textColor }) }}>ma</i>
        </span>
        <span className="theme-sample-bar" style={{ background: color('accent', ACCENT) }} />
      </span>
    </span>
  )
}

/** The color themes as cards to pick from, each with its light and its dark look. */
export function ThemePicker() {
  const { colorTheme } = useSettings()
  return (
    <div className="theme-picker" role="radiogroup" aria-label={t('settings.colorTheme')}>
      {COLOR_THEME_INFO.map((theme) => (
        <label key={theme.id} className="theme-card" data-checked={theme.id === colorTheme} title={text(theme.description)}>
          <input
            type="radio"
            name="color-theme"
            checked={theme.id === colorTheme}
            onChange={() => void updateSettings({ colorTheme: theme.id })}
          />
          <span className="theme-card-samples">
            <ThemeSample theme={theme} look="light" />
            <ThemeSample theme={theme} look="dark" />
          </span>
          <span className="theme-card-name">{text(theme.label)}</span>
        </label>
      ))}
    </div>
  )
}

/** The theme's description, under the picker. */
export function themeDescription(id: ColorTheme): string {
  return text(colorThemeInfo(id).description)
}

/** Colors of notes chosen one by one, over the theme, for the light or the dark look. */
export function StyleColorSettings() {
  const settings = useSettings()
  const dark = useDarkTheme()
  const [look, setLook] = useState<Look>(dark ? 'dark' : 'light')
  const chosen = settings.styleColors[look]
  const anyChosen = Object.keys(chosen).length > 0

  const choose = (key: StyleColor, value: string | null): void => {
    const colors = { ...chosen }
    if (value === null) delete colors[key]
    else colors[key] = value
    void updateSettings({ styleColors: { ...settings.styleColors, [look]: colors } })
  }

  return (
    <Group title={t('settings.group.styleColors')} hint={t('settings.group.styleColors.hint')}>
      <Setting label={t('settings.styleColors.look')} hint={t('settings.styleColors.look.hint')}>
        {anyChosen && (
          <button
            type="button"
            className="settings-button"
            onClick={() => void updateSettings({ styleColors: { ...settings.styleColors, [look]: {} } })}
          >
            {t('settings.styleColors.resetAll')}
          </button>
        )}
        <div className="settings-segmented" role="radiogroup" aria-label={t('settings.styleColors.look')}>
          {(['light', 'dark'] as const).map((item) => (
            <label key={item} data-checked={look === item}>
              <input type="radio" name="style-colors-look" checked={look === item} onChange={() => setLook(item)} />
              {t(`settings.theme.${item}`)}
            </label>
          ))}
        </div>
      </Setting>
      {STYLE_COLORS.map((key) => {
        const label = t(`settings.styleColor.${key}`)
        const value = shownStyleColor(settings.colorTheme, look, key, settings.styleColors)
        return (
          <Setting key={key} label={label} hint={t(`settings.styleColor.${key}.hint`)}>
            {chosen[key] && (
              <button type="button" className="settings-button" onClick={() => choose(key, null)}>
                {t('settings.styleColors.reset')}
              </button>
            )}
            <input
              type="color"
              className="settings-color"
              aria-label={label}
              data-chosen={chosen[key] !== undefined}
              value={hexColor(value) ?? '#000000'}
              onChange={(event) => choose(key, event.target.value)}
            />
          </Setting>
        )
      })}
    </Group>
  )
}
