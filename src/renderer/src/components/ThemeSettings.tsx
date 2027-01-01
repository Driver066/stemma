import { useId, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { highlightCode, tagHighlighter } from '@lezer/highlight'
import { latexLanguage, latexStyles } from '../editor/latexSyntax'
import { COLOR_THEME_INFO, LATEX_COLORS, STYLE_COLORS, latexColorsFor, colorThemeInfo, hexColor, shownStyleColor, themesByLook } from '../../../shared/colorThemes'
import type { ColorTheme, ColorThemeInfo, Look, LatexColor } from '../../../shared/colorThemes'
import type { Label } from '../../../shared/formatting'
import { CJK_FONTS, CODE_FONTS, FONT_PRESETS, HEADING_FONTS, LATIN_FONTS, fontPresetId } from '../../../shared/fonts'
import type { FontChoice, FontSettings } from '../../../shared/fonts'
import { WENKAI_BOLD_STROKE } from '../../../shared/settings'
import { sampleIcon } from '../illustrations/theme'
import { recordEvent } from '../exercises/facts'
import { getLocale, t } from '../i18n'
import { getSettings, updateSettings, useSettings } from '../settings'
import { isDarkTheme, pickColorTheme, useDarkTheme } from '../theme'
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

const halfSize = (value?: string): string | undefined => value?.replace(/(\d+)px/g, (_, n: string) => `${Number(n) / 2}px`)

/** A small picture of a theme: a page of each look, with a heading, lines of text and math. */
function ThemeSample({ theme, look }: { theme: ColorThemeInfo; look: Look }) {
  const color = (name: string, fallback: Record<Look, string>): string => themeColor(theme, look, name, fallback)
  const textColor = color('text', TEXT)
  const icon = useMemo(() => sampleIcon(theme.id, look), [theme.id, look])
  return (
    <span className="theme-sample" style={{ background: color('chrome', CHROME) }} aria-hidden="true">
      <span
        className="theme-sample-page"
        style={{
          backgroundColor: color('surface', SURFACE),
          // The theme's pattern behind notes, such as graph paper, at half size.
          backgroundImage: theme[look]['note-pattern'],
          backgroundSize: halfSize(theme[look]['note-pattern-size']),
          backgroundPosition: halfSize(theme[look]['note-pattern-position']),
          backgroundRepeat: theme[look]['note-pattern-repeat'],
          fontFamily: theme[look]['font-prose'],
          color: textColor
        }}
      >
        <span
          className="theme-sample-heading"
          style={{ backgroundImage: icon, color: color('h2-color', { light: textColor, dark: textColor }) }}
        >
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

/**
 * The color themes as cards to pick from. Without `look`, each card shows its
 * light and its dark look and is picked for both; with it, only that look,
 * picked for that look alone.
 */
export function ThemePicker({ look }: { look?: Look }) {
  const settings = useSettings()
  const themes = themesByLook(settings)
  const current = look ? themes[look] : settings.colorTheme
  const label = look ? t(`settings.colorTheme.${look}`) : t('settings.colorTheme')
  return (
    <div className="theme-picker" role="radiogroup" aria-label={label} data-look={look ?? 'both'}>
      {COLOR_THEME_INFO.map((theme) => (
        <label key={theme.id} className="theme-card" data-checked={theme.id === current} title={text(theme.description)}>
          <input type="radio" name={`color-theme-${look ?? 'both'}`} checked={theme.id === current} onChange={() => pickColorTheme(theme.id, look)} />
          <span className="theme-card-samples">
            {look !== 'dark' && <ThemeSample theme={theme} look="light" />}
            {look !== 'light' && <ThemeSample theme={theme} look="dark" />}
          </span>
          <span className="theme-card-name">{text(look ? theme.looks[look] : theme.label)}</span>
        </label>
      ))}
    </div>
  )
}

/**
 * Turns picking a theme for each look apart on or off. Both start from the
 * theme they had; turned off, the theme of the look shown now stays for both.
 */
export function splitColorThemes(split: boolean): void {
  const settings = getSettings()
  const themes = themesByLook(settings)
  if (split) void updateSettings({ darkColorTheme: themes.dark })
  else void updateSettings({ colorTheme: themes[isDarkTheme() ? 'dark' : 'light'], darkColorTheme: null })
}

/** The theme's description, under the picker. */
export function themeDescription(id: ColorTheme): string {
  return text(colorThemeInfo(id).description)
}

/** Render the sample with the same parser and classes as an open file. */
const sample = String.raw`\section{Projectile motion}
\begin{align}
  h &= \frac{v_0^2 \sin^2\theta}{2g} \label{eq:height} \\
  R &= \frac{v_0^2 \sin 2\theta}{g}
\end{align}
See \eqref{eq:height} at $\theta = 90^\circ$. % height`
const sampleParts: ReactNode[] = []
highlightCode(
  sample, latexLanguage.parser.parse(sample), tagHighlighter(latexStyles),
  (content, classes) => sampleParts.push(<span key={sampleParts.length} className={classes}>{content}</span>),
  () => sampleParts.push('\n')
)

const latexExamples: Record<LatexColor, string> = {
  'latex-structure': '\\section, \\begin, \\end',
  'latex-environment': 'equation, align*, figure',
  'latex-command': '\\textit, \\label, \\eqref',
  'latex-math-command': '\\frac, \\theta, \\sin',
  'latex-math': 'v_0, 2g, +, =',
  'latex-delimiter': '$, \\[, &, \\\\',
  'latex-reference': 'eq:height, fig:motion',
  'latex-comment': '% …'
}

export function LatexColorSettings() {
  const settings = useSettings()
  const dark = useDarkTheme()
  const [look, setLook] = useState<Look>(dark ? 'dark' : 'light')
  const themes = themesByLook(settings)
  const theme = colorThemeInfo(themes[look])
  const colors = latexColorsFor(themes, look, settings.latexColors)
  const style = {
    backgroundColor: themeColor(theme, look, 'surface', SURFACE),
    color: themeColor(theme, look, 'text', TEXT),
    ...Object.fromEntries(Object.entries(colors).map(([name, value]) => ['--' + name, value])),
    '--text-muted': themeColor(theme, look, 'text-muted', { light: '#6f6c64', dark: '#a09c92' })
  } as CSSProperties
  return (
    <Group title={t('settings.group.latexColors')} hint={t('settings.group.latexColors.hint')}>
      <ColorRows
        keys={LATEX_COLORS}
        look={look}
        setLook={setLook}
        chosen={settings.latexColors[look]}
        save={(next) => {
          recordEvent('settings:latex-color')
          void updateSettings({ latexColors: { ...settings.latexColors, [look]: next } })
        }}
        label={(key) => t(`settings.styleColor.${key}`)}
        hint={(key) => latexExamples[key]}
        value={(key) => colors[key]}
        preview={<pre className="settings-latex-sample" style={style}>{sampleParts}</pre>}
      />
    </Group>
  )
}

/** Colors of notes chosen one by one, over the theme, for the light or the dark look. */
export function StyleColorSettings() {
  const settings = useSettings()
  const dark = useDarkTheme()
  const [look, setLook] = useState<Look>(dark ? 'dark' : 'light')
  return (
    <Group title={t('settings.group.styleColors')} hint={t('settings.group.styleColors.hint')}>
      <ColorRows
        keys={STYLE_COLORS}
        look={look}
        setLook={setLook}
        chosen={settings.styleColors[look]}
        save={(next) => void updateSettings({ styleColors: { ...settings.styleColors, [look]: next } })}
        label={(key) => t(`settings.styleColor.${key}`)}
        hint={(key) => t(`settings.styleColor.${key}.hint`)}
        value={(key) => shownStyleColor(themesByLook(settings), look, key, settings.styleColors)}
      />
    </Group>
  )
}

function ColorRows<K extends string>({ keys, look, setLook, chosen, save, label, hint, value, preview }: {
  keys: readonly K[]
  look: Look
  setLook(look: Look): void
  chosen: Partial<Record<K, string>>
  save(colors: Partial<Record<K, string>>): void
  label(key: K): string
  hint(key: K): string
  value(key: K): string
  preview?: ReactNode
}) {
  const group = useId()
  const anyChosen = Object.keys(chosen).length > 0
  const choose = (key: K, color: string | null): void => {
    const colors = { ...chosen }
    if (color === null) delete colors[key]
    else colors[key] = color
    save(colors)
  }

  return (
    <>
      <Setting label={t('settings.styleColors.look')} hint={t('settings.styleColors.look.hint')}>
        {anyChosen && (
          <button
            type="button"
            className="settings-button"
            onClick={() => save({})}
          >
            {t('settings.styleColors.resetAll')}
          </button>
        )}
        <div className="settings-segmented" role="radiogroup" aria-label={t('settings.styleColors.look')}>
          {(['light', 'dark'] as const).map((item) => (
            <label key={item} data-checked={look === item}>
              <input type="radio" name={group} checked={look === item} onChange={() => setLook(item)} />
              {t(`settings.theme.${item}`)}
            </label>
          ))}
        </div>
      </Setting>
      {preview}
      {keys.map((key) => {
        const name = label(key)
        return (
          <Setting key={key} label={name} hint={hint(key)}>
            {chosen[key] && (
              <button type="button" className="settings-button" onClick={() => choose(key, null)}>
                {t('settings.styleColors.reset')}
              </button>
            )}
            <input
              type="color"
              className="settings-color"
              aria-label={name}
              data-chosen={chosen[key] !== undefined}
              value={hexColor(value(key)) ?? '#000000'}
              onChange={(event) => choose(key, event.target.value)}
            />
          </Setting>
        )
      })}
    </>
  )
}

const FONT_ROWS: { key: keyof FontSettings; list: readonly FontChoice[] }[] = [
  { key: 'latin', list: LATIN_FONTS },
  { key: 'cjk', list: CJK_FONTS },
  { key: 'heading', list: HEADING_FONTS },
  { key: 'code', list: CODE_FONTS }
]

/** The fonts of notes and code, with a line of each to see them in. */
export function FontSettingsGroup() {
  const settings = useSettings()
  const { fonts, wenkaiBoldStroke } = settings
  const presetId = fontPresetId(fonts)
  const strokeLabel = `${wenkaiBoldStroke.toFixed(3)} em`
  return (
    <Group title={t('settings.group.fonts')} hint={t('settings.group.fonts.hint')}>
      <Setting label={t('settings.font.preset')} hint={t('settings.font.preset.hint')}>
        <select
          aria-label={t('settings.font.preset')}
          value={presetId}
          onChange={(event) => {
            const preset = FONT_PRESETS.find(({ id }) => id === event.target.value)
            if (!preset) return
            if (preset.id !== 'theme') recordEvent('settings:font-preset')
            void updateSettings({ fonts: preset.fonts })
          }}
        >
          {presetId === 'custom' && <option value="custom" disabled>{t('settings.font.custom')}</option>}
          {FONT_PRESETS.map(({ id, label }) => <option key={id} value={id}>{text(label)}</option>)}
        </select>
      </Setting>
      {FONT_ROWS.map(({ key, list }) => (
        <Setting key={key} label={t(`settings.font.${key}`)} hint={t(`settings.font.${key}.hint`)}>
          <select
            aria-label={t(`settings.font.${key}`)}
            value={fonts[key]}
            onChange={(event) => void updateSettings({ fonts: { ...fonts, [key]: event.target.value } })}
          >
            {list.map((font) => (
              <option key={font.id} value={font.id}>
                {text(font.label)}
              </option>
            ))}
          </select>
        </Setting>
      ))}
      {(fonts.cjk === 'wenkai' || fonts.heading === 'wenkai') && (
        <Setting label={t('settings.wenkaiBoldStroke')} hint={t('settings.wenkaiBoldStroke.hint')} stacked>
          <input
            type="range"
            className="wenkai-stroke-slider"
            aria-label={t('settings.wenkaiBoldStroke')}
            aria-valuetext={strokeLabel}
            min={WENKAI_BOLD_STROKE.min}
            max={WENKAI_BOLD_STROKE.max}
            step={WENKAI_BOLD_STROKE.step}
            value={wenkaiBoldStroke}
            onChange={(event) => {
              recordEvent('settings:wenkai-stroke')
              void updateSettings({ wenkaiBoldStroke: Number(event.target.value) })
            }}
          />
          <output className="settings-value">{strokeLabel}</output>
          <button
            type="button"
            className="settings-button"
            disabled={wenkaiBoldStroke === WENKAI_BOLD_STROKE.default}
            onClick={() => void updateSettings({ wenkaiBoldStroke: WENKAI_BOLD_STROKE.default })}
          >
            {t('settings.reset')}
          </button>
        </Setting>
      )}
      <div className="font-preview" aria-hidden="true">
        <div className="font-preview-heading">
          <span className="heading-han">第</span> 7 <span className="heading-han">章 角动量</span> Angular momentum
        </div>
        <div className="font-preview-text">
          刚体绕定轴转动时，<strong><span className="bold-han">角动量</span> L</strong> = Iω，力矩 τ = dL/dt。The torque equals the rate of change of angular momentum.
        </div>
        <div className="font-preview-code">{'def inertia(m, r):  # 转动惯量\n    return sum(m * r**2) if r != 0 else 0  # -> float'}</div>
      </div>
    </Group>
  )
}
