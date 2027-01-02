import { recordEvent } from '../exercises/facts'
import { EQUATION_NUMBERING_CHOICES } from '../../../shared/equations'
import { FileText, Globe, Keyboard, Palette, PenLine, Play, Search, Settings2, Sigma, SpellCheck } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { CalloutSettings } from './CalloutSettings'
import { PanelSettings } from '../panels/PanelSettings'
import { FormatBarSettings } from './FormatBarSettings'
import { createElement, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import type { NativeKernelStatus } from '../../../shared/kernel'
import type { MessageKey } from '../../../shared/i18n'
import { parseMathMacros } from '../../../shared/mathMacros'
import { TEX_ENGINES, TEX_TOOLS } from '../../../shared/latex'
import { CODE_STYLES, DEFAULT_TEX_PROFILES, DISPLAY_MATH_STYLES, PLOT_STYLES, TEX_PROGRAMS } from '../../../shared/texProfiles'
import type { CodeStyle, DisplayMathStyle, PlotStyle, TexProfile, TexProgram } from '../../../shared/texProfiles'
import type { TexEngine, TexTool, TexToolInfo } from '../../../shared/latex'
import type { RunLanguage, RunTools, ToolChoice, ToolInfo } from '../../../shared/run'
import {
  DEFAULT_CPP_FLAGS,
  DEFAULT_C_FLAGS,
  DEFAULT_MATCH_COLOR,
  DEFAULT_QUICK_CAPTURE_KEY,
  EDITING_MODES,
  FOCUS_UNITS,
  FONT_SIZE,
  isAccelerator,
  LANGUAGE_CHOICES,
  LINK_PREVIEW_CHOICES,
  MOTION_CHOICES,
  NOTE_WIDTH,
  PYTHON_FORMATTERS,
  TAB_WIDTH_CHOICES,
  THEME_CHOICES,
  THEME_DECORATIONS,
  TIMER_GARDENS,
  VALUE_SCOPES,
  VECTOR_NOTATIONS
} from '../../../shared/settings'
import type { FocusUnit, LanguageChoice, LinkPreview, MotionChoice, NoteWidth, PythonFormatter, Settings, TabWidth, ThemeChoice, TimerGarden } from '../../../shared/settings'
import { HISTORY_KINDS } from '../../../shared/historyKinds'
import type { HistoryKind } from '../../../shared/historyKinds'
import { acceleratorKeys, mainKeys, showKeys } from '../../../shared/shortcuts'
import { settingMatches } from '../../../shared/settingsSearch'
import { searchTerms, termRanges } from '../../../shared/searchTerms'
import { t, useLocale } from '../i18n'
import { ShortcutList, shortcutRows, SnippetList } from './CheatSheets'
import { SnippetEditor } from './SnippetEditor'
import { SearchGroup, SearchPage, SettingsLocation } from './SettingsLocation'
import type { SettingLocation } from './SettingsLocation'
import { SpellingSettings } from './SpellingSettings'
import { WORD_COUNT_SKIPS } from '../../../shared/settings'
import { FontSettingsGroup, LatexColorSettings, StyleColorSettings, ThemePicker, splitColorThemes, themeDescription } from './ThemeSettings'
import { updateSettings, useSettings } from '../settings'
import { BrowserSettings } from './BrowserSettings'
import { EnvironmentCheck, VersionDetails } from './EnvironmentCheck'
import { FormulaOcrSettings } from './FormulaOcrSettings'
import { openSettingsPage, SETTINGS_CATEGORY_KEY, settingsPageRequests } from '../browser/tabs'

/** The keys of Save, as the menu shows them. */
const SAVE_KEY = showKeys(mainKeys('save', window.stemma.platform), window.stemma.platform)

/** The key that, held, shows the preview of a link. */
const MODIFIER_KEY = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'

export const LANGUAGE_NAMES: Record<Exclude<LanguageChoice, 'system'>, string> = {
  en: 'English',
  'zh-CN': '简体中文'
}

/** The pages of the settings, in the order of the list on the left. */
const CATEGORIES = ['general', 'editor', 'spelling', 'appearance', 'math', 'run', 'latex', 'browser', 'shortcuts'] as const
type Category = (typeof CATEGORIES)[number]
export const SETTINGS_PAGES: readonly string[] = CATEGORIES

const CATEGORY_TITLES: Record<Category, MessageKey> = {
  general: 'settings.general',
  editor: 'settings.editor',
  spelling: 'settings.spelling',
  appearance: 'settings.appearance',
  math: 'settings.math',
  run: 'settings.run',
  latex: 'settings.latex',
  browser: 'settings.browser',
  shortcuts: 'settings.shortcuts'
}
export const SETTINGS_PAGE_TITLES: Record<string, MessageKey> = CATEGORY_TITLES

const ICONS: Record<Category, LucideIcon> = {
  general: Settings2,
  editor: PenLine,
  spelling: SpellCheck,
  appearance: Palette,
  math: Sigma,
  run: Play,
  latex: FileText,
  browser: Globe,
  shortcuts: Keyboard
}

const CATEGORY_KEY = SETTINGS_CATEGORY_KEY

function savedCategory(): Category {
  const saved = localStorage.getItem(CATEGORY_KEY)
  return CATEGORIES.includes(saved as Category) ? (saved as Category) : 'general'
}

/** Editable results use the controls below. Read-only shortcuts have their own list. */
const SEARCHED = CATEGORIES.filter((name) => name !== 'shortcuts')

/** The settings screen: a list of pages on the left. Every change is stored and applied at once. */
export function SettingsPanel() {
  useLocale()
  const [category, setCategory] = useState<Category>(savedCategory)
  const [query, setQuery] = useState('')
  const searching = searchTerms(query).length > 0
  const content = useRef<HTMLDivElement>(null)

  // The scroll box is shared. Keep a position per page for the life of this
  // tab, but do not let results overwrite the page that started the search.
  const positions = useRef(new Map<Category, number>())
  const searchKey = searching ? query : ''
  useLayoutEffect(() => {
    const box = content.current
    if (!box) return
    let top = searchKey ? 0 : positions.current.get(category) ?? 0
    // A freshly mounted page can be shorter until e.g. the environment
    // report arrives. Keep the requested offset through any clamped scroll
    // events, but stop retrying as soon as the user scrolls elsewhere.
    let clamped: number | undefined
    const restore = (): void => {
      box.scrollTop = top
      clamped = box.scrollTop < top ? box.scrollTop : undefined
    }
    restore()
    let hidden = box.clientHeight === 0
    const remember = (): void => {
      // Dockview detaches background tabs, resetting their scroll to zero.
      if (!box.isConnected || !box.clientHeight) return
      if (box.scrollTop === clamped) return
      clamped = undefined
      top = box.scrollTop
      if (!searchKey) positions.current.set(category, top)
    }
    const observer = new ResizeObserver(() => {
      if (box.clientHeight === 0) {
        hidden = true
        return
      }
      if ((hidden && box.scrollTop === 0) || box.scrollTop === clamped) restore()
      hidden = false
    })
    box.addEventListener('scroll', remember)
    observer.observe(box)
    const page = box.querySelector('.settings-page')
    if (page) observer.observe(page)
    return () => {
      observer.disconnect()
      box.removeEventListener('scroll', remember)
    }
  }, [category, searchKey])

  useEffect(() => {
    if (!searching && (category === 'run' || category === 'latex')) recordEvent(`settings:${category}`)
  }, [category, searching])

  const [origin, setOrigin] = useState<{
    page: Category
    target: SettingLocation
    query: string
    top: number
  } | null>(null)
  // Explicit navigation takes precedence over the page's usual scroll position.
  useLayoutEffect(() => {
    const box = content.current
    if (!box || !origin) return
    if (searching) {
      const page = box.querySelector<HTMLElement>(`[data-page="${origin.page}"]`)
      const target = page && findSetting(page, origin.target)
      box.scrollTop = origin.top
      const link = target?.querySelector<HTMLElement>('.settings-location')
      if (link?.getClientRects().length) link.focus({ preventScroll: true })
      else box.closest('.settings')?.querySelector<HTMLInputElement>('.settings-search input')?.focus()
      setOrigin(null)
      return
    }
    const target = findSetting(box, origin.target)
    if (!target) return
    const controls = target.querySelector(':scope > .settings-control') ?? target
    const control = controls.querySelector<HTMLElement>('input[type="radio"]:checked:enabled')
      ?? controls.querySelector<HTMLElement>('input:enabled:not([type="hidden"]), select:enabled, textarea:enabled, button:enabled')
    const focus = control ?? target
    if (!control) target.tabIndex = -1
    focus.focus({ preventScroll: true })
    // Large groups such as the environment report may span several screens.
    if (target.offsetHeight > box.clientHeight - 40) focus.scrollIntoView({ block: 'start' })
    else target.scrollIntoView({ block: 'center' })
    target.classList.add('settings-located')
    const clear = (): void => target.classList.remove('settings-located')
    const timer = window.setTimeout(clear, 1800)
    return () => {
      window.clearTimeout(timer)
      clear()
    }
  }, [origin, searching])

  const choose = (next: Category, target?: SettingLocation): void => {
    setOrigin(target ? { page: next, target, query, top: content.current?.scrollTop ?? 0 } : null)
    setCategory(next)
    setQuery('')
    localStorage.setItem(CATEGORY_KEY, next)
  }

  // Other places can open the settings at a page, such as the browser's.
  useEffect(
    () =>
      settingsPageRequests.subscribe((next) => {
        if (!CATEGORIES.includes(next as Category)) return
        setOrigin(null)
        setCategory(next as Category)
        setQuery('')
      }),
    []
  )

  return (
    <div className="settings">
      <nav className="settings-nav" aria-label={t('settings.title')}>
        <h1>{t('settings.title')}</h1>
        <label className="settings-search">
          <Search size={14} aria-hidden />
          <input
            type="search"
            aria-label={t('settings.search')}
            placeholder={t('settings.search')}
            value={query}
            spellCheck={false}
            onChange={(event) => {
              setOrigin(null)
              setQuery(event.target.value)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && query !== '') {
                event.preventDefault()
                event.stopPropagation()
                setQuery('')
              }
            }}
          />
        </label>
        <select
          className="settings-category-picker"
          aria-label={t('settings.category')}
          value={searching ? '' : category}
          onChange={(event) => choose(event.target.value as Category)}
        >
          <option value="" disabled>{t('settings.category')}</option>
          {CATEGORIES.map((name) => <option value={name} key={name}>{t(CATEGORY_TITLES[name])}</option>)}
        </select>
        <ul role="tablist" aria-orientation="vertical">
          {CATEGORIES.map((name) => (
            <li key={name}>
              <button
                type="button"
                role="tab"
                id={`settings-tab-${name}`}
                aria-selected={!searching && category === name}
                aria-controls="settings-page"
                className="settings-nav-item"
                onClick={() => choose(name)}
                onKeyDown={(event) => {
                  const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
                  if (step === 0) return
                  event.preventDefault()
                  const next = CATEGORIES[(CATEGORIES.indexOf(name) + step + CATEGORIES.length) % CATEGORIES.length]
                  choose(next)
                  document.getElementById(`settings-tab-${next}`)?.focus()
                }}
              >
                {createElement(ICONS[name])}
                {t(CATEGORY_TITLES[name])}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="settings-scroll" ref={content}>
        {origin && !searching && (
          <div className="settings-search-back">
            <button type="button" className="settings-link" onClick={() => setQuery(origin.query)}>
              ← {t('settings.search.back', { query: origin.query.trim() })}
            </button>
          </div>
        )}
        {searching ? (
          <SearchResults query={query} onOpen={choose} />
        ) : (
          <div
            className="settings-page"
            id="settings-page"
            role="tabpanel"
            aria-labelledby={`settings-tab-${category}`}
            data-category={category}
          >
            <PageHeading category={category} />
            <CategoryPage category={category} />
          </div>
        )}
      </div>
    </div>
  )
}

/** Read the same headings as the page, including the shortcut sheet, in display order. */
function PageHeading({ category }: { category: Category }) {
  const locale = useLocale()
  const header = useRef<HTMLDivElement>(null)
  const [groups, setGroups] = useState<HTMLElement[]>([])
  useLayoutEffect(() => {
    const page = header.current?.parentElement
    if (page) setGroups([...page.querySelectorAll<HTMLElement>('.settings-group > h3, .cheat-group > h3')])
  }, [category, locale])

  return (
    <div className="settings-page-header" ref={header}>
      <h2 className="settings-page-title">{t(CATEGORY_TITLES[category])}</h2>
      <select
        aria-label={t('settings.jump')}
        value=""
        onChange={(event) => {
          const heading = groups[Number(event.target.value)]
          if (!heading) return
          heading.tabIndex = -1
          heading.focus({ preventScroll: true })
          heading.scrollIntoView({ block: 'start' })
        }}
      >
        <option value="" disabled>{t('settings.jump')}</option>
        {groups.map((group, index) => <option key={index} value={index}>{group.textContent}</option>)}
      </select>
    </div>
  )
}

/**
 * Every page at once, with only the settings that match the search left
 * showing. They are the settings themselves, so they can be changed here.
 */
function SearchResults({ query, onOpen }: { query: string; onOpen(page: Category, target?: SettingLocation): void }) {
  const root = useRef<HTMLDivElement>(null)
  const [found, setFound] = useState(true)
  const locale = useLocale()
  const shortcuts = useMemo(() => shortcutRows(searchTerms(query)), [query, locale])
  useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const terms = searchTerms(query)
    // Pages fill in later too, as tools are looked for, so the search runs again when they change.
    const observer = new MutationObserver(() => apply())
    const apply = (): void => {
      observer.disconnect()
      setFound(filterSettings(element, terms))
      markMatches(element, terms)
      observer.observe(element, { childList: true, subtree: true, characterData: true })
    }
    apply()
    return () => {
      observer.disconnect()
      CSS.highlights?.delete(SEARCH_HIGHLIGHT)
    }
  }, [query])
  return (
    <div className="settings-page settings-results" id="settings-page" ref={root} data-category="search">
      {SEARCHED.map((page) => (
        <section key={page} className="settings-result-page" data-page={page}>
          <h2 className="settings-result-title">
            {createElement(ICONS[page], { size: 16 })}
            <span>{t(CATEGORY_TITLES[page])}</span>
          </h2>
          <SearchPage.Provider value={{ title: t(CATEGORY_TITLES[page]), open: (target) => onOpen(page, target) }}>
            <CategoryPage category={page} />
          </SearchPage.Provider>
        </section>
      ))}
      {shortcuts.length > 0 ? (
        <section className="settings-shortcut-results">
          <h2 className="settings-result-title">
            <Keyboard size={16} aria-hidden />
            <span>{t('settings.shortcuts')}</span>
            <button type="button" className="settings-link" onClick={() => onOpen('shortcuts')}>
              {t('settings.search.shortcuts')}
            </button>
          </h2>
          <ShortcutList rows={shortcuts} />
        </section>
      ) : !found && (
        <div className="settings-search-none">
          <p>{t('settings.search.none', { query: query.trim() })}</p>
          <button type="button" className="settings-link" onClick={() => onOpen('shortcuts')}>
            {t('settings.search.shortcuts')}
          </button>
        </div>
      )}
    </div>
  )
}

const ROW = '.settings-row, .settings-choice'

function settingName(row: Element): string {
  return row.querySelector('.settings-label > span:first-child, .settings-option-name')?.textContent ?? ''
}

/** Use the same names as search, independent of which other rows are currently present. */
function findSetting(page: HTMLElement, { group, name }: SettingLocation): HTMLElement | undefined {
  const section = [...page.querySelectorAll<HTMLElement>('.settings-group')].find(
    (item) => (item.querySelector(':scope > h3')?.textContent ?? '') === group
  )
  if (!section || name === undefined) return section
  return [...section.querySelectorAll<HTMLElement>(ROW)].find((row) => settingName(row) === name)
}

/**
 * Hides the settings, groups and pages under `root` that do not match. A
 * group whose title, or the title of its page, matches keeps all its
 * settings. Returns whether any matched.
 */
function filterSettings(root: HTMLElement, terms: readonly string[]): boolean {
  let any = false
  for (const page of root.querySelectorAll<HTMLElement>('.settings-result-page')) {
    const pageTitle = page.querySelector('.settings-result-title span')?.textContent ?? ''
    let pageAny = false
    for (const group of page.querySelectorAll<HTMLElement>('.settings-group')) {
      const title = group.querySelector(':scope > h3')?.textContent ?? ''
      // The explanation of a group does not count: it says too much to find the group by.
      const whole = settingMatches(terms, title, [pageTitle])
      let groupAny = whole
      for (const row of group.querySelectorAll<HTMLElement>(ROW)) {
        // A setting inside another goes with it.
        if (row.parentElement?.closest(ROW)) continue
        const name = settingName(row)
        const text = row.querySelector('.settings-label > .settings-hint, .settings-option .settings-hint')?.textContent ?? ''
        const motion = row.querySelector<HTMLElement>('.illustration-choice[title]')?.title ?? ''
        const shown = whole || settingMatches(terms, name, [text, motion, title, pageTitle])
        row.hidden = !shown
        groupAny ||= shown
      }
      group.hidden = !groupAny
      pageAny ||= groupAny
      // The last setting left showing in a card has no line under it.
      for (const card of group.querySelectorAll<HTMLElement>(':scope > .settings-card')) {
        const rows = [...card.querySelectorAll<HTMLElement>(':scope > .settings-row')]
        const last = rows.filter((row) => !row.hidden).at(-1)
        for (const row of rows) row.toggleAttribute('data-last-shown', row === last)
      }
    }
    page.hidden = !pageAny
    any ||= pageAny
  }
  return any
}

const SEARCH_HIGHLIGHT = 'settings-search'

/** Marks what was typed where it is written in the names and explanations left showing. */
function markMatches(root: HTMLElement, terms: readonly string[]): void {
  if (!CSS.highlights) return
  const highlight = new Highlight()
  const places = root.querySelectorAll<HTMLElement>('.settings-group > h3, .settings-label, .settings-option-name, .settings-option .settings-hint, .cheat-row dt, .cheat-row kbd')
  for (const place of places) {
    if (place.closest('[hidden]')) continue
    const walker = document.createTreeWalker(place, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement?.closest('.settings-location')) continue
      for (const [start, end] of termRanges(node.textContent ?? '', terms)) {
        const range = new Range()
        range.setStart(node, start)
        range.setEnd(node, end)
        highlight.add(range)
      }
    }
  }
  CSS.highlights.set(SEARCH_HIGHLIGHT, highlight)
}

