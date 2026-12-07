import { useEffect, useMemo, useRef, useState } from 'react'
import type { TextMatch } from '../../../shared/api'
import { SEARCH_KINDS, isExcluded, isOfKind, rankFiles } from '../../../shared/fileSearch'
import type { SearchKind } from '../../../shared/fileSearch'
import { baseName, parentDir } from '../../../shared/paths'
import type { RevealTarget } from '../editor/registry'
import { t, useLocale } from '../i18n'
import { vaultConfig } from '../links/obsidianConfig'
import { recentFiles } from '../links/recentFiles'
import { useSettings } from '../settings'
import { revealInTree } from '../fileOps'
import { FileIcon, FolderIcon } from './FileIcon'

interface QuickOpenProps {
  onClose(): void
  onOpenFile(path: string, target?: RevealTarget): void
  /** Opens the settings where folders are left out of search. */
  onOpenSettings?(): void
  /** Searches only the text of the files, not their names. */
  contents?: boolean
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
export function QuickOpen({ onClose, onOpenFile, onOpenSettings, contents = false }: QuickOpenProps) {
  useLocale()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>(lastKind)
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
  const [text, setText] = useState<{ query: string; matches: TextMatch[]; truncated: boolean }>({
    query: '',
    matches: [],
    truncated: false
  })
  const [active, setActive] = useState(0)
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

  // Lines of text that contain the query.
  const needle = query.trim()
  useEffect(() => {
    if (needle.length < MIN_TEXT_QUERY || folderMode) return
    let current = true
    const timer = setTimeout(() => {
      void window.stemma.fs.search(needle, { exclude: excludeKey.split('\n'), kind }).then(
        (result) => {
          if (current) setText({ query: `${kind}\n${excludeKey}\n${needle}`, ...result })
        },
        () => undefined
      )
    }, SEARCH_DELAY_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [needle, kind, excludeKey, folderMode])
  const textKey = `${kind}\n${excludeKey}\n${needle}`

  const results = useMemo((): Result[] => {
    if (folderMode) {
      const found = needle === '' ? startingFolders(folders) : rankFiles(folders, query, FILE_LIMIT)
      return found.map((path): Result => ({ kind: 'folder', path }))
    }
    const named = contents ? [] : needle === '' ? startingFiles(files, kind) : rankFiles(files, query, FILE_LIMIT)
    const matched = named.map((path): Result => ({ kind: 'file', path }))
    // Lines found for an earlier query are not shown under a different one.
    const lines =
      needle.length >= MIN_TEXT_QUERY && text.query === textKey
        ? text.matches.map((match): Result => ({ kind: 'text', match }))
        : []
    return [...matched, ...lines]
  }, [files, folders, folderMode, kind, query, needle, text, textKey, contents])
  const searching = !folderMode && needle.length >= MIN_TEXT_QUERY && text.query !== textKey

  useEffect(() => setActive(0), [query, filter])
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active, results])

  const choose = (result: Result | undefined): void => {
    if (!result) return
    if (result.kind === 'file') onOpenFile(result.path)
    else if (result.kind === 'folder') revealInTree(result.path, 'dir')
    else {
      const { path, line, column, length } = result.match
      onOpenFile(path, { line, column, length })
    }
    onClose()
  }

  const firstText = results.findIndex((result) => result.kind === 'text')
  const placeholder = t(contents ? 'quickOpen.contentsPlaceholder' : folderMode ? 'quickOpen.foldersPlaceholder' : 'quickOpen.placeholder')

  return (
    <div className="quick-open-layer" onMouseDown={onClose}>
      <div
        className="quick-open"
        role="dialog"
        aria-label={placeholder}
        data-contents={contents || undefined}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <input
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
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            // Keys that belong to an input method's candidate list are not ours.
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'Escape') {
              event.preventDefault()
              onClose()
            } else if (event.key === 'ArrowDown') {
              event.preventDefault()
              setActive((index) => Math.min(index + 1, results.length - 1))
            } else if (event.key === 'ArrowUp') {
              event.preventDefault()
              setActive((index) => Math.max(index - 1, 0))
            } else if (event.key === 'Enter') {
              event.preventDefault()
              choose(results[active])
            } else if (event.key === 'Tab') {
              // Tab and Shift+Tab step through the kinds of file.
              event.preventDefault()
              const shown = contents ? SEARCH_KINDS : FILTERS
              const at = shown.indexOf(filter)
              const step = event.shiftKey ? shown.length - 1 : 1
              setKind(shown[(at + step) % shown.length])
            }
          }}
        />
        <div className="quick-open-filters">
          <div className="quick-open-kinds" role="radiogroup" aria-label={t('quickOpen.placeholder')}>
            {(contents ? SEARCH_KINDS : FILTERS).map((name) => (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={filter === name}
                className="quick-open-kind"
                data-kind={name}
                // Pressed without taking the keyboard from the search field.
                onMouseDown={(event) => {
                  event.preventDefault()
                  setKind(name)
                }}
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
                onMouseDown={(event) => {
                  event.preventDefault()
                  onClose()
                  onOpenSettings()
                }}
              >
                {t('quickOpen.excludeSettings')}
              </button>
            )}
          </span>
        </div>
        <div className="quick-open-results" id="quick-open-results" role="listbox" ref={listRef}>
          {results.map((result, index) => (
            <div key={result.kind === 'text' ? `t:${result.match.path}:${result.match.line}` : `${result.kind}:${result.path}`}>
              {index === 0 && result.kind === 'folder' && <div className="quick-open-heading">{t('quickOpen.folders')}</div>}
              {index === 0 && result.kind === 'file' && (
                <div className="quick-open-heading">{needle === '' && recentFiles().includes(result.path) ? t('quickOpen.recent') : t('quickOpen.files')}</div>
              )}
              {index === firstText && (
                <div className="quick-open-heading">{t('quickOpen.text')}</div>
              )}
              <div
                id={`quick-open-${index}`}
                className="quick-open-item"
                role="option"
                aria-selected={index === active}
                // Chosen on press, before the input loses focus and closes the box.
                onMouseDown={(event) => {
                  event.preventDefault()
                  choose(result)
                }}
                onMouseMove={() => setActive(index)}
              >
                {result.kind === 'file' ? (
                  <FileResult path={result.path} />
                ) : result.kind === 'folder' ? (
                  <FolderResult path={result.path} />
                ) : (
                  <TextResult match={result.match} />
                )}
              </div>
            </div>
          ))}
          {results.length === 0 && !searching && (
            <div className="quick-open-empty">
              {contents && needle.length < MIN_TEXT_QUERY ? t('quickOpen.typeMore') : t('quickOpen.noResults')}
            </div>
          )}
          {firstText !== -1 && text.truncated && (
            <div className="quick-open-empty">{t('quickOpen.more')}</div>
          )}
        </div>
      </div>
    </div>
  )
}

function FileResult({ path }: { path: string }) {
  const name = baseName(path)
  return (
    <>
      <FileIcon name={name} />
      <span className="quick-open-name">{name}</span>
      <span className="quick-open-detail">{parentDir(path)}</span>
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
      <span className="quick-open-detail">
        {match.path}:{match.line}
      </span>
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
