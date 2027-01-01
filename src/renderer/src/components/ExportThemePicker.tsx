import { colorThemeInfo } from '../../../shared/colorThemes'
import { editorColors, exportColors, EXPORT_THEMES, paperLook } from '../../../shared/exportColors'
import type { ExportColors, ExportTheme, PaperAppearance } from '../../../shared/exportColors'
import { getLocale, t, useLocale } from '../i18n'
import { useSettings } from '../settings'
import { useDarkTheme } from '../theme'
import './exportThemePicker.css'

export function exportThemeName(choice: ExportTheme, paper: PaperAppearance): string {
  if (choice === 'default') return t('export.colors.default')
  if (choice === 'current') return t('export.colors.current')
  return colorThemeInfo(choice).looks[paperLook(paper)][getLocale() === 'zh-CN' ? 'zh' : 'en']
}

/** A heading and three lines on the chosen paper, including a link and highlight. */
function Sample({ colors, word }: { colors: ExportColors; word: boolean }) {
  const heading = word ? '#1b3545' : '#1f1e1b'
  return (
    <span className="export-color-sample" style={{ backgroundColor: colors?.paper }} aria-hidden="true">
      <b style={{ color: colors?.headings[0] ?? heading }}>Aa</b>
      <span>
        <i style={{ background: colors?.headings[1] ?? heading }} />
        <i style={{ background: colors?.link ?? (word ? '#0563c1' : '#2f6fd0') }} />
        <i style={{ background: colors?.highlight ?? '#ffff00' }} />
      </span>
    </span>
  )
}

interface Props {
  value: ExportTheme
  paper: PaperAppearance
  onChange(choice: ExportTheme): void
  word?: boolean
}

export function ExportThemePicker({ value, paper, onChange, word = false }: Props) {
  useLocale()
  const editor = editorColors(useSettings(), useDarkTheme())
  const label = t('pdfDialog.section.colors')
  const themes = EXPORT_THEMES.filter((choice) => paper === 'white' || choice !== 'default')
  const name = (choice: ExportTheme) => choice === 'current'
    ? `${exportThemeName(choice, paper)} · ${exportThemeName(editor.theme, paper)}`
    : exportThemeName(choice, paper)
  if (word) {
    return (
      <label className="word-colors">
        {label}
        <Sample colors={exportColors(value, editor, paper)} word />
        <select name="colorTheme" value={value} onChange={(event) => onChange(event.target.value as ExportTheme)}>
          {themes.map((choice) => <option key={choice} value={choice}>{name(choice)}</option>)}
        </select>
      </label>
    )
  }
  return (
    <div className="export-color-grid" role="radiogroup" aria-label={label}>
      {themes.map((choice) => (
        <label key={choice}>
          <Sample colors={exportColors(choice, editor, paper)} word={false} />
          <span>{name(choice)}</span>
          <input type="radio" name="colorTheme" value={choice} checked={value === choice} onChange={() => onChange(choice)} />
        </label>
      ))}
    </div>
  )
}
