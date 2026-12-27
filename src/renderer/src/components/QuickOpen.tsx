import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, Replace, ReplaceAll, X } from 'lucide-react'
import type { SearchMatchOptions, TextMatch } from '../../../shared/api'
import { patternProblem } from '../../../shared/textSearch'
import type { TextSearchOptions } from '../../../shared/textSearch'
import { SEARCH_KINDS, fileAtLine, isExcluded, isOfKind, rankFiles } from '../../../shared/fileSearch'
import type { SearchKind } from '../../../shared/fileSearch'
import { baseName, parentDir } from '../../../shared/paths'
import type { RevealTarget } from '../editor/registry'
import { t, useLocale } from '../i18n'
import { vaultConfig } from '../links/obsidianConfig'
import { recentFiles } from '../links/recentFiles'
import { useSettings } from '../settings'
import { showActions } from '../actions'
import { linkActions } from '../fileActions'
import { revealInTree } from '../fileOps'
import { matchKey, moveKeys, replaceInFiles, undoReplace } from '../search/replaceInFiles'
import type { ReplacedFile, ReplaceTarget } from '../search/replaceInFiles'
import { ReplacePreview, ReplaceResult } from './ReplacePreview'
import { usePeek } from './usePeek'
import { FileIcon, FolderIcon } from './FileIcon'
import { showKeys } from '../../../shared/shortcuts'
import { paletteMode } from '../../../shared/commandSearch'

interface QuickOpenProps {
  folder?: string
  onClose(): void
  onOpenFile(path: string, target?: RevealTarget): void
  /** Opens the settings where folders are left out of search. */
  onOpenSettings?(): void
  /** Searches only the text of the files, not their names. */
  contents?: boolean
  /** Searches the text of the files and offers to replace what it finds; implies `contents`. */
  replace?: boolean
  /**
   * Hands what is typed to the command palette, when it starts with one of
   * the palette's prefixes: `>` for commands, `#` for tags, `:` for a line.
   * `returnFocus` is where the keyboard was before this box opened.
   */
  onSwitchToPalette?(query: string, returnFocus: Element | null): void
}

/**
 * What the box searches: files of a kind, or folders, which are shown in
 * the file tree rather than opened. Only with 'folders' are folders searched.
 */
type Filter = SearchKind | 'folders'

const FILTERS: readonly Filter[] = [...SEARCH_KINDS, 'folders']

/**
 * The kind of file picked last, kept while the app runs. Folders are not
 * kept: the box always opens searching files.
 */
let lastKind: SearchKind = 'all'

/**
 * What was last searched for in the text of the files, with what to replace
 * it with and how to match, kept while the app runs: replacing often takes
 * a look at a file and a return to the box.
 */
let lastText: { query: string; replacement: string; options: TextSearchOptions } = { query: '', replacement: '', options: {} }

type Toggle = 'caseSensitive' | 'wholeWord' | 'regex'

const TOGGLES: { key: Toggle; label: 'find.matchCase' | 'find.wholeWord' | 'find.regexp'; text: string }[] = [
  { key: 'caseSensitive', label: 'find.matchCase', text: 'Aa' },
  { key: 'wholeWord', label: 'find.wholeWord', text: 'ab' },
  { key: 'regex', label: 'find.regexp', text: '.*' }
]

/** What the box says after replacing, and what Undo takes back. */
type ReplaceStatus =
  | { kind: 'replaced'; count: number; files: ReplacedFile[]; failed: string[] }
  | { kind: 'undone'; failed: string[] }

type Result = { kind: 'file'; path: string } | { kind: 'folder'; path: string } | { kind: 'text'; match: TextMatch }

/** Text is searched this long after the last keystroke. */
const SEARCH_DELAY_MS = 180
/** Shorter queries would match nearly every line. */
const MIN_TEXT_QUERY = 2
const FILE_LIMIT = 12

/**
 * The search box that drops down from the title bar. It finds files by
 * name or path and lines of text inside files, and opens what is chosen.
 */
