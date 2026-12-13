import { useEffect, useMemo, useRef, useState } from 'react'
import type { MenuEntry } from '../../../shared/api'
import { rankCommands } from '../../../shared/commandSearch'
import type { CommandEntry, RankedCommand } from '../../../shared/commandSearch'
import { chapterHeadings } from '../../../shared/manual'
import { recordEvent } from '../exercises/facts'
import { openSettingsPage } from '../browser/tabs'
import { t, useLocale } from '../i18n'
import { useManualChapters } from '../manual/manual'
import type { ManualRequest } from '../manual/manual'
import { SETTINGS_PAGES, SETTINGS_PAGE_TITLES } from './SettingsPanel'

interface CommandPaletteProps {
  onClose(): void
  onOpenManual(request: ManualRequest): void
  /** Whether a folder is open: the settings open in one of its tabs. */
  hasFolder: boolean
}

/** What is done when an entry is chosen. */
type Action = { kind: 'menu'; id: string } | { kind: 'setting'; page: string } | { kind: 'manual'; request: ManualRequest }

const RECENT_KEY = 'stemma.recentCommands'
const RECENT_LIMIT = 8
const SHOWN_LIMIT = 60

function recentCommands(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

function rememberCommand(id: string): void {
  const next = [id, ...recentCommands().filter((other) => other !== id)].slice(0, RECENT_LIMIT)
  localStorage.setItem(RECENT_KEY, JSON.stringify(next))
}

/** An id of a menu item that stays the same while the menus are built again: its place by names. */
function menuKey(entry: MenuEntry): string {
  return `menu:${[...entry.path, entry.label].join('\u0000')}`
}

/**
 * The command palette: one box to find any command of the menus, any page
 * of the settings and any section of the manual by name, best first, with
 * the keys of each command. Chinese names also match their pinyin.
 */
export function CommandPalette({ onClose, onOpenManual, hasFolder }: CommandPaletteProps) {
  const locale = useLocale()
  const [query, setQuery] = useState('')
  const [menu, setMenu] = useState<MenuEntry[] | null>(null)
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const chapters = useManualChapters()
  // Where the keyboard was, to give it back when the box closes.
  const before = useRef<Element | null>(document.activeElement)

  useEffect(() => {
    let current = true
    void window.stemma.menu.entries().then(
      (entries) => {
        if (current) setMenu(entries)
      },
      () => {
        if (current) setMenu([])
      }
    )
    return () => {
      current = false
    }
  }, [locale])

  const { entries, actions } = useMemo(() => {
    const entries: CommandEntry[] = []
    const actions = new Map<string, Action>()
    const add = (entry: CommandEntry, action: Action): void => {
      if (actions.has(entry.id)) return
      entries.push(entry)
      actions.set(entry.id, action)
    }
    for (const item of menu ?? []) {
      add({ id: menuKey(item), kind: 'command', label: item.label, path: item.path, shortcut: item.shortcut }, { kind: 'menu', id: item.id })
    }
    if (hasFolder) {
      for (const page of SETTINGS_PAGES) {
        add({ id: `setting:${page}`, kind: 'setting', label: t(SETTINGS_PAGE_TITLES[page]), path: [t('palette.kind.setting')] }, { kind: 'setting', page })
      }
    }
    for (const chapter of chapters) {
      const manual = t('palette.kind.manual')
      add({ id: `manual:${chapter.id}`, kind: 'manual', label: chapter.title, path: [manual] }, { kind: 'manual', request: { chapter: chapter.id } })
      for (const heading of chapterHeadings(chapter)) {
        if (heading.level !== 2) continue
        add(
          { id: `manual:${chapter.id}#${heading.anchor}`, kind: 'manual', label: heading.text, path: [manual, chapter.title] },
          { kind: 'manual', request: { chapter: chapter.id, anchor: heading.anchor } }
        )
      }
    }
    return { entries, actions }
    // The labels follow the interface language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu, chapters, hasFolder, locale])

  const recent = useMemo(() => recentCommands(), [])
  const results = useMemo(() => rankCommands(entries, query, recent).slice(0, SHOWN_LIMIT), [entries, query, recent])
  const recentCount = query.trim() === '' ? results.filter((result) => recent.includes(result.entry.id)).length : 0

  useEffect(() => setActive(0), [query])
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active, results])

  const close = (): void => {
    onClose()
    const element = before.current
    if (element instanceof HTMLElement && element.isConnected) element.focus()
  }

  const choose = (result: RankedCommand | undefined): void => {
    if (!result) return
    const action = actions.get(result.entry.id)
    if (!action) return
    rememberCommand(result.entry.id)
    // The keyboard goes back first, so that a command for the editor finds it there.
    close()
    if (action.kind !== 'menu') recordEvent(`palette:${action.kind}`)
    if (action.kind === 'menu') window.stemma.menu.run(action.id)
    else if (action.kind === 'setting') openSettingsPage(action.page)
    else onOpenManual(action.request)
  }

  const placeholder = t('palette.placeholder')

  return (
    <div className="quick-open-layer" onMouseDown={close}>
      <div className="quick-open command-palette" role="dialog" aria-label={t('menu.commandPalette')} onMouseDown={(event) => event.stopPropagation()}>
        <input
          className="quick-open-input"
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="command-palette-results"
          aria-activedescendant={results.length > 0 ? `command-palette-${active}` : undefined}
          aria-label={placeholder}
          placeholder={placeholder}
          spellCheck={false}
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            // Keys that belong to an input method's candidate list are not ours.
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'Escape') {
              event.preventDefault()
              close()
            } else if (event.key === 'ArrowDown') {
              event.preventDefault()
              setActive((index) => Math.min(index + 1, results.length - 1))
            } else if (event.key === 'ArrowUp') {
              event.preventDefault()
              setActive((index) => Math.max(index - 1, 0))
            } else if (event.key === 'PageDown') {
              event.preventDefault()
              setActive((index) => Math.min(index + 10, results.length - 1))
            } else if (event.key === 'PageUp') {
              event.preventDefault()
              setActive((index) => Math.max(index - 10, 0))
            } else if (event.key === 'Enter') {
              event.preventDefault()
              choose(results[active])
            }
          }}
        />
        <div className="quick-open-results" id="command-palette-results" role="listbox" ref={listRef}>
          {results.map((result, index) => (
            <div key={result.entry.id}>
              {index === 0 && recentCount > 0 && <div className="quick-open-heading">{t('palette.recent')}</div>}
              {index === recentCount && recentCount > 0 && <div className="quick-open-heading">{t('palette.results')}</div>}
              <div
                id={`command-palette-${index}`}
                className="quick-open-item command-palette-item"
                role="option"
                aria-selected={index === active}
                data-kind={result.entry.kind}
                // Chosen on press, before the input loses focus and closes the box.
                onMouseDown={(event) => {
                  event.preventDefault()
                  choose(result)
                }}
                onMouseMove={() => setActive(index)}
              >
                <span className="command-palette-label">
                  <Marked text={result.entry.label} marks={result.marks} />
                </span>
                {result.entry.path.length > 0 && <span className="quick-open-detail">{result.entry.path.join(' › ')}</span>}
                {result.entry.shortcut && <kbd className="command-palette-keys">{result.entry.shortcut}</kbd>}
              </div>
            </div>
          ))}
          {menu !== null && results.length === 0 && <div className="quick-open-empty">{t('palette.noResults')}</div>}
        </div>
        <div className="command-palette-hint">{t('palette.hint')}</div>
      </div>
    </div>
  )
}

/** A label with the letters that matched marked. */
function Marked({ text, marks }: { text: string; marks: number[] }) {
  if (marks.length === 0) return <>{text}</>
  const marked = new Set(marks)
  const parts: { text: string; marked: boolean }[] = []
  for (let index = 0; index < text.length; index++) {
    const on = marked.has(index)
    const last = parts[parts.length - 1]
    if (last && last.marked === on) last.text += text[index]
    else parts.push({ text: text[index], marked: on })
  }
  return (
    <>
      {parts.map((part, index) => (part.marked ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>))}
    </>
  )
}
