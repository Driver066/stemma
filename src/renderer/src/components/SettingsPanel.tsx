import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { RunTools, ToolInfo } from '../../../shared/run'
import {
  DEFAULT_CPP_FLAGS,
  DEFAULT_MATCH_COLOR,
  EDITING_MODES,
  FONT_SIZE,
  LANGUAGE_CHOICES
} from '../../../shared/settings'
import type { LanguageChoice } from '../../../shared/settings'
import { t } from '../i18n'
import { ShortcutList, SnippetList } from './CheatSheets'
import { updateSettings, useSettings } from '../settings'

const LANGUAGE_NAMES: Record<Exclude<LanguageChoice, 'system'>, string> = {
  en: 'English',
  'zh-CN': '简体中文'
}

/** The settings screen. Every change is stored and applied at once. */
export function SettingsPanel() {
  const settings = useSettings()

  return (
    <div className="settings">
      <div className="settings-page">
        <h1>{t('settings.title')}</h1>

        <Section title={t('settings.editor')}>
          <Setting label={t('settings.editingMode')} hint={t('settings.editingMode.hint')} stacked>
            <div className="settings-options" role="radiogroup" aria-label={t('settings.editingMode')}>
              {EDITING_MODES.map((mode) => (
                <label key={mode} className="settings-option">
                  <input
                    type="radio"
                    name="editing-mode"
                    checked={settings.editingMode === mode}
                    onChange={() => void updateSettings({ editingMode: mode })}
                  />
                  <span>
                    <span className="settings-option-name">{t(`mode.${mode}`)}</span>
                    <span className="settings-hint">{t(`mode.${mode}.hint`)}</span>
                  </span>
                </label>
              ))}
            </div>
          </Setting>

          <Setting label={t('settings.fontSize')} hint={t('settings.fontSize.hint')}>
            <input
              type="range"
              aria-label={t('settings.fontSize')}
              min={FONT_SIZE.min}
              max={FONT_SIZE.max}
              step={1}
              value={settings.fontSize}
              onChange={(event) => void updateSettings({ fontSize: Number(event.target.value) })}
            />
            <output className="settings-value">{settings.fontSize}</output>
          </Setting>

          <Setting label={t('settings.inlineTitle')} hint={t('settings.inlineTitle.hint')}>
            <input
              type="checkbox"
              className="settings-switch"
              role="switch"
              aria-label={t('settings.inlineTitle')}
              checked={settings.inlineTitle}
              onChange={(event) => void updateSettings({ inlineTitle: event.target.checked })}
            />
          </Setting>

          <Setting label={t('settings.noteLineNumbers')} hint={t('settings.noteLineNumbers.hint')}>
            <input
              type="checkbox"
              className="settings-switch"
              role="switch"
              aria-label={t('settings.noteLineNumbers')}
              checked={settings.noteLineNumbers}
              onChange={(event) => void updateSettings({ noteLineNumbers: event.target.checked })}
            />
          </Setting>

          <Setting label={t('settings.mathSnippets')} hint={t('settings.mathSnippets.hint')}>
            <input
              type="checkbox"
              className="settings-switch"
              role="switch"
              aria-label={t('settings.mathSnippets')}
              checked={settings.mathSnippets}
              onChange={(event) => void updateSettings({ mathSnippets: event.target.checked })}
            />
          </Setting>

          <Setting label={t('settings.matchColor')} hint={t('settings.matchColor.hint')}>
            {settings.matchColor !== null && (
              <button
                type="button"
                className="settings-button"
                onClick={() => void updateSettings({ matchColor: null })}
              >
                {t('settings.matchColor.reset')}
              </button>
            )}
            <input
              type="color"
              className="settings-color"
              aria-label={t('settings.matchColor')}
              value={settings.matchColor ?? DEFAULT_MATCH_COLOR}
              onChange={(event) => void updateSettings({ matchColor: event.target.value })}
            />
          </Setting>
        </Section>

        <Section title={t('settings.run')}>
          <RunSettings />
        </Section>

        <Section title={t('settings.interface')}>
          <Setting label={t('settings.language')} hint={t('settings.language.restart')}>
            <select
              aria-label={t('settings.language')}
              value={settings.language}
              onChange={(event) =>
                void updateSettings({ language: event.target.value as LanguageChoice })
              }
            >
              {LANGUAGE_CHOICES.map((choice) => (
                <option key={choice} value={choice}>
                  {choice === 'system' ? t('settings.language.system') : LANGUAGE_NAMES[choice]}
                </option>
              ))}
            </select>
          </Setting>
        </Section>

        <Section title={t('settings.shortcuts')}>
          <ShortcutList />
        </Section>

        <Section title={t('settings.snippets')}>
          <p className="settings-hint settings-section-hint">{t('settings.snippets.hint')}</p>
          <SnippetList />
        </Section>
      </div>
    </div>
  )
}