export function QuickOpen({ folder, onClose, onOpenFile, onOpenSettings, onSwitchToPalette, contents: contentsOnly = false, replace = false }: QuickOpenProps) {
  useLocale()
  const contents = contentsOnly || replace
  const [replacing, setReplacing] = useState(replace)
  const [query, setQuery] = useState(replace ? lastText.query : '')
  const [replacement, setReplacement] = useState(lastText.replacement)
  // Matching options belong to searching the text alone; the box that also finds files matches plainly.
  const [options, setOptions] = useState<TextSearchOptions>(contents ? lastText.options : {})
  useEffect(() => {
    if (contents) lastText = { query, replacement, options }
  }, [contents, query, replacement, options])
  // Matches left out of replacing, by matchKey, and files left out whole.
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set())
  const [skippedFiles, setSkippedFiles] = useState<ReadonlySet<string>>(new Set())
  const [status, setStatus] = useState<ReplaceStatus | null>(null)
  const [busy, setBusy] = useState(false)
  // Counts up to search again after files changed by replacing.
  const [round, setRound] = useState(0)
  const queryRef = useRef<HTMLInputElement>(null)
  // Where the keyboard was when the box opened, for the command palette to give it back to.
  const opener = useRef<Element | null>(document.activeElement)
  const replaceRef = useRef<HTMLInputElement>(null)
  const [filter, setFilter] = useState<Filter>(folder ? 'all' : lastKind)
  const setKind = (next: Filter): void => {
    if (next !== 'folders') lastKind = next
    setFilter(next)
  }
  const folderMode = filter === 'folders' && !contents
  // The kind of file searched; with folders picked, no file is.
  const kind: SearchKind = filter === 'folders' ? lastKind : filter
  const [allFiles, setFiles] = useState<string[]>([])
  const { searchExclude } = useSettings()
  const [vaultExclude, setVaultExclude] = useState<string[]>([])
  useEffect(() => {
    let current = true
    void vaultConfig().then((config) => {
      if (current) setVaultExclude(config.userIgnoreFilters)
    })
    return () => {
      current = false
    }
  }, [])
  const exclude = useMemo(() => [...searchExclude.split('\n'), ...vaultExclude], [searchExclude, vaultExclude])
  const excludeKey = exclude.join('\n')
  // The files that are searched: of the kind picked, and not left out.
  const kept = useMemo(() => allFiles.filter((path) => !isExcluded(path, exclude)), [allFiles, exclude])
  const excludedCount = allFiles.length - kept.length
  const files = useMemo(() => kept.filter((path) => isOfKind(path, kind)), [kept, kind])
  const [allFolders, setFolders] = useState<string[]>([])
  const folders = useMemo(() => allFolders.filter((path) => !isExcluded(path, exclude)), [allFolders, exclude])
  const [text, setText] = useState<{ query: string; matches: TextMatch[]; truncated: boolean; tooSlow?: boolean }>({
    query: '',
    matches: [],
    truncated: false
  })
  const [active, setActive] = useState(0)
  const peek = usePeek<TextMatch>()
  const listRef = useRef<HTMLDivElement>(null)

  // The list of files, kept up to date while the box is open.
  useEffect(() => {
    let current = true
    const load = (): void => {
      void window.stemma.fs.files().then(
        (paths) => {
          if (current) setFiles(paths)
        },
        () => undefined
      )
    }
    load()
    const unsubscribe = window.stemma.onFilesChanged(load)
    return () => {
      current = false
      unsubscribe()
    }
  }, [])

  // The folders, read once folders are searched.
  useEffect(() => {
    if (!folderMode) return
    let current = true
    const load = (): void => {
      void window.stemma.fs.folders().then(
        (paths) => {
          if (current) setFolders(paths)
        },
        () => undefined
      )
    }
    load()
    const unsubscribe = window.stemma.onFilesChanged(load)
    return () => {
      current = false
      unsubscribe()
    }
  }, [folderMode])

  // A file name with a line, as `notes.md:42` or `notes.md:42:5`: the file is opened at that line.
  const at = contents || folderMode ? null : fileAtLine(query)
  const nameQuery = at ? at.name : query
  // Lines of text that contain the query. Spaces count when replacing or matching a pattern.
  const exact = replacing || options.regex === true
  const needle = at ? '' : exact ? query : query.trim()
  const minimum = exact ? 1 : MIN_TEXT_QUERY
  const problem = contents ? patternProblem(needle, options) : null
  const searchOptions: SearchMatchOptions = useMemo(
    () => ({ ...options, ...(replacing ? { every: true, replace: replacement } : {}) }),
    [options, replacing, replacement]
  )
  const optionsKey = JSON.stringify(searchOptions)
  const textKey = `${kind}\n${excludeKey}\n${optionsKey}\n${round}\n${needle}`
  useEffect(() => {
    if (needle.length < minimum || folderMode || problem !== null) return
    let current = true
    const timer = setTimeout(() => {
      void window.stemma.fs.search(needle, { folder, exclude: excludeKey.split('\n'), kind, options: JSON.parse(optionsKey) as SearchMatchOptions }).then(
        (result) => {
          if (current) setText({ query: textKey, ...result })
        },
        () => undefined
      )
    }, SEARCH_DELAY_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [folder, needle, minimum, kind, excludeKey, folderMode, problem, optionsKey, textKey])
  // A new search starts with every match in it again; a new replacement text keeps what was left out.
  const matchingKey = JSON.stringify(options)
  useEffect(() => {
    setSkipped(new Set())
    setSkippedFiles(new Set())
  }, [needle, matchingKey, kind])

  const results = useMemo((): Result[] => {
    if (folderMode) {
      const found = needle === '' ? startingFolders(folders) : rankFiles(folders, query, FILE_LIMIT)
      return found.map((path): Result => ({ kind: 'folder', path }))
    }
    const named = contents ? [] : nameQuery.trim() === '' ? startingFiles(files, kind) : rankFiles(files, nameQuery, FILE_LIMIT)
    const matched = named.map((path): Result => ({ kind: 'file', path }))
    // Lines found for an earlier query are not shown under a different one.
    const lines =
      needle.length >= minimum && problem === null && text.query === textKey
        ? text.matches
            .filter((match) => !replacing || (!skipped.has(matchKey(match.path, match)) && !skippedFiles.has(match.path)))
            .map((match): Result => ({ kind: 'text', match }))
        : []
    return [...matched, ...lines]
  }, [files, folders, folderMode, kind, query, nameQuery, needle, minimum, problem, text, textKey, contents, replacing, skipped, skippedFiles])
  const searching = !folderMode && needle.length >= minimum && problem === null && text.query !== textKey
  const shownMatches = results.flatMap((result) => (result.kind === 'text' ? [result.match] : []))
  const shownFiles = [...new Set(shownMatches.map((match) => match.path))]

  /** Replaces in the files, then searches again to show what is left. */
  const replaceIn = async (targets: ReplaceTarget[]): Promise<void> => {
    if (busy || targets.length === 0) return
    peek.hide()
    if (document.activeElement instanceof HTMLButtonElement) replaceRef.current?.focus()
    setBusy(true)
    try {
      const outcome = await replaceInFiles(needle, replacement, options, targets, skipped)
      setStatus({ kind: 'replaced', count: outcome.count, files: outcome.files, failed: outcome.failed })
      // Matches left out stay left out where the replacing moved them.
      setSkipped((now) => moveKeys(now, outcome.files))
    } finally {
      setBusy(false)
      setRound((count) => count + 1)
    }
  }
  const replaceOne = (match: TextMatch): void => void replaceIn([{ path: match.path, only: [match] }])
  // Only the matches listed, which leaves out those past the limits of the list as well as those taken off it.
  const listedIn = (path: string): TextMatch[] => shownMatches.filter((match) => match.path === path)
  const replaceFile = (path: string): void => void replaceIn([{ path, only: listedIn(path) }])
  const replaceAll = (): void => void replaceIn(shownFiles.map((path) => ({ path, only: listedIn(path) })))
  const undo = async (files: ReplacedFile[]): Promise<void> => {
    if (busy) return
    peek.hide()
    if (document.activeElement instanceof HTMLButtonElement) replaceRef.current?.focus()
    setBusy(true)
    try {
      const failed = await undoReplace(files)
      setStatus({ kind: 'undone', failed })
      setSkipped((now) => moveKeys(now, files.filter((file) => !failed.includes(file.path)), true))
    } finally {
      setBusy(false)
      setRound((count) => count + 1)
    }
  }

  useEffect(() => setActive(0), [query, filter])
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active, results])

  const choose = (result: Result | undefined): void => {
    if (!result) return
    if (result.kind === 'file') onOpenFile(result.path, at ? { line: at.line, column: (at.column ?? 1) - 1 } : undefined)
    else if (result.kind === 'folder') revealInTree(result.path, 'dir')
    else {
      const { path, line, column, length } = result.match
      onOpenFile(path, { line, column, length })
    }
    onClose()
  }

  const firstText = results.findIndex((result) => result.kind === 'text')
  const placeholder = t(contents ? 'quickOpen.contentsPlaceholder' : folderMode ? 'quickOpen.foldersPlaceholder' : 'quickOpen.placeholder')
  const toggle = (key: Toggle): void => setOptions((now) => ({ ...now, [key]: !now[key] }))
  const count = (path: string): number => shownMatches.filter((match) => match.path === path).length

  /** Keys that both fields of the box answer. */
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    // Keys that belong to an input method's candidate list are not ours.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    const mod = window.stemma.platform === 'darwin' ? event.metaKey : event.ctrlKey
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') peek.hide()
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((index) => Math.min(index + 1, results.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => Math.max(index - 1, 0))
    } else if (event.key === 'Enter' && replacing && mod) {
      // Cmd+Enter replaces the match picked, Cmd+Shift+Enter every match shown.
      event.preventDefault()
      if (event.repeat) return
      if (event.shiftKey) replaceAll()
      else {
        const picked = results[active]
        if (picked?.kind === 'text') replaceOne(picked.match)
      }
    } else if (event.key === 'Enter') {
      event.preventDefault()
      choose(results[active])
    } else if (event.key === 'Tab' && !replacing) {
      // Tab and Shift+Tab step through the kinds of file.
      event.preventDefault()
      const shown = contents ? SEARCH_KINDS : FILTERS
      const at = shown.indexOf(filter)
      const step = event.shiftKey ? shown.length - 1 : 1
      setKind(shown[(at + step) % shown.length])
    }
  }

  return (
    <div className="quick-open-layer" onMouseDown={onClose}>
      <div
        className="quick-open"
        role="dialog"
        aria-label={placeholder}
        data-contents={contents || undefined}
        data-replacing={replacing || undefined}
        onMouseDown={(event) => event.stopPropagation()}
        onClickCapture={(event) => {
          // A keyboard-activated exclude button disappears with its row.
          if (!event.detail && (event.target as Element).closest('.quick-open-action')) replaceRef.current?.focus()
        }}
        onKeyDown={(event) => {
          if (event.defaultPrevented || event.nativeEvent.isComposing) return
          if (event.key === 'Escape') {
            event.preventDefault()
            onClose()
          } else if (event.key === 'Tab' && replacing) {
            // Keep focus inside the dialog, with the two text fields next to each other.
            const controls = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled')
            const ordered: (HTMLElement | null)[] = [queryRef.current, replaceRef.current, ...Array.from(controls)]
            const index = ordered.indexOf(event.target as HTMLElement)
            event.preventDefault()
            ordered[(index + (event.shiftKey ? -1 : 1) + ordered.length) % ordered.length]?.focus()
          }
        }}
      >
        {folder && <div className="quick-open-heading">{t('ctx.scope', { folder })}</div>}
        <div className="quick-open-field">
          {contents && (
            <button
              type="button"
              className="find-toggle quick-open-replace-toggle"
              aria-pressed={replacing}
              aria-label={t('find.toggleReplace')}
              title={t('find.toggleReplace')}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                queryRef.current?.focus()
                setReplacing((now) => !now)
                setStatus(null)
              }}
            >
              <ChevronRight size={14} />
            </button>
          )}
          <input
            ref={queryRef}
            className="quick-open-input"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="quick-open-results"
            aria-activedescendant={results.length > 0 ? `quick-open-${active}` : undefined}
            aria-label={placeholder}
            placeholder={placeholder}
            spellCheck={false}
            autoFocus
            value={query}
            onChange={(event) => {
              const typed = event.target.value
              // The palette's prefixes, typed first in the box that finds files, as in VS Code.
              if (onSwitchToPalette && !contents && !folderMode && query === '' && paletteMode(typed).rest !== typed) {
                onSwitchToPalette(typed, opener.current)
                return
              }
              setQuery(typed)
            }}
            onKeyDown={onKeyDown}
          />
          {contents &&
            TOGGLES.map(({ key, label, text: shown }) => (
              <button
                key={key}
                type="button"
                className={`find-toggle${key === 'wholeWord' ? ' find-toggle-word' : ''}`}
                aria-pressed={options[key] === true}
                aria-label={t(label)}
                title={t(label)}
                data-toggle={key}
                // Pressed without taking the keyboard from the search field.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => toggle(key)}
              >
                {shown}
              </button>
            ))}
        </div>
        {replacing && (
          <div className="quick-open-field">
            <span className="quick-open-replace-gap" />
            <input
              ref={replaceRef}
              className="quick-open-input quick-open-replace-input"
              type="text"
              aria-label={t('replace.placeholder')}
              placeholder={t('replace.placeholder')}
              spellCheck={false}
              value={replacement}
              onChange={(event) => setReplacement(event.target.value)}
              onKeyDown={onKeyDown}
            />
            <button
              type="button"
              className="find-text-button quick-open-replace-all"
              disabled={busy || shownMatches.length === 0}
              title={t('replace.allHint', { keys: showKeys(['Shift', 'Mod', 'Enter'], window.stemma.platform) })}
              onMouseDown={(event) => event.preventDefault()}
              onClick={replaceAll}
            >
              {t('find.replaceAll')}
              {shownFiles.length > 0 && (
                <span> · {t(shownFiles.length === 1 ? 'replace.oneFile' : 'replace.files', { count: String(shownFiles.length) })}</span>
              )}
            </button>
          </div>
        )}
        <div className="quick-open-filters">
          <div className="quick-open-kinds" role="radiogroup" aria-label={t('quickOpen.placeholder')}>
            {(contents ? SEARCH_KINDS : FILTERS).map((name) => (
              <button
                key={name}
                type="button"
                role="radio"
                tabIndex={replacing ? 0 : -1}
                aria-checked={filter === name}
                className="quick-open-kind"
                data-kind={name}
                // Pressed without taking the keyboard from the search field.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setKind(name)}
              >
                {t(`quickOpen.kind.${name}`)}
              </button>
            ))}
          </div>
          <span className="quick-open-excluded">
            {excludedCount > 0 && <span>{t('quickOpen.excluded', { count: String(excludedCount) })}</span>}
            {onOpenSettings && (
              <button
                type="button"
                className="quick-open-exclude-button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onClose()
                  onOpenSettings()
                }}
              >
                {t('quickOpen.excludeSettings')}
              </button>
            )}
          </span>
        </div>
        {replacing && (shownMatches.length > 0 || status !== null) && (
          <div className="quick-open-summary" role="status">
            {status?.kind === 'replaced' ? (
              <>
                <span>
                  {t('replace.done', { count: String(status.count), files: String(status.files.length) })}
                  {status.failed.length > 0 && ` ${t('replace.failed', { files: status.failed.join(', ') })}`}
                </span>
                {status.files.length > 0 && (
                  <button
                    type="button"
                    className="quick-open-exclude-button"
                    disabled={busy}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      void undo(status.files)
                    }}
                  >
                    {t('replace.undo')}
                  </button>
                )}
              </>
            ) : status?.kind === 'undone' ? (
              <span>{status.failed.length > 0 ? t('replace.undoFailed', { files: status.failed.join(', ') }) : t('replace.undone')}</span>
            ) : (
              <span>
                {t('replace.summary', { count: String(shownMatches.length), files: String(shownFiles.length) })}
                {text.truncated && ` ${t('replace.truncated')}`}
              </span>
            )}
          </div>
        )}
        <div className="quick-open-results" id="quick-open-results" role="listbox" ref={listRef} onScroll={peek.hide}>
          {results.map((result, index) => {
            const previous = results[index - 1]
            const fileStart =
              replacing && result.kind === 'text' && (previous?.kind !== 'text' || previous.match.path !== result.match.path)
            return (
              <div key={result.kind === 'text' ? `t:${result.match.path}:${result.match.line}:${result.match.column}` : `${result.kind}:${result.path}`}>
                {index === 0 && result.kind === 'folder' && <div className="quick-open-heading">{t('quickOpen.folders')}</div>}
                {index === 0 && result.kind === 'file' && (
                  <div className="quick-open-heading">{needle === '' && recentFiles().includes(result.path) ? t('quickOpen.recent') : t('quickOpen.files')}</div>
                )}
                {index === firstText && !replacing && <div className="quick-open-heading">{t('quickOpen.text')}</div>}
                {fileStart && result.kind === 'text' && (
                  <div className="quick-open-file" data-path={result.match.path}>
                    <FileIcon name={baseName(result.match.path)} />
                    <span className="quick-open-name">{baseName(result.match.path)}</span>
                    <span className="quick-open-detail">{parentDir(result.match.path)}</span>
                    <span className="quick-open-count">{count(result.match.path)}</span>
                    <span className="quick-open-actions">
                      <IconButton label={t('replace.file')} disabled={busy} onPress={() => replaceFile(result.match.path)}>
                        <ReplaceAll size={14} />
                      </IconButton>
                      <IconButton
                        label={t('replace.skipFile')}
                        onPress={() => setSkippedFiles((now) => new Set([...now, result.match.path]))}
                      >
                        <X size={14} />
                      </IconButton>
                    </span>
                  </div>
                )}
                <div
                  id={`quick-open-${index}`}
                  className="quick-open-item"
                  onContextMenu={(event) => {
                    if (result.kind === 'folder') return
                    const entries = result.kind === 'file'
                      ? linkActions(result.path, at ? { line: at.line, column: (at.column ?? 1) - 1 } : undefined)
                      : linkActions(result.match.path, result.match)
                    void showActions(event, entries.map((entry) => entry && 'run' in entry ? {
                      ...entry, run: () => { onClose(); return entry.run() }
                    } : entry))
                  }}
                  role="option"
                  aria-selected={index === active}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(result)}
                  onMouseMove={(event) => {
                    setActive(index)
                    if (replacing && result.kind === 'text') peek.hover(event, result.match)
                  }}
                  onMouseLeave={replacing ? peek.leave : undefined}
                >
                  {result.kind === 'file' ? (
                    <FileResult path={result.path} line={at?.line} />
                  ) : result.kind === 'folder' ? (
                    <FolderResult path={result.path} />
                  ) : replacing ? (
                    <>
                      <ReplaceResult match={result.match} />
                      <span className="quick-open-actions">
                        <IconButton
                          label={t('find.replace')}
                          title={`${t('find.replace')} (${showKeys(['Mod', 'Enter'], window.stemma.platform)})`}
                          disabled={busy}
                          onPress={() => replaceOne(result.match)}
                        >
                          <Replace size={14} />
                        </IconButton>
                        <IconButton
                          label={t('replace.skip')}
                          onPress={() => setSkipped((now) => new Set([...now, matchKey(result.match.path, result.match)]))}
                        >
                          <X size={14} />
                        </IconButton>
                      </span>
                    </>
                  ) : (
                    <TextResult match={result.match} />
                  )}
                </div>
              </div>
            )
          })}
          {problem !== null && <div className="quick-open-empty">{t('replace.badPattern', { message: problem })}</div>}
          {problem === null && text.tooSlow && <div className="quick-open-empty">{t('replace.tooSlow')}</div>}
          {results.length === 0 && !searching && problem === null && (
            <div className="quick-open-empty">
              {contents && needle.length < minimum ? t('quickOpen.typeMore') : t('quickOpen.noResults')}
            </div>
          )}
          {firstText !== -1 && text.truncated && !replacing && <div className="quick-open-empty">{t('quickOpen.more')}</div>}
        </div>
        {replacing && peek.shown && shownMatches.includes(peek.shown.id) && (
          <ReplacePreview
            key={matchKey(peek.shown.id.path, peek.shown.id)}
            match={peek.shown.id}
            anchor={peek.shown.anchor}
            onEnter={peek.keep}
            onLeave={peek.leave}
          />
        )}
      </div>
    </div>
  )
}

