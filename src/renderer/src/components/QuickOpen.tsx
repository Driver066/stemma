import { useEffect, useMemo, useRef, useState } from 'react'
import type { TextMatch } from '../../../shared/api'
import { rankFiles } from '../../../shared/fileSearch'
import { baseName, parentDir } from '../../../shared/paths'
import type { RevealTarget } from '../editor/registry'
import { t, useLocale } from '../i18n'
import { FileIcon } from './FileIcon'

interface QuickOpenProps {
  onClose(): void
  onOpenFile(path: string, target?: RevealTarget): void
}

type Result = { kind: 'file'; path: string } | { kind: 'text'; match: TextMatch }

/** Text is searched this long after the last keystroke. */
const SEARCH_DELAY_MS = 180
/** Shorter queries would match nearly every line. */
const MIN_TEXT_QUERY = 2
const FILE_LIMIT = 12

/**
 * The search box that drops down from the title bar. It finds files by
 * name or path and lines of text inside files, and opens what is chosen.
 */
export function QuickOpen({ onClose, onOpenFile }: QuickOpenProps) {
  useLocale()
  const [query, setQuery] = useState('')
  const [files, setFiles] = useState<string[]>([])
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

  // Lines of text that contain the query.
  const needle = query.trim()
  useEffect(() => {
    if (needle.length < MIN_TEXT_QUERY) return
    let current = true
    const timer = setTimeout(() => {
      void window.stemma.fs.search(needle).then(
        (result) => {
          if (current) setText({ query: needle, ...result })
        },
        () => undefined
      )
    }, SEARCH_DELAY_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [needle])

  const results = useMemo((): Result[] => {
    const matched = rankFiles(files, query, FILE_LIMIT).map(
      (path): Result => ({ kind: 'file', path })
    )
    // Lines found for an earlier query are not shown under a different one.
    const lines =
      needle.length >= MIN_TEXT_QUERY && text.query === needle
        ? text.matches.map((match): Result => ({ kind: 'text', match }))
        : []
    return [...matched, ...lines]
  }, [files, query, needle, text])
  const searching = needle.length >= MIN_TEXT_QUERY && text.query !== needle

  useEffect(() => setActive(0), [query])
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active, results])

  const choose = (result: Result | undefined): void => {
    if (!result) return
    if (result.kind === 'file') onOpenFile(result.path)
    else {
      const { path, line, column, length } = result.match
      onOpenFile(path, { line, column, length })
    }
    onClose()
  }

  const firstText = results.findIndex((result) => result.kind === 'text')

  return (
    <div className="quick-open-layer" onMouseDown={onClose}>
      <div
        className="quick-open"
        role="dialog"
        aria-label={t('quickOpen.placeholder')}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <input
          className="quick-open-input"
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="quick-open-results"
          aria-activedescendant={results.length > 0 ? `quick-open-${active}` : undefined}
          aria-label={t('quickOpen.placeholder')}
          placeholder={t('quickOpen.placeholder')}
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
            }
          }}
        />
        <div className="quick-open-results" id="quick-open-results" role="listbox" ref={listRef}>
          {results.map((result, index) => (
            <div key={result.kind === 'file' ? `f:${result.path}` : `t:${result.match.path}:${result.match.line}`}>
              {index === 0 && result.kind === 'file' && (
                <div className="quick-open-heading">{t('quickOpen.files')}</div>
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
                ) : (
                  <TextResult match={result.match} />
                )}
              </div>
            </div>
          ))}
          {results.length === 0 && !searching && (
            <div className="quick-open-empty">{t('quickOpen.noResults')}</div>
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
