import { useEffect, useMemo, useRef, useState } from 'react'
import type { MenuEntry, TagSummary, TextMatch } from '../../../shared/api'
import { paletteMode, rankCommands } from '../../../shared/commandSearch'
import type { CommandEntry, RankedCommand } from '../../../shared/commandSearch'
import { chapterHeadings } from '../../../shared/manual'
import { recordEvent } from '../exercises/facts'
import { openSettingsPage } from '../browser/tabs'
import { t, useLocale } from '../i18n'
import { useManualChapters } from '../manual/manual'
import type { ManualRequest } from '../manual/manual'
import { SETTINGS_PAGES, SETTINGS_PAGE_TITLES } from './SettingsPanel'
import { focusedEditorAt, statusOf } from '../editor/registry'
import type { EditorPlace, RevealTarget } from '../editor/registry'
import { vaultConfig } from '../links/obsidianConfig'
import { parsePlace } from '../statusDetails'
import { getSettings } from '../settings'
import { baseName } from '../../../shared/paths'

interface CommandPaletteProps {
  onClose(): void
  onOpenManual(request: ManualRequest): void
  /** Opens a file at a place: a tag's place, or a line of the file in front. */
  onOpenFile(path: string, target?: RevealTarget): void
  /** Whether a folder is open: the settings open in one of its tabs. */
  hasFolder: boolean
  /** The file in front, for `:` to go to a line of. */
  activePath: string | null
  /** What the box starts with, as the prefix typed in the search box that opened it. */
  initialQuery?: string
  /** Where the keyboard goes back to on closing, when the box was opened from another that had it. */
  returnFocus?: Element | null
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

/** A row of the list when the box finds tags or a line rather than commands. */
type Row =
  | { kind: 'tag'; tag: TagSummary; marks: number[] }
  | { kind: 'place'; match: TextMatch }
  | { kind: 'line'; line: number; column?: number }

/**
 * The command palette: one box to find any command of the menus, any page
 * of the settings and any section of the manual by name, best first, with
 * the keys of each command. Chinese names also match their pinyin.
 *
 * What is typed first chooses what it finds, as in VS Code: `>` (or
 * nothing) commands, `#` the tags of the notes and then where each is
 * used, `:` a line of the file in front, shown while it is typed.
 */
export function CommandPalette({ onClose, onOpenManual, onOpenFile, hasFolder, activePath, initialQuery = '', returnFocus }: CommandPaletteProps) {
  const locale = useLocale()
  const [query, setQuery] = useState(initialQuery)
  const { mode, rest } = paletteMode(query)
  const [menu, setMenu] = useState<MenuEntry[] | null>(null)
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const chapters = useManualChapters()
  // Where the keyboard was, to give it back when the box closes.
  const before = useRef<Element | null>(returnFocus ?? document.activeElement)

  useEffect(() => {
    let ticket = 0
    const refresh = (): void => {
      const latest = ++ticket
      void window.stemma.menu.entries().then(
        (entries) => { if (ticket === latest) setMenu(entries) },
        () => { if (ticket === latest) setMenu([]) }
      )
    }
    refresh()
    const stop = window.stemma.menu.onBar(refresh)
    return () => {
      ticket++
      stop()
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
      const alias = item.label === t('nav.lastEdit') ? t('nav.lastEditAlias') : undefined
      add({ id: menuKey(item), kind: 'command', label: item.label, path: item.path, shortcut: item.shortcut, alias }, { kind: 'menu', id: item.id })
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
  const commandQuery = mode === 'commands' ? rest : ''
  const commands = useMemo(
    () => (mode === 'commands' ? rankCommands(entries, commandQuery, recent).slice(0, SHOWN_LIMIT) : []),
    [mode, entries, commandQuery, recent]
  )
  const recentCount = mode === 'commands' && rest.trim() === '' ? commands.filter((result) => recent.includes(result.entry.id)).length : 0

  // The tags of the folder, read once they are asked for.
  const tags = useTags(mode === 'tags' && hasFolder)
  const tagRows = useMemo((): Row[] => (mode === 'tags' && tags ? tagRowsFor(tags, rest) : []), [mode, tags, rest])

  // A line of the file in front: shown while it is typed, and given back on Esc.
  const editor = mode === 'line' && activePath ? focusedEditorAt(activePath) : undefined
  const lineEditor = editor?.place ? editor : undefined
  const lineCount = activePath ? statusOf(activePath)?.lines : undefined
  const wanted = mode === 'line' ? parsePlace(rest) : null
  const lineRows: Row[] = lineEditor && wanted ? [{ kind: 'line', line: Math.min(wanted.line, lineCount ?? wanted.line), column: wanted.column }] : []
  // Kept while the box is open, so that going back to commands and to a line again starts from the same place:
  // read again at once, the editor might still be on its way back from the line looked at.
  const origin = useRef<{ path: string; place: EditorPlace } | null>(null)
  /** Whether a line is shown in place of where the editor was. */
  const looking = useRef(false)
  /** Where the editor was, if a line is shown in its place, for it to go back to. */
  const leaveLine = (): { path: string; place: EditorPlace } | null => {
    const start = looking.current ? origin.current : null
    looking.current = false
    return start
  }
  const wantedLine = lineEditor && wanted ? Math.min(wanted.line, lineCount ?? wanted.line) : null
  useEffect(() => {
    if (!lineEditor || wantedLine === null || !activePath) {
      // No line to show any more: the editor goes back to where it was, for a command to act there.
      const start = leaveLine()
      if (start) focusedEditorAt(start.path)?.reveal({ line: 1, place: start.place, keepFocus: true })
      return
    }
    if ((!origin.current || origin.current.path !== activePath) && lineEditor.place) origin.current = { path: activePath, place: lineEditor.place() }
    looking.current = true
    // The whole line is selected, which shows while the keyboard stays here.
    lineEditor.reveal({ line: wantedLine, column: 0, length: Number.MAX_SAFE_INTEGER, keepFocus: true })
  }, [lineEditor, wantedLine, activePath])

  const rows: Row[] = mode === 'tags' ? tagRows : mode === 'line' ? lineRows : []
  const count = mode === 'commands' ? commands.length : rows.length

  useEffect(() => setActive(0), [query])
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active, commands, rows])

  const close = (): void => {
    onClose()
    const element = before.current
    if (element instanceof HTMLElement && element.isConnected) element.focus()
  }

  /** Closes without choosing: a line looked at is left for where the editor was. */
  const dismiss = (): void => {
    close()
    const start = leaveLine()
    if (start) focusedEditorAt(start.path)?.reveal({ line: 1, place: start.place })
  }

  // Closed some other way, as by Cmd+P: a line looked at and not gone to is left too.
  useEffect(
    () => () => {
      const start = leaveLine()
      if (start) focusedEditorAt(start.path)?.reveal({ line: 1, place: start.place, keepFocus: true })
    },
    []
  )

  const chooseRow = (row: Row | undefined): void => {
    if (!row) return
    if (row.kind === 'tag') {
      // The places of the tag, listed in the box.
      setQuery(`#${row.tag.tag} `)
      return
    }
    close()
    if (row.kind === 'place') {
      recordEvent('palette:tag')
      const { path, line, column, length } = row.match
      onOpenFile(path, { line, column, length })
    } else if (activePath) {
      recordEvent('palette:line')
      // Back returns to where the editor was before the line was looked at.
      const start = leaveLine()
      if (start) focusedEditorAt(start.path)?.reveal({ line: 1, place: start.place, keepFocus: true })
      onOpenFile(activePath, { line: row.line, column: row.column === undefined ? 0 : row.column - 1 })
    }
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
  const hint =
    mode === 'tags'
      ? t('palette.tagHint')
      : mode === 'line'
        ? lineEditor
          ? t('palette.lineHint', { lines: String(lineCount ?? 1) })
          : t('palette.lineNoEditor')
        : t('palette.hint')
  const empty =
    mode === 'commands'
      ? menu !== null && commands.length === 0 && t('palette.noResults')
      : mode === 'tags'
        ? !hasFolder
          ? t('palette.tagsNoFolder')
          : tags !== null && rows.length === 0 && t(tags.length === 0 ? 'palette.noTags' : 'palette.noTagResults')
        : false

  return (
    <div className="quick-open-layer" onMouseDown={dismiss}>
      <div className="quick-open command-palette" role="dialog" aria-label={t('menu.commandPalette')} onMouseDown={(event) => event.stopPropagation()}>
        <input
          className="quick-open-input"
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="command-palette-results"
          aria-activedescendant={count > 0 ? `command-palette-${active}` : undefined}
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
              dismiss()
            } else if (event.key === 'ArrowDown') {
              event.preventDefault()
              setActive((index) => Math.min(index + 1, count - 1))
            } else if (event.key === 'ArrowUp') {
              event.preventDefault()
              setActive((index) => Math.max(index - 1, 0))
            } else if (event.key === 'PageDown') {
              event.preventDefault()
              setActive((index) => Math.min(index + 10, count - 1))
            } else if (event.key === 'PageUp') {
              event.preventDefault()
              setActive((index) => Math.max(index - 10, 0))
            } else if (event.key === 'Enter') {
              event.preventDefault()
              if (mode === 'commands') choose(commands[active])
              else chooseRow(rows[active])
            }
          }}
        />
        <div className="quick-open-results" id="command-palette-results" role="listbox" ref={listRef}>
          {commands.map((result, index) => (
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
          {rows.map((row, index) => (
            <div
              key={rowKey(row)}
              id={`command-palette-${index}`}
              className="quick-open-item command-palette-item"
              role="option"
              aria-selected={index === active}
              data-kind={row.kind}
              onMouseDown={(event) => {
                event.preventDefault()
                chooseRow(row)
              }}
              onMouseMove={() => setActive(index)}
            >
              <RowContent row={row} />
            </div>
          ))}
          {mode === 'tags' && hasFolder && tags === null && <div className="quick-open-empty">{t('palette.readingTags')}</div>}
          {empty && <div className="quick-open-empty">{empty}</div>}
        </div>
        <div className="command-palette-hint">{hint}</div>
      </div>
    </div>
  )
}

function rowKey(row: Row): string {
  if (row.kind === 'tag') return `tag:${row.tag.tag}`
  if (row.kind === 'place') return `place:${row.match.path}:${row.match.line}:${row.match.column}`
  return 'line'
}

function RowContent({ row }: { row: Row }) {
  if (row.kind === 'tag') {
    return (
      <>
        <span className="command-palette-label">
          #<Marked text={row.tag.tag} marks={row.marks} />
        </span>
        <span className="quick-open-detail">{t('palette.tagCount', { count: String(row.tag.count) })}</span>
      </>
    )
  }
  if (row.kind === 'place') {
    const { preview, previewStart, length, path, line } = row.match
    const end = Math.min(previewStart + length, preview.length)
    return (
      <>
        <span className="quick-open-line">
          {preview.slice(0, previewStart)}
          <mark>{preview.slice(previewStart, end)}</mark>
          {preview.slice(end)}
        </span>
        <span className="quick-open-detail" title={path}>{`${baseName(path)}:${line}`}</span>
      </>
    )
  }
  return (
    <span className="command-palette-label">
      {row.column === undefined ? t('palette.goToLine', { line: String(row.line) }) : t('palette.goToLineColumn', { line: String(row.line), column: String(row.column) })}
    </span>
  )
}

/**
 * The rows for what follows `#`: the tags that match it, or, after a tag
 * and a space, the places that use the tag or a tag inside it, such as
 * `#physics/waves` for `#physics`, narrowed by what follows the space.
 */
function tagRowsFor(tags: readonly TagSummary[], typed: string): Row[] {
  const space = typed.search(/\s/)
  if (space !== -1) {
    const name = typed.slice(0, space).toLowerCase()
    const chosen = tags.filter((tag) => {
      const lower = tag.tag.toLowerCase()
      return lower === name || lower.startsWith(`${name}/`)
    })
    if (chosen.length > 0) {
      const filter = typed.slice(space).trim().toLowerCase()
      const places = chosen.flatMap((tag) => tag.places)
      return places
        .filter((match) => filter === '' || match.path.toLowerCase().includes(filter) || match.preview.toLowerCase().includes(filter))
        .slice(0, SHOWN_LIMIT)
        .map((match): Row => ({ kind: 'place', match }))
    }
  }
  const entries = tags.map((tag) => ({ id: tag.tag, kind: 'command' as const, label: tag.tag, path: [] }))
  const byName = new Map(tags.map((tag) => [tag.tag, tag]))
  return rankCommands(entries, typed)
    .slice(0, SHOWN_LIMIT)
    .map((result): Row => ({ kind: 'tag', tag: byName.get(result.entry.id) as TagSummary, marks: result.marks }))
}

/** The tags of the folder, read when `wanted` first turns true; null while they are read. */
function useTags(wanted: boolean): TagSummary[] | null {
  const [tags, setTags] = useState<TagSummary[] | null>(null)
  const asked = useRef(false)
  useEffect(() => {
    if (!wanted || asked.current) return
    asked.current = true
    void (async () => {
      // What search leaves out, tags leave out too.
      const config = await vaultConfig().catch(() => null)
      const exclude = [...getSettings().searchExclude.split('\n'), ...(config?.userIgnoreFilters ?? [])].filter(Boolean)
      const found = await window.stemma.fs.tags(exclude).catch(() => [])
      setTags(found)
    })()
  }, [wanted])
  return tags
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