/** A small button in a row of results, pressed without taking the keyboard or choosing the row. */
function IconButton({
  label,
  title,
  disabled,
  onPress,
  children
}: {
  label: string
  title?: string
  disabled?: boolean
  onPress(): void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      className="quick-open-action"
      onContextMenu={(event) => {
        // The menu belongs to the search result, outside its action buttons.
        event.preventDefault()
        event.stopPropagation()
      }}
      aria-label={label}
      title={title ?? label}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        event.stopPropagation()
        onPress()
      }}
    >
      {children}
    </button>
  )
}

function FileResult({ path, line }: { path: string; line?: number }) {
  const name = baseName(path)
  return (
    <>
      <FileIcon name={name} />
      <span className="quick-open-name">{name}</span>
      <span className="quick-open-detail">{parentDir(path)}</span>
      {line !== undefined && <span className="quick-open-at-line">{t('quickOpen.atLine', { line: String(line) })}</span>}
    </>
  )
}

function FolderResult({ path }: { path: string }) {
  return (
    <>
      <FolderIcon />
      <span className="quick-open-name">{baseName(path)}</span>
      <span className="quick-open-detail">{parentDir(path)}</span>
    </>
  )
}

function TextResult({ match }: { match: TextMatch }) {
  const { preview, previewStart, length } = match
  const end = Math.min(previewStart + length, preview.length)
  return (
    <>
      <span className="quick-open-line">
        {preview.slice(0, previewStart)}
        <mark>{preview.slice(previewStart, end)}</mark>
        {preview.slice(end)}
      </span>
      <span className="quick-open-detail">{`${match.path}:${match.line}`}</span>
    </>
  )
}

/**
 * The folders listed before anything is typed: those of the files opened
 * lately, then the ones nearest the top of the open folder.
 */
function startingFolders(folders: readonly string[]): string[] {
  const present = new Set(folders)
  const shown = new Set<string>()
  for (const file of recentFiles()) {
    const dir = parentDir(file)
    if (present.has(dir)) shown.add(dir)
  }
  for (const dir of folders) shown.add(dir)
  return [...shown].slice(0, FILE_LIMIT)
}

/**
 * What the box lists before anything is typed: the files opened lately,
 * then, while there is room, notes (or files of the kind picked), rather
 * than the first files of the folder, which may be a heap of screenshots.
 */
function startingFiles(files: readonly string[], kind: SearchKind): string[] {
  const present = new Set(files)
  const recent = recentFiles().filter((path) => present.has(path))
  const shown = new Set(recent)
  const rest = files.filter((path) => !shown.has(path) && (kind !== 'all' || isOfKind(path, 'notes')))
  return [...recent, ...rest].slice(0, FILE_LIMIT)
}