function CategoryPage({ category }: { category: Category }) {
  switch (category) {
    case 'general':
      return <GeneralSettings />
    case 'editor':
      return <EditorSettings />
    case 'spelling':
      return <SpellingSettings />
    case 'appearance':
      return <AppearanceSettings />
    case 'math':
      return <MathSettings />
    case 'run':
      return <RunSettings />
    case 'latex':
      return (
        <>
          <LatexSettings />
          <TexExportSettings />
        </>
      )
    case 'browser':
      return <BrowserSettings />
    case 'shortcuts':
      return <ShortcutList />
  }
}

function GeneralSettings() {
  const settings = useSettings()
  return (
    <>
      <Group>
        <Setting label={t('settings.language')} hint={t('settings.language.hint')}>
          <select
            aria-label={t('settings.language')}
            value={settings.language}
            onChange={(event) => void updateSettings({ language: event.target.value as LanguageChoice })}
          >
            {LANGUAGE_CHOICES.map((choice) => (
              <option key={choice} value={choice}>
                {choice === 'system' ? t('settings.language.system') : LANGUAGE_NAMES[choice]}
              </option>
            ))}
          </select>
        </Setting>
      </Group>
      <SavingSettings />
      <Group title={t('settings.group.files')}>
        <Setting label={t('settings.openOnFileDrop')} hint={t('settings.openOnFileDrop.hint')}>
          <Switch
            label={t('settings.openOnFileDrop')}
            checked={settings.openOnFileDrop}
            onChange={(openOnFileDrop) => void updateSettings({ openOnFileDrop })}
          />
        </Setting>
        <Setting label={t('settings.updateLinks')} hint={t('settings.updateLinks.hint')}>
          <Switch
            label={t('settings.updateLinks')}
            checked={settings.updateLinks}
            onChange={(updateLinks) => void updateSettings({ updateLinks })}
          />
        </Setting>
        <Setting label={t('settings.linkPreview')} hint={t('settings.linkPreview.hint', { key: MODIFIER_KEY })}>
          <select
            aria-label={t('settings.linkPreview')}
            value={settings.linkPreview}
            onChange={(event) => void updateSettings({ linkPreview: event.target.value as LinkPreview })}
          >
            {LINK_PREVIEW_CHOICES.map((choice) => (
              <option key={choice} value={choice}>
                {t(`settings.linkPreview.${choice}`, { key: MODIFIER_KEY })}
              </option>
            ))}
          </select>
        </Setting>
        <Setting label={t('settings.templatesFolder')} hint={t('settings.templatesFolder.hint')}>
          <input
            type="text"
            className="settings-text"
            aria-label={t('settings.templatesFolder')}
            value={settings.templatesFolder}
            placeholder="Templates"
            spellCheck={false}
            onChange={(event) => void updateSettings({ templatesFolder: event.target.value })}
          />
        </Setting>
        <Setting label={t('settings.searchExclude')} hint={t('settings.searchExclude.hint')} stacked>
          <textarea
            className="settings-textarea"
            aria-label={t('settings.searchExclude')}
            value={settings.searchExclude}
            rows={4}
            placeholder={'Attachments\n*.png\n/^Pasted image/'}
            spellCheck={false}
            onChange={(event) => void updateSettings({ searchExclude: event.target.value })}
          />
        </Setting>
      </Group>
      <TaskSettings />
      <EnvironmentCheck />
    </>
  )
}