/** The tools that runs use, as found with the current settings. */
function useRunTools(pythonPath: string, cppCompiler: string): RunTools | null {
  const [tools, setTools] = useState<RunTools | null>(null)
  useEffect(() => {
    let current = true
    setTools(null)
    // Typing a path asks once it pauses, not at every letter.
    const timer = setTimeout(() => {
      void window.stemma.run.tools().then((found) => {
        if (current) setTools(found)
      })
    }, 400)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [pythonPath, cppCompiler])
  return tools
}

function ToolStatus({ tool }: { tool: ToolInfo | undefined }) {
  if (!tool) return <span className="settings-tool">{t('settings.tool.looking')}</span>
  if (!tool.path) {
    return (
      <span className="settings-tool" data-found="false">
        {t('settings.tool.missing')}
      </span>
    )
  }
  return (
    <span className="settings-tool" data-found="true" title={tool.path}>
      {t('settings.tool.found', { path: tool.path, version: tool.version ?? '' })}
    </span>
  )
}

function RunSettings() {
  const settings = useSettings()
  const tools = useRunTools(settings.pythonPath, settings.cppCompiler)
  const field = (
    key: 'pythonPath' | 'cppCompiler' | 'cppFlags',
    placeholder: string
  ): ReactNode => (
    <input
      type="text"
      className="settings-text"
      aria-label={t(`settings.${key === 'pythonPath' ? 'python' : key}`)}
      value={settings[key]}
      placeholder={placeholder}
      spellCheck={false}
      onChange={(event) => void updateSettings({ [key]: event.target.value })}
    />
  )
  return (
    <>
      <Setting label={t('settings.python')} hint={t('settings.python.hint')} stacked>
        {field('pythonPath', 'python3')}
        <ToolStatus tool={tools?.python} />
      </Setting>
      <Setting label={t('settings.cppCompiler')} hint={t('settings.cppCompiler.hint')} stacked>
        {field('cppCompiler', window.stemma.platform === 'darwin' ? 'clang++' : 'g++')}
        <ToolStatus tool={tools?.cpp} />
      </Setting>
      <Setting label={t('settings.cppFlags')} hint={t('settings.cppFlags.hint')} stacked>
        {field('cppFlags', DEFAULT_CPP_FLAGS)}
        {settings.cppFlags !== DEFAULT_CPP_FLAGS && (
          <button
            type="button"
            className="settings-button"
            onClick={() => void updateSettings({ cppFlags: DEFAULT_CPP_FLAGS })}
          >
            {t('settings.reset')}
          </button>
        )}
      </Setting>
    </>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="settings-section">
      <h2>{title}</h2>
      {children}
    </section>
  )
}

interface SettingProps {
  label: string
  hint: string
  /** Puts the control below the label, for controls that need the full width. */
  stacked?: boolean
  children: ReactNode
}

function Setting({ label, hint, stacked, children }: SettingProps) {
  return (
    <div className="settings-row" data-stacked={stacked === true}>
      <div className="settings-label">
        <span>{label}</span>
        <span className="settings-hint">{hint}</span>
      </div>
      <div className="settings-control">{children}</div>
    </div>
  )
}