/** The key of a key press as an accelerator writes it, or null for a modifier alone or a key it has no name for. */
function pressedKey(event: globalThis.KeyboardEvent): string | null {
  const { code } = event
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit\d$/.test(code)) return code.slice(5)
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code
  const named: Record<string, string> = { Space: 'Space', Enter: 'Enter', Tab: 'Tab', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Backspace: 'Backspace', Delete: 'Delete', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`', Backslash: '\\' }
  return named[code] ?? null
}

/** The to-do list's quick capture: whether a key opens it from any app, and which. */
function TaskSettings() {
  const settings = useSettings()
  const [recording, setRecording] = useState(false)
  const mac = window.stemma.platform === 'darwin'
  const shown = showKeys(acceleratorKeys(settings.quickCaptureKey), window.stemma.platform)
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Tab') return
    event.preventDefault()
    if (event.key === 'Escape') {
      event.currentTarget.blur()
      return
    }
    const key = pressedKey(event.nativeEvent)
    if (key === null) return
    const keys = [
      ...((mac ? event.metaKey : event.ctrlKey) ? ['CommandOrControl'] : []),
      ...(mac && event.ctrlKey ? ['Control'] : []),
      ...(event.altKey ? ['Alt'] : []),
      ...(event.shiftKey ? ['Shift'] : []),
      key
    ]
    const accelerator = keys.join('+')
    if (!isAccelerator(accelerator)) return
    void updateSettings({ quickCaptureKey: accelerator })
    event.currentTarget.blur()
  }
  return (
    <Group title={t('settings.group.tasks')}>
      <Setting label={t('settings.quickCapture')} hint={t('settings.quickCapture.hint')}>
        <Switch label={t('settings.quickCapture')} checked={settings.quickCapture} onChange={(quickCapture) => void updateSettings({ quickCapture })} />
      </Setting>
      {settings.quickCapture && (
        <Setting label={t('settings.quickCaptureKey')} hint={t('settings.quickCaptureKey.hint')}>
          <span className="settings-key-record">
            <input
              type="text"
              readOnly
              className="settings-text settings-key-field"
              aria-label={t('settings.quickCaptureKey')}
              value={recording ? '' : shown}
              placeholder={t('settings.quickCaptureKey.press')}
              onFocus={() => setRecording(true)}
              onBlur={() => setRecording(false)}
              onKeyDown={onKeyDown}
            />
            {settings.quickCaptureKey !== DEFAULT_QUICK_CAPTURE_KEY && (
              <button type="button" className="settings-button" onClick={() => void updateSettings({ quickCaptureKey: DEFAULT_QUICK_CAPTURE_KEY })}>
                {t('settings.quickCaptureKey.reset')}
              </button>
            )}
          </span>
        </Setting>
      )}
    </Group>
  )
}

/** Saving by itself or by hand, and the snapshots that File History keeps. */
function SavingSettings() {
  const settings = useSettings()
  const toggleKind = (kind: HistoryKind, on: boolean): void => {
    const kinds = new Set(settings.historyKinds)
    if (on) kinds.add(kind)
    else kinds.delete(kind)
    void updateSettings({ historyKinds: HISTORY_KINDS.filter((each) => kinds.has(each)) })
  }
  return (
    <>
      <Group title={t('settings.group.saving')} hint={t('settings.group.saving.hint')}>
        <Setting label={t('settings.autoSave')} hint={t('settings.autoSave.hint')}>
          <Switch
            label={t('settings.autoSave')}
            checked={settings.autoSave}
            onChange={(autoSave) => void updateSettings({ autoSave })}
          />
        </Setting>
      </Group>
      <Group title={t('settings.group.manualSave', { key: SAVE_KEY })} hint={t('settings.group.manualSave.hint')}>
        <Setting label={t('settings.cjkSpacingOnSave')} hint={t('settings.cjkSpacingOnSave.hint')}>
          <Switch
            label={t('settings.cjkSpacingOnSave')}
            checked={settings.cjkSpacingOnSave}
            onChange={(cjkSpacingOnSave) => void updateSettings({ cjkSpacingOnSave })}
          />
        </Setting>
        <Setting
          label={t('settings.formatOnSave')}
          hint={
            <>
              {t('settings.formatOnSave.hint')}{' '}
              <button
                type="button"
                className="settings-link"
                onClick={(event) => {
                  const panel = event.currentTarget.closest('.settings')
                  openSettingsPage('run')
                  requestAnimationFrame(() => {
                    const picker = panel?.querySelector<HTMLSelectElement>('[data-category="run"] .python-formatter')
                    picker?.focus({ preventScroll: true })
                    picker?.scrollIntoView({ block: 'center' })
                  })
                }}
              >
                {t('settings.chooseFormatter')}
              </button>
            </>
          }
        >
          <Switch
            label={t('settings.formatOnSave')}
            checked={settings.formatOnSave}
            onChange={(formatOnSave) => void updateSettings({ formatOnSave })}
          />
        </Setting>
      </Group>
      <Group title={t('settings.group.history')}>
        <Setting label={t('settings.fileHistory')} hint={t('settings.fileHistory.hint')}>
          <Switch
            label={t('settings.fileHistory')}
            checked={settings.fileHistory}
            onChange={(fileHistory) => void updateSettings({ fileHistory })}
          />
        </Setting>
        {settings.fileHistory && (
          <Setting label={t('settings.historyKinds')} hint={t('settings.historyKinds.hint')} stacked>
            <div className="settings-checks" role="group" aria-label={t('settings.historyKinds')}>
              {HISTORY_KINDS.map((kind) => (
                <label key={kind} className="settings-check">
                  <input
                    type="checkbox"
                    checked={settings.historyKinds.includes(kind)}
                    onChange={(event) => toggleKind(kind, event.target.checked)}
                  />
                  <span>{t(`settings.historyKind.${kind}`)}</span>
                </label>
              ))}
            </div>
          </Setting>
        )}
      </Group>
    </>
  )
}

function EditorSettings() {
  const settings = useSettings()
  return (
    <>
      <Group title={t('settings.editingMode')} hint={t('settings.editingMode.hint')}>
        <div className="settings-options" role="radiogroup" aria-label={t('settings.editingMode')}>
          {EDITING_MODES.map((mode) => (
            <div key={mode} className="settings-choice">
              <label className="settings-option">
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
              <SettingsLocation name={t(`mode.${mode}`)} />
            </div>
          ))}
        </div>
      </Group>

      <Group title={t('settings.notebookMode')} hint={t('settings.notebookMode.hint')} plain>
        <select
          className="settings-select"
          aria-label={t('settings.notebookMode')}
          value={settings.notebookMode}
          onChange={(event) => void updateSettings({ notebookMode: event.target.value as typeof settings.notebookMode })}
        >
          {EDITING_MODES.map((mode) => (
            <option key={mode} value={mode}>{t(`mode.${mode}`)}</option>
          ))}
        </select>
      </Group>

      <Group title={t('settings.group.notes')}>
        <Setting label={t('settings.inlineTitle')} hint={t('settings.inlineTitle.hint')}>
          <Switch
            label={t('settings.inlineTitle')}
            checked={settings.inlineTitle}
            onChange={(inlineTitle) => void updateSettings({ inlineTitle })}
          />
        </Setting>
        {settings.inlineTitle && (
          <Setting label={t('settings.mergeMatchingTitle')} hint={t('settings.mergeMatchingTitle.hint')}>
            <Switch
              label={t('settings.mergeMatchingTitle')}
              checked={settings.mergeMatchingTitle}
              onChange={(mergeMatchingTitle) => void updateSettings({ mergeMatchingTitle })}
            />
          </Setting>
        )}
        <Setting label={t('settings.noteLineNumbers')} hint={t('settings.noteLineNumbers.hint')}>
          <Switch
            label={t('settings.noteLineNumbers')}
            checked={settings.noteLineNumbers}
            onChange={(noteLineNumbers) => void updateSettings({ noteLineNumbers })}
          />
        </Setting>
        <Setting label={t('settings.headingPath')} hint={t('settings.headingPath.hint')}>
          <Switch
            label={t('settings.headingPath')}
            checked={settings.headingPath}
            onChange={(headingPath) => void updateSettings({ headingPath })}
          />
        </Setting>
        <Setting label={t('settings.wordCount')} hint={t('settings.wordCount.hint')}>
          <Switch
            label={t('settings.wordCount')}
            checked={settings.wordCount}
            onChange={(wordCount) => void updateSettings({ wordCount })}
          />
        </Setting>
        {settings.wordCount && (
          <Setting label={t('settings.wordCountSkip')} hint={t('settings.wordCountSkip.hint')} stacked>
            <div className="settings-checks" role="group" aria-label={t('settings.wordCountSkip')}>
              {WORD_COUNT_SKIPS.map((skip) => (
                <label key={skip} className="settings-check">
                  <input
                    type="checkbox"
                    checked={settings.wordCountSkip.includes(skip)}
                    onChange={(event) => {
                      const chosen = new Set(settings.wordCountSkip)
                      if (event.target.checked) chosen.add(skip)
                      else chosen.delete(skip)
                      void updateSettings({ wordCountSkip: WORD_COUNT_SKIPS.filter((each) => chosen.has(each)) })
                    }}
                  />
                  <span>{t(`status.skip.${skip}`)}</span>
                </label>
              ))}
            </div>
          </Setting>
        )}
        <Setting label={t('settings.tableFormat')} hint={t('settings.tableFormat.hint')}>
          <Switch
            label={t('settings.tableFormat')}
            checked={settings.tableFormat}
            onChange={(tableFormat) => void updateSettings({ tableFormat })}
          />
        </Setting>
        <Setting label={t('settings.pairQuotes')} hint={t('settings.pairQuotes.hint')}>
          <Switch
            label={t('settings.pairQuotes')}
            checked={settings.pairQuotes}
            onChange={(pairQuotes) => void updateSettings({ pairQuotes })}
          />
        </Setting>
      </Group>

      <FormatBarSettings />

      <FocusSettings />

      <CalloutSettings />

      <Group title={t('settings.group.typing')}>
        <Setting label={t('settings.codeCompletion')} hint={t('settings.codeCompletion.hint')}>
          <Switch
            label={t('settings.codeCompletion')}
            checked={settings.codeCompletion}
            onChange={(codeCompletion) => void updateSettings({ codeCompletion })}
          />
        </Setting>
        <Setting label={t('settings.languageServices')} hint={t('settings.languageServices.hint')}>
          <Switch
            label={t('settings.languageServices')}
            checked={settings.languageServices}
            onChange={(languageServices) => void updateSettings({ languageServices })}
          />
        </Setting>
        <Setting label={t('settings.autoImport')} hint={t('settings.autoImport.hint')}>
          <Switch
            label={t('settings.autoImport')}
            checked={settings.autoImport}
            onChange={(autoImport) => void updateSettings({ autoImport })}
          />
        </Setting>
        <Setting label={t('settings.libraryCompletion')} hint={t('settings.libraryCompletion.hint')} stacked>
          <ServerStatus />
        </Setting>
      </Group>
    </>
  )
}

/** Focus mode: whether it is on, how much it leaves bright, and typewriter scrolling. */
function FocusSettings() {
  const settings = useSettings()
  const platform = window.stemma.platform
  const keyOf = (id: string): string => showKeys(mainKeys(id, platform), platform)
  return (
    <Group title={t('settings.group.focus')}>
      <Setting label={t('settings.focusMode')} hint={t('settings.focusMode.hint', { key: keyOf('focus-mode') })}>
        <Switch
          label={t('settings.focusMode')}
          checked={settings.focusMode}
          onChange={(focusMode) => void updateSettings({ focusMode })}
        />
      </Setting>
      <Setting label={t('settings.focusUnit')} hint={t('settings.focusUnit.hint', { key: keyOf('focus-unit') })}>
        <select
          aria-label={t('settings.focusUnit')}
          value={settings.focusUnit}
          onChange={(event) => void updateSettings({ focusUnit: event.target.value as FocusUnit })}
        >
          {FOCUS_UNITS.map((unit) => (
            <option key={unit} value={unit}>
              {t(`focus.unit.${unit}`)}
            </option>
          ))}
        </select>
      </Setting>
      <Setting label={t('settings.typewriterScroll')} hint={t('settings.typewriterScroll.hint')}>
        <Switch
          label={t('settings.typewriterScroll')}
          checked={settings.typewriterScroll}
          onChange={(typewriterScroll) => void updateSettings({ typewriterScroll })}
        />
      </Setting>
    </Group>
  )
}

function AppearanceSettings() {
  const settings = useSettings()
  return (
    <>
      <Group title={t('settings.group.theme')}>
        {settings.darkColorTheme === null ? (
          <Setting label={t('settings.colorTheme')} hint={`${t('settings.colorTheme.hint')} ${themeDescription(settings.colorTheme)}`} stacked>
            <ThemePicker />
          </Setting>
        ) : (
          <>
            <Setting label={t('settings.colorTheme.light')} hint={`${t('settings.colorTheme.light.hint')} ${themeDescription(settings.colorTheme)}`} stacked>
              <ThemePicker look="light" />
            </Setting>
            <Setting label={t('settings.colorTheme.dark')} hint={`${t('settings.colorTheme.dark.hint')} ${themeDescription(settings.darkColorTheme)}`} stacked>
              <ThemePicker look="dark" />
            </Setting>
          </>
        )}
        <Setting label={t('settings.colorThemeSplit')} hint={t('settings.colorThemeSplit.hint')}>
          <Switch label={t('settings.colorThemeSplit')} checked={settings.darkColorTheme !== null} onChange={splitColorThemes} />
        </Setting>
        <Setting label={t('settings.theme')} hint={t('settings.theme.hint')}>
          <select
            aria-label={t('settings.theme')}
            value={settings.theme}
            onChange={(event) => void updateSettings({ theme: event.target.value as ThemeChoice })}
          >
            {THEME_CHOICES.map((choice) => (
              <option key={choice} value={choice}>
                {t(`settings.theme.${choice}`)}
              </option>
            ))}
          </select>
        </Setting>
        <Setting label={t('settings.codeNavigator')} hint={t('settings.codeNavigator.hint')}>
          <Switch label={t('settings.codeNavigator')} checked={settings.codeNavigator} onChange={(codeNavigator) => void updateSettings({ codeNavigator })} />
        </Setting>
        <Setting label={t('settings.pdfInvertDark')} hint={t('settings.pdfInvertDark.hint')}>
          <Switch
            label={t('settings.pdfInvertDark')}
            checked={settings.pdfInvertDark}
            onChange={(pdfInvertDark) => void updateSettings({ pdfInvertDark })}
          />
        </Setting>
        <Setting label={t('settings.drawingLightInDark')} hint={t('settings.drawingLightInDark.hint')}>
          <Switch
            label={t('settings.drawingLightInDark')}
            checked={settings.drawingLightInDark}
            onChange={(drawingLightInDark) => void updateSettings({ drawingLightInDark })}
          />
        </Setting>
        <Setting label={t('settings.structureLightInDark')} hint={t('settings.structureLightInDark.hint')}>
          <Switch
            label={t('settings.structureLightInDark')}
            checked={settings.structureLightInDark}
            onChange={(structureLightInDark) => void updateSettings({ structureLightInDark })}
          />
        </Setting>
      </Group>

      <Group title={t('settings.group.illustrations')} hint={t('settings.group.illustrations.hint')}>
        {([
          ['noteCorner', 'noteCornerMotion'],
          ['sidebarIllustration', 'sidebarMotion'],
          ['noteFooter', 'noteFooterMotion']
        ] as const).map(([show, motion]) => (
          <Setting key={show} label={t(`settings.${show}`)} hint={t(`settings.${show}.hint`)}>
            <label className="illustration-choice">
              {t('settings.illustration.show')}
              <Switch
                label={t(`settings.${show}`)}
                checked={settings[show]}
                onChange={(value) => void updateSettings({ [show]: value })}
              />
            </label>
            <label className="illustration-choice" title={t(`settings.${motion}`)}>
              {t('settings.illustration.move')}
              <Switch
                label={t(`settings.${motion}`)}
                disabled={!settings[show]}
                checked={settings[motion]}
                onChange={(value) => void updateSettings({ [motion]: value })}
              />
            </label>
          </Setting>
        ))}
      </Group>

      <Group title={t('settings.group.decorations')} hint={t('settings.group.decorations.hint')}>
        <div className="settings-options theme-decorations">
          {THEME_DECORATIONS.map((key) => (
            <div key={key} className="settings-choice">
              <label className="settings-option">
                <span className="settings-label">
                  <span>{t(`settings.${key}`)}</span>
                  <span className="settings-hint">{t(`settings.${key}.hint`)}</span>
                </span>
                <Switch
                  label={t(`settings.${key}`)}
                  checked={settings[key]}
                  onChange={(value) => void updateSettings({ [key]: value })}
                />
              </label>
              <SettingsLocation name={t(`settings.${key}`)} />
            </div>
          ))}
        </div>
      </Group>

      <StyleColorSettings />
      <LatexColorSettings />

      <FontSettingsGroup />

      <Group title={t('settings.group.text')}>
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
        <Setting label={t('settings.noteWidth')} hint={t('settings.noteWidth.hint')} stacked>
          <NoteWidthControl width={settings.noteWidth} />
        </Setting>
        <Setting label={t('settings.matchColor')} hint={t('settings.matchColor.hint')}>
          {settings.matchColor !== null && (
            <button type="button" className="settings-button" onClick={() => void updateSettings({ matchColor: null })}>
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
      </Group>

      <Group title={t('settings.group.motion')}>
        <Setting label={t('settings.motion')} hint={t('settings.motion.hint')}>
          <select
            aria-label={t('settings.motion')}
            value={settings.motion}
            onChange={(event) => void updateSettings({ motion: event.target.value as MotionChoice })}
          >
            {MOTION_CHOICES.map((choice) => (
              <option key={choice} value={choice}>
                {t(`settings.motion.${choice}`)}
              </option>
            ))}
          </select>
        </Setting>
        <Setting label={t('settings.timerGarden')} hint={t('settings.timerGarden.hint')}>
          <select
            aria-label={t('settings.timerGarden')}
            value={settings.timerGarden}
            onChange={(event) => void updateSettings({ timerGarden: event.target.value as TimerGarden })}
          >
            {TIMER_GARDENS.map((choice) => (
              <option key={choice} value={choice}>
                {t(`settings.timerGarden.${choice}`)}
              </option>
            ))}
          </select>
        </Setting>
      </Group>


      <Group title={t('settings.group.tabs')}>
        <Setting label={t('settings.tabWidth')} hint={t('settings.tabWidth.hint')}>
          <select
            aria-label={t('settings.tabWidth')}
            value={settings.tabWidth}
            onChange={(event) => void updateSettings({ tabWidth: event.target.value as TabWidth })}
          >
            {TAB_WIDTH_CHOICES.map((choice) => (
              <option key={choice} value={choice}>
                {t(`settings.tabWidth.${choice}`)}
              </option>
            ))}
          </select>
        </Setting>
      </Group>

      <PanelSettings />
    </>
  )
}

/** The last percentage picked, so that switching away to Readable and back keeps it. */
let lastPercent = 80

function NoteWidthControl({ width }: { width: NoteWidth }) {
  if (typeof width === 'number' && width < 100) lastPercent = width
  const choice = width === 'readable' ? 'readable' : width === 100 ? 'full' : 'percent'
  const choices = [
    { id: 'readable', label: t('settings.noteWidth.readable'), value: 'readable' as const },
    { id: 'full', label: t('settings.noteWidth.full'), value: 100 },
    { id: 'percent', label: t('settings.noteWidth.percent'), value: lastPercent }
  ]
  return (
    <div className="settings-width">
      <div className="settings-segmented" role="radiogroup" aria-label={t('settings.noteWidth')}>
        {choices.map((item) => (
          <label key={item.id} data-checked={choice === item.id}>
            <input
              type="radio"
              name="note-width"
              checked={choice === item.id}
              onChange={() => void updateSettings({ noteWidth: item.value })}
            />
            {item.label}
          </label>
        ))}
      </div>
      {choice === 'percent' && (
        <div className="settings-width-amount">
          <input
            type="range"
            aria-label={t('settings.noteWidth.amount')}
            min={NOTE_WIDTH.min}
            max={NOTE_WIDTH.max - 5}
            step={5}
            value={width as number}
            onChange={(event) => void updateSettings({ noteWidth: Number(event.target.value) })}
          />
          <output className="settings-value">{width}%</output>
        </div>
      )}
    </div>
  )
}

/** The switches for LaTeX Suite's typing aids besides snippets, in the order shown. */
const MATH_AIDS = [
  'autoFraction',
  'autoEnlargeBrackets',
  'tabout',
  'matrixShortcuts',
  'removeSnippetWhitespace',
  'rainbowBrackets'
] as const satisfies readonly (keyof Settings)[]

function MathSettings() {
  const settings = useSettings()
  return (
    <>
      <Group title={t('settings.group.mathInput')}>
        <Setting label={t('settings.mathSnippets')} hint={t('settings.mathSnippets.hint')}>
          <Switch
            label={t('settings.mathSnippets')}
            checked={settings.mathSnippets}
            onChange={(mathSnippets) => void updateSettings({ mathSnippets })}
          />
        </Setting>
        <Setting label={t('settings.builtInSnippets')} hint={t('settings.builtInSnippets.hint')}>
          <Switch
            label={t('settings.builtInSnippets')}
            checked={settings.builtInSnippets}
            onChange={(builtInSnippets) => void updateSettings({ builtInSnippets })}
          />
        </Setting>
        {MATH_AIDS.map((key) => (
          <Setting key={key} label={t(`settings.${key}`)} hint={t(`settings.${key}.hint`)}>
            <Switch
              label={t(`settings.${key}`)}
              checked={settings[key]}
              onChange={(on) => void updateSettings({ [key]: on })}
            />
          </Setting>
        ))}
      </Group>
      <Group title={t('settings.group.mathMacros')}>
        <MacroSetting value={settings.mathMacros} />
        <Setting label={t('settings.equationNumbers')} hint={t('settings.equationNumbers.hint')}>
          <div className="settings-segmented" role="radiogroup" aria-label={t('settings.equationNumbers')}>
            {EQUATION_NUMBERING_CHOICES.map((choice) => (
              <label key={choice} data-checked={settings.equationNumbers === choice}>
                <input
                  type="radio"
                  name="equation-numbers"
                  checked={settings.equationNumbers === choice}
                  onChange={() => void updateSettings({ equationNumbers: choice })}
                />
                {t(`settings.equationNumbers.${choice}`)}
              </label>
            ))}
          </div>
        </Setting>
      </Group>
      <Group title={t('settings.group.checks')}>
        <Setting label={t('settings.checkSteps')} hint={t('settings.checkSteps.hint')}>
          <Switch
            label={t('settings.checkSteps')}
            checked={settings.checkSteps}
            onChange={(checkSteps) => void updateSettings({ checkSteps })}
          />
        </Setting>
        <Setting label={t('settings.checkUnits')} hint={t('settings.checkUnits.hint')}>
          <Switch
            label={t('settings.checkUnits')}
            checked={settings.checkUnits}
            onChange={(checkUnits) => void updateSettings({ checkUnits })}
          />
        </Setting>
        <Setting label={t('settings.checkChemistry')} hint={t('settings.checkChemistry.hint')}>
          <Switch
            label={t('settings.checkChemistry')}
            checked={settings.checkChemistry}
            onChange={(checkChemistry) => void updateSettings({ checkChemistry })}
          />
        </Setting>
        <Setting label={t('settings.valueScope')} hint={t('settings.valueScope.hint')}>
          <div id="value-scope" className="settings-segmented" role="radiogroup" aria-label={t('settings.valueScope')}>
            {VALUE_SCOPES.map((scope) => (
              <label key={scope} data-checked={settings.valueScope === scope}>
                <input
                  type="radio"
                  name="value-scope"
                  checked={settings.valueScope === scope}
                  onChange={() => void updateSettings({ valueScope: scope })}
                />
                {t(`settings.valueScope.${scope}`)}
              </label>
            ))}
          </div>
        </Setting>
      </Group>
      <Group title={t('settings.group.formulas')}>
        <Setting label={t('settings.vectorNotation')} hint={t('settings.vectorNotation.hint')}>
          <div className="settings-segmented" role="radiogroup" aria-label={t('settings.vectorNotation')}>
            {VECTOR_NOTATIONS.map((notation) => (
              <label key={notation} data-checked={settings.vectorNotation === notation}>
                <input
                  type="radio"
                  name="vector-notation"
                  checked={settings.vectorNotation === notation}
                  onChange={() => void updateSettings({ vectorNotation: notation })}
                />
                {t(`settings.vectorNotation.${notation}`)}
              </label>
            ))}
          </div>
        </Setting>
      </Group>
      <FormulaOcrSettings />
      <Group title={t('settings.userSnippets')} hint={t('settings.userSnippets.hint')} plain>
        <SnippetEditor />
      </Group>
      <Group title={t('settings.snippets')} hint={t('settings.snippets.hint')} plain>
        <SnippetList />
      </Group>
    </>
  )
}

/** The tools that runs use, as found with the current settings. */
function useRunTools(pythonPath: string, cppCompiler: string, cCompiler: string, javaHome: string): RunTools | null {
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
  }, [pythonPath, cppCompiler, cCompiler, javaHome])
  return tools
}

function ToolStatus({ tool }: { tool: ToolInfo | NativeKernelStatus | undefined }) {
  useLocale()
  if (!tool) return <span className="settings-tool">{t('settings.tool.looking')}</span>
  if ('kernels' in tool) {
    const { path, kernels } = tool
    const message = kernels === null
      ? t('settings.nativeKernel.failed')
      : !path
        ? t('settings.nativeKernel.noPython')
        : kernels.length === 0
          ? t('settings.nativeKernel.empty')
          : t('settings.nativeKernel.found', { kernels: kernels.join(', ') })
    return (
      <span className="settings-tool settings-kernels" role="status" data-found={!!kernels?.length} title={path ?? undefined}>
        {message}
      </span>
    )
  }
  if (!tool.path) {
    return (
      <span className="settings-tool" data-found="false">
        {t('settings.tool.missing')}
      </span>
    )
  }
  return (
    <span className="settings-tool" data-found="true" title={tool.path}>
      {tool.version ? t('settings.tool.found', { path: tool.path, version: tool.version }) : tool.path}
    </span>
  )
}

/** Which language servers can run: pyright comes with the app, clangd has to be on the computer. */
function ServerStatus() {
  useLocale()
  const [clangd, setClangd] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    let current = true
    void window.stemma.languageServer.find('cpp').then((found) => {
      if (current) setClangd(found)
    })
    return () => {
      current = false
    }
  }, [])
  return (
    <span className="settings-servers">
      <span className="settings-tool" data-found="true">
        {t('settings.libraryCompletion.python')}
      </span>
      <span className="settings-tool" data-found={clangd === undefined ? undefined : String(clangd !== null)} title={clangd ?? undefined}>
        {clangd === undefined
          ? t('settings.tool.looking')
          : clangd === null
            ? t('settings.libraryCompletion.noClangd')
            : t('settings.libraryCompletion.clangd', { path: clangd })}
      </span>
    </span>
  )
}

type ToolKey = 'nativeKernelPython' | 'javaHome' | 'pythonPath' | 'cppCompiler' | 'cCompiler'

const CUSTOM = '\u0000custom'

/** The installations of a language found on the computer, looked for again when `generation` changes. */
function useToolChoices(language: RunLanguage, generation: number): ToolChoice[] | null {
  const [choices, setChoices] = useState<ToolChoice[] | null>(null)
  useEffect(() => {
    let current = true
    setChoices(null)
    void window.stemma.run
      .choices(language)
      .then((found) => {
        if (current) setChoices(found)
      })
      .catch(() => {
        if (current) setChoices([])
      })
    return () => {
      current = false
    }
  }, [language, generation])
  return choices
}

/**
 * Picks the Python or compiler that runs use: found automatically, one of
 * the installations found on the computer, or a command or path typed in.
 */
function ToolPicker(props: {
  language: RunLanguage
  settingKey: ToolKey
  label: string
  placeholder: string
  tool: ToolInfo | NativeKernelStatus | undefined
  onRefresh?(): void
}) {
  useLocale()
  const settings = useSettings()
  const value = settings[props.settingKey]
  const [generation, setGeneration] = useState(0)
  const choices = useToolChoices(props.language, generation)
  // Chosen to type a path, before anything is typed.
  const [typing, setTyping] = useState(false)
  const isChoice = (choice: ToolChoice, file: string | null): boolean =>
    file !== null && (choice.path === file || choice.aliases.includes(file))
  const chosen = choices?.find((choice) => isChoice(choice, value.trim()))
  const selected = typing || (value.trim() !== '' && !chosen) ? CUSTOM : value.trim() === '' ? '' : (chosen?.path ?? CUSTOM)
  const inUse = props.tool?.path ?? null
  const describe = (choice: ToolChoice): string => {
    const name = [choice.label, choice.version].filter(Boolean).join(' · ') + ` — ${choice.path}`
    return isChoice(choice, inUse) ? t('settings.tool.inUse', { name }) : name
  }
  // While the list is still being looked for, a path in the settings shows as it is.
  const pending = choices === null && value.trim() !== '' && !typing
  return (
    <>
      <div className="settings-tool-row">
        <select
          className="settings-select settings-tool-select"
          aria-label={props.label}
          value={pending ? value : selected}
          onChange={(event) => {
            const next = event.target.value
            if (next === CUSTOM) {
              setTyping(true)
              return
            }
            setTyping(false)
            void updateSettings({ [props.settingKey]: next })
          }}
        >
          <option value="">
            {value.trim() === '' && inUse ? t('settings.tool.automaticUsing', { path: inUse }) : t('settings.tool.automatic')}
          </option>
          {pending && <option value={value}>{value}</option>}
          {choices === null && !pending && (
            <option value={CUSTOM + 'looking'} disabled>
              {t('settings.tool.looking')}
            </option>
          )}
          {choices?.map((choice) => (
            <option key={choice.path} value={choice.path}>
              {describe(choice)}
            </option>
          ))}
          <option value={CUSTOM}>{t('settings.tool.custom')}</option>
        </select>
        <button
          type="button"
          className="settings-button"
          title={t('settings.tool.rescan')}
          onClick={() => {
            setGeneration((next) => next + 1)
            props.onRefresh?.()
          }}
        >
          {t('settings.tool.rescanShort')}
        </button>
      </div>
      {selected === CUSTOM && !pending && (
        <input
          type="text"
          className="settings-text"
          aria-label={props.label}
          value={value}
          placeholder={props.placeholder}
          spellCheck={false}
          autoFocus={typing && value === ''}
          onChange={(event) => void updateSettings({ [props.settingKey]: event.target.value })}
        />
      )}
      <ToolStatus tool={props.tool} />
    </>
  )
}

function NativeKernelPicker() {
  const { nativeKernelPython, pythonPath } = useSettings()
  const command = nativeKernelPython.trim() || pythonPath.trim()
  const [generation, setGeneration] = useState(0)
  const [status, setStatus] = useState<NativeKernelStatus>()
  useEffect(() => {
    let current = true
    setStatus(undefined)
    // Wait for a pause when typing a custom path. Ignore late results from a previous choice.
    const timer = setTimeout(() => {
      void window.stemma.kernel.nativeStatus().then((result) => {
        if (current) setStatus(result)
      }).catch(() => {
        if (current) setStatus({ path: null, kernels: null })
      })
    }, 400)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [command, generation])
  return (
    <ToolPicker language="python" settingKey="nativeKernelPython" label={t('settings.nativeKernel')}
      placeholder={pythonPath || 'python3'} tool={status} onRefresh={() => setGeneration((next) => next + 1)} />
  )
}

function JavaServerSettings() {
  const settings = useSettings()
  const [installing, setInstalling] = useState(false)
  const [found, setFound] = useState<string | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void window.stemma.languageServer.find('java').then((file) => { if (active) setFound(file) })
    return () => { active = false }
  }, [settings.javaServerPath, settings.javaRuntimeHome, settings.javaHome, installing])
  const install = async () => {
    setInstalling(true)
    setError('')
    try {
      await window.stemma.languageServer.installJava()
      if (!await window.stemma.languageServer.find('java')) setError(t('java.serverMissing'))
    } catch (reason) {
      setError(String(reason))
    } finally {
      setInstalling(false)
    }
  }
  return <>
    <Setting label={t('java.server')} hint={t('java.serverHint')} stacked>
      <input className="settings-text" aria-label={t('java.server')} spellCheck={false} value={settings.javaServerPath}
        placeholder={found ?? 'JDTLS_HOME'} onChange={(event) => void updateSettings({ javaServerPath: event.target.value })} />
      {!found && <button type="button" className="settings-button" disabled={installing} onClick={() => void install()}>
        {t(installing ? 'java.installing' : 'java.install')}
      </button>}
      {error && <span className="settings-tool" data-found="false" role="status">{error}</span>}
    </Setting>
    <Setting label={t('java.runtime')} hint={t('java.runtimeHint')} stacked>
      <input className="settings-text" aria-label={t('java.runtime')} placeholder={t('langMenu.python.auto')}
        value={settings.javaRuntimeHome} spellCheck={false} onChange={(event) => void updateSettings({ javaRuntimeHome: event.target.value })} />
    </Setting>
  </>
}

export function RunSettings({ compact = false }: { compact?: boolean }) {
  useLocale()
  const settings = useSettings()
  const tools = useRunTools(settings.pythonPath, settings.cppCompiler, settings.cCompiler, settings.javaHome)
  const flags = (key: 'cppFlags' | 'cFlags', placeholder: string): ReactNode => (
    <input
      type="text"
      className="settings-text"
      aria-label={t(`settings.${key}`)}
      value={settings[key]}
      placeholder={placeholder}
      spellCheck={false}
      onChange={(event) => void updateSettings({ [key]: event.target.value })}
    />
  )
  const darwin = window.stemma.platform === 'darwin'
  const python = (
    <Setting label={t('settings.python')} hint={t('settings.python.hint')} stacked>
      <ToolPicker language="python" settingKey="pythonPath" label={t('settings.python')} placeholder="python3" tool={tools?.python} />
    </Setting>
  )
  const java = (
    <Setting label={t('java.jdk')} hint={t('java.jdkHint')} stacked>
      <ToolPicker language="java" settingKey="javaHome" label={t('java.jdk')} placeholder="JAVA_HOME" tool={tools?.java} />
    </Setting>
  )
  const cpp = (
    <Setting label={t('settings.cppCompiler')} hint={t('settings.cppCompiler.hint')} stacked>
      <ToolPicker language="cpp" settingKey="cppCompiler" label={t('settings.cppCompiler')} placeholder={darwin ? 'clang++' : 'g++'} tool={tools?.cpp} />
    </Setting>
  )
  const c = (
    <Setting label={t('settings.cCompiler')} hint={t('settings.cCompiler.hint')} stacked>
      <ToolPicker language="c" settingKey="cCompiler" label={t('settings.cCompiler')} placeholder={darwin ? 'clang' : 'gcc'} tool={tools?.c} />
    </Setting>
  )
  if (compact) return <div className="settings-card">{python}{java}{cpp}{c}</div>
  return (
    <>
      <Group title="Python">
        {python}
        <Setting label={t('settings.pythonFormatter')} hint={t('settings.pythonFormatter.hint')}>
          <select
            className="python-formatter"
            aria-label={t('settings.pythonFormatter')}
            value={settings.pythonFormatter}
            onChange={(event) => void updateSettings({ pythonFormatter: event.target.value as PythonFormatter })}
          >
            {PYTHON_FORMATTERS.map((choice) => (
              <option key={choice} value={choice}>
                {choice === 'auto' ? t('settings.pythonFormatter.auto') : choice}
              </option>
            ))}
          </select>
        </Setting>
      </Group>
      <Group title="Java">
        {java}
        <Setting label={t('java.classpath')} hint={t('java.classpathHint', { sep: window.stemma.platform === 'win32' ? ';' : ':' })} stacked>
          <input className="settings-text" aria-label={t('java.classpath')} value={settings.javaClasspath} spellCheck={false}
            onChange={(event) => void updateSettings({ javaClasspath: event.target.value })} />
        </Setting>
        <JavaServerSettings />
      </Group>
      <Group title="C++">
        <Setting label={t('settings.nativeKernel')} hint={t('settings.nativeKernel.hint')} stacked>
          <NativeKernelPicker />
        </Setting>
        {cpp}
        <Setting label={t('settings.cppFlags')} hint={t('settings.cppFlags.hint')} stacked>
          {flags('cppFlags', DEFAULT_CPP_FLAGS)}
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
      </Group>
      <Group title="C">
        {c}
        <Setting label={t('settings.cFlags')} hint={t('settings.cFlags.hint')} stacked>
          {flags('cFlags', DEFAULT_C_FLAGS)}
          {settings.cFlags !== DEFAULT_C_FLAGS && (
            <button
              type="button"
              className="settings-button"
              onClick={() => void updateSettings({ cFlags: DEFAULT_C_FLAGS })}
            >
              {t('settings.reset')}
            </button>
          )}
        </Setting>
      </Group>
    </>
  )
}

/** The LaTeX build tool, as found with the current settings. */
function useTexTool(tool: TexTool, command: string): TexToolInfo | null {
  const [found, setFound] = useState<TexToolInfo | null>(null)
  useEffect(() => {
    let current = true
    setFound(null)
    const timer = setTimeout(() => {
      void window.stemma.tex.tool().then((info) => {
        if (current) setFound(info)
      })
    }, 400)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [tool, command])
  return found
}

export function LatexSettings() {
  useLocale()
  const settings = useSettings()
  const tool = useTexTool(settings.texTool, settings.texCommand)
  return (
    <Group title={t('settings.group.build')}>
      <Setting label={t('settings.texTool')} hint={t('settings.texTool.hint')}>
        <select
          aria-label={t('settings.texTool')}
          value={settings.texTool}
          onChange={(event) => void updateSettings({ texTool: event.target.value as TexTool })}
        >
          {TEX_TOOLS.map((choice) => (
            <option key={choice} value={choice}>
              {t(`settings.texTool.${choice}`)}
            </option>
          ))}
        </select>
      </Setting>
      <Setting label={t('settings.texCommand')} hint={t('settings.texCommand.hint')} stacked>
        <input
          type="text"
          className="settings-text"
          aria-label={t('settings.texCommand')}
          value={settings.texCommand}
          placeholder={settings.texTool}
          spellCheck={false}
          onChange={(event) => void updateSettings({ texCommand: event.target.value })}
        />
        {tool?.versionError !== undefined ? (
          <>
            <span className="settings-tool" data-found="false" title={tool.path ?? undefined}>
              {t('settings.tool.versionFailed', { tool: t(`settings.texTool.${tool.tool}`) })}
            </span>
            <VersionDetails output={tool.versionError} />
          </>
        ) : (
          <ToolStatus tool={tool ?? undefined} />
        )}
      </Setting>
      {settings.texTool === 'latexmk' && (
        <Setting label={t('settings.texEngine')} hint={t('settings.texEngine.hint')}>
          <select
            aria-label={t('settings.texEngine')}
            value={settings.texEngine}
            onChange={(event) => void updateSettings({ texEngine: event.target.value as TexEngine })}
          >
            {TEX_ENGINES.map((choice) => (
              <option key={choice} value={choice}>
                {choice}
              </option>
            ))}
          </select>
        </Setting>
      )}
      <Setting label={t('settings.texBuildOnSave')} hint={t('settings.texBuildOnSave.hint')}>
        <Switch
          label={t('settings.texBuildOnSave')}
          checked={settings.texBuildOnSave}
          onChange={(on) => void updateSettings({ texBuildOnSave: on })}
        />
      </Setting>
    </Group>
  )
}

/** A new id for a profile, unlike the others. */
function newProfileId(profiles: readonly TexProfile[]): string {
  for (let number = profiles.length + 1; ; number++) {
    const id = `profile-${number}`
    if (!profiles.some((profile) => profile.id === id)) return id
  }
}

/** The export profiles of Markdown to LaTeX: which one File > Export to LaTeX uses, and what each does. */
function TexExportSettings() {
  useLocale()
  const settings = useSettings()
  const profiles = settings.texExportProfiles
  const profile = profiles.find((candidate) => candidate.id === settings.texExportProfile) ?? profiles[0]
  const builtIn = DEFAULT_TEX_PROFILES.find((candidate) => candidate.id === profile.id)
  const change = (part: Partial<TexProfile>): void =>
    void updateSettings({
      texExportProfiles: profiles.map((candidate) => (candidate.id === profile.id ? { ...candidate, ...part } : candidate))
    })
  const duplicate = (): void => {
    const id = newProfileId(profiles)
    void updateSettings({
      texExportProfiles: [...profiles, { ...profile, id, name: t('settings.texExport.copyName', { name: profile.name }) }],
      texExportProfile: id
    })
  }
  const remove = (): void => {
    const rest = profiles.filter((candidate) => candidate.id !== profile.id)
    if (rest.length > 0) void updateSettings({ texExportProfiles: rest, texExportProfile: rest[0].id })
  }
  const text = (key: 'name' | 'documentClass' | 'classOptions' | 'imageWidth', label: MessageKey, hint: MessageKey) => (
    <Setting label={t(label)} hint={t(hint)} stacked>
      <input
        type="text"
        className="settings-text"
        aria-label={t(label)}
        value={profile[key]}
        spellCheck={false}
        onChange={(event) => change({ [key]: event.target.value })}
      />
    </Setting>
  )
  return (
    <Group title={t('settings.texExport')} hint={t('settings.texExport.hint')}>
      <Setting label={t('settings.texExport.profile')} hint={t('settings.texExport.profile.hint')} stacked>
        <div className="settings-profile">
          <select
            aria-label={t('settings.texExport.profile')}
            value={profile.id}
            onChange={(event) => void updateSettings({ texExportProfile: event.target.value })}
          >
            {profiles.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name || candidate.id}
              </option>
            ))}
          </select>
          <button type="button" className="settings-button" onClick={duplicate}>
            {t('settings.texExport.duplicate')}
          </button>
          {builtIn && (
            <button type="button" className="settings-button" onClick={() => change({ ...builtIn })}>
              {t('settings.texExport.restore')}
            </button>
          )}
          <button type="button" className="settings-button" disabled={profiles.length < 2} onClick={remove}>
            {t('settings.texExport.delete')}
          </button>
        </div>
      </Setting>
      {text('name', 'settings.texExport.name', 'settings.texExport.name.hint')}
      <Setting label={t('settings.texExport.standalone')} hint={t('settings.texExport.standalone.hint')}>
        <Switch
          label={t('settings.texExport.standalone')}
          checked={profile.standalone}
          onChange={(on) => change({ standalone: on })}
        />
      </Setting>
      <Setting label={t('settings.texExport.program')} hint={t('settings.texExport.program.hint')}>
        <select
          aria-label={t('settings.texExport.program')}
          value={profile.program}
          onChange={(event) => change({ program: event.target.value as TexProgram })}
        >
          {TEX_PROGRAMS.map((choice) => (
            <option key={choice} value={choice}>
              {choice === '' ? t('settings.texExport.program.default') : choice}
            </option>
          ))}
        </select>
      </Setting>
      {profile.standalone && (
        <>
          {text('documentClass', 'settings.texExport.documentClass', 'settings.texExport.documentClass.hint')}
          {text('classOptions', 'settings.texExport.classOptions', 'settings.texExport.classOptions.hint')}
          <Setting label={t('settings.texExport.preamble')} hint={t('settings.texExport.preamble.hint')} stacked>
            <textarea
              className="settings-textarea"
              aria-label={t('settings.texExport.preamble')}
              value={profile.preamble}
              rows={10}
              spellCheck={false}
              onChange={(event) => change({ preamble: event.target.value })}
            />
          </Setting>
          <Setting label={t('settings.texExport.title')} hint={t('settings.texExport.title.hint')}>
            <Switch label={t('settings.texExport.title')} checked={profile.title} onChange={(on) => change({ title: on })} />
          </Setting>
        </>
      )}
      <Setting label={t('settings.texExport.headings')} hint={t('settings.texExport.headings.hint')} stacked>
        <input
          type="text"
          className="settings-text"
          aria-label={t('settings.texExport.headings')}
          value={profile.headings.join(', ')}
          spellCheck={false}
          onChange={(event) =>
            change({ headings: event.target.value.split(',').map((command) => command.trim().replace(/^\\/, '')).slice(0, 6) })
          }
        />
      </Setting>
      <Setting label={t('settings.texExport.numbered')} hint={t('settings.texExport.numbered.hint')}>
        <Switch
          label={t('settings.texExport.numbered')}
          checked={profile.numbered}
          onChange={(on) => change({ numbered: on })}
        />
      </Setting>
      <Setting label={t('settings.texExport.displayMath')} hint={t('settings.texExport.displayMath.hint')}>
        <select
          aria-label={t('settings.texExport.displayMath')}
          value={profile.displayMath}
          onChange={(event) => change({ displayMath: event.target.value as DisplayMathStyle })}
        >
          {DISPLAY_MATH_STYLES.map((choice) => (
            <option key={choice} value={choice}>
              {DISPLAY_MATH_NAMES[choice]}
            </option>
          ))}
        </select>
      </Setting>
      <Setting label={t('settings.texExport.code')} hint={t('settings.texExport.code.hint')}>
        <select
          aria-label={t('settings.texExport.code')}
          value={profile.code}
          onChange={(event) => change({ code: event.target.value as CodeStyle })}
        >
          {CODE_STYLES.map((choice) => (
            <option key={choice} value={choice}>
              {choice}
            </option>
          ))}
        </select>
      </Setting>
      <Setting label={t('settings.texExport.plots')} hint={t('settings.texExport.plots.hint')}>
        <select
          aria-label={t('settings.texExport.plots')}
          value={profile.plots}
          onChange={(event) => change({ plots: event.target.value as PlotStyle })}
        >
          {PLOT_STYLES.map((choice) => (
            <option key={choice} value={choice}>
              {t(`settings.texExport.plots.${choice}`)}
            </option>
          ))}
        </select>
      </Setting>
      <Setting label={t('settings.texExport.lineBreaks')} hint={t('settings.texExport.lineBreaks.hint')}>
        <Switch
          label={t('settings.texExport.lineBreaks')}
          checked={profile.keepLineBreaks}
          onChange={(on) => change({ keepLineBreaks: on })}
        />
      </Setting>
      {text('imageWidth', 'settings.texExport.imageWidth', 'settings.texExport.imageWidth.hint')}
      <Setting label={t('settings.texExport.callouts')} hint={t('settings.texExport.callouts.hint')} stacked>
        <textarea
          className="settings-textarea"
          aria-label={t('settings.texExport.callouts')}
          value={profile.callouts}
          rows={6}
          spellCheck={false}
          onChange={(event) => change({ callouts: event.target.value })}
        />
      </Setting>
    </Group>
  )
}

const DISPLAY_MATH_NAMES: Record<DisplayMathStyle, string> = {
  brackets: '\\[ … \\]',
  'equation*': '\\begin{equation*}',
  equation: '\\begin{equation}',
  dollars: '$$ … $$'
}

/**
 * A group of settings under a heading, drawn as one card. A `plain` group
 * holds something with a frame of its own, such as a table.
 */
export function Group({
  title,
  hint,
  plain,
  children
}: {
  title?: string
  hint?: string
  plain?: boolean
  children: ReactNode
}) {
  return (
    <section className="settings-group">
      {title && <h3>{title}</h3>}
      {hint && <p className="settings-hint settings-group-hint">{hint}</p>}
      <SearchGroup.Provider value={title ?? ''}>
        <SettingsLocation />
        <div className={plain ? 'settings-group-plain' : 'settings-card'}>{children}</div>
      </SearchGroup.Provider>
    </section>
  )
}

export function Switch({ label, checked, onChange, disabled }: { label: string; checked: boolean; disabled?: boolean; onChange(checked: boolean): void }) {
  return (
    <input
      type="checkbox"
      className="settings-switch"
      disabled={disabled}
      role="switch"
      aria-label={label}
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
    />
  )
}

interface SettingProps {
  label: string
  hint: ReactNode
  /** Puts the control below the label, for controls that need the full width. */
  stacked?: boolean
  children: ReactNode
}

export function Setting({ label, hint, stacked, children }: SettingProps) {
  return (
    <div className="settings-row" data-stacked={stacked === true}>
      <div className="settings-label">
        <span>{label}</span>
        <span className="settings-hint">{hint}</span>
        <SettingsLocation name={label} />
      </div>
      <div className="settings-control">{children}</div>
    </div>
  )
}

/** The user's own math commands, written as in a LaTeX preamble, with what could not be read. */
function MacroSetting({ value }: { value: string }) {
  const errors = useMemo(() => parseMathMacros(value).errors, [value])
  return (
    <Setting label={t('settings.mathMacros')} hint={t('settings.mathMacros.hint')} stacked>
      <textarea
        className="settings-textarea"
        aria-label={t('settings.mathMacros')}
        value={value}
        rows={5}
        placeholder={'\\DeclareMathOperator{\\Hom}{Hom}\n\\newcommand{\\R}{\\mathbb{R}}\n\\newcommand{\\abs}[1]{\\left\\lvert #1 \\right\\rvert}'}
        spellCheck={false}
        onChange={(event) => void updateSettings({ mathMacros: event.target.value })}
      />
      {errors.length > 0 && (
        <p className="settings-macro-errors" role="status">
          {t('settings.mathMacros.errors', { lines: errors.join('  ·  ') })}
        </p>
      )}
    </Setting>
  )
}
