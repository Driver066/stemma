import { showActions } from '../actions'
import { ArrowRight, FileCode2, FileSearch, Pin, SearchX, SquareFunction } from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import type { FileFunctions } from '../../../shared/api'
import { functionPreview, matchesFunction } from '../../../shared/docstrings'
import { functionSourceOf, functionsOf } from '../../../shared/functions'
import type { FunctionEntry } from '../../../shared/functions'
import { baseName } from '../../../shared/paths'
import { searchTerms, termRanges } from '../../../shared/searchTerms'
import { documentText, editorViewAt, subscribeStatus } from '../editor/registry'
import type { RevealTarget } from '../editor/registry'
import { recordEvent } from '../exercises/facts'
import { useFolderFunctions } from '../functions'
import { useFunctionPin, useSavedFunctions } from '../functions/pin'
import { PanelEmpty, PanelHeader } from '../panels/PanelHeader'
import { t, useLocale } from '../i18n'
import { DocBody } from './DocBody'
import { FunctionFilePicker } from './FunctionFilePicker'

/**
 * The function list in the sidebar: the functions of the current file,
 * a pinned file or the whole folder, found by name, signature or documentation, each
 * with a card made from its docstring. Choosing one goes to its definition.
 */

interface FunctionPanelProps {
  /** Whether the panel is showing; the folder is only read while it is. */
  active: boolean
  activePath: string | null
  onOpenFile(path: string, target: RevealTarget): void
}

type Scope = 'file' | 'folder'

const SCOPE_KEY = 'stemma.functionScope'

/** How many results are shown at once; typing more narrows them. */
const MAX_RESULTS = 200

interface Result {
  key: string
  path: string
  entry: FunctionEntry
}

/** The functions of the open document, read again a moment after it changes. */
function useLiveFunctions(path: string | null, active: boolean): FileFunctions | null {
  const [live, setLive] = useState<FileFunctions | null>(null)
  useEffect(() => {
    setLive(null)
    if (!active || path === null || functionSourceOf(path) === null) return
    let text: string | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const read = (): void => {
      const now = documentText(path)
      if (now === text) return
      text = now
      setLive(now === null ? null : { path, functions: functionsOf(path, now) })
    }
    read()
    const unsubscribe = subscribeStatus(() => {
      clearTimeout(timer)
      timer = setTimeout(read, 300)
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [path, active])
  return live?.path === path ? live : null
}

/** Results whose name matches come first: exactly, then from its start, then anywhere. */
function rank(entry: FunctionEntry, terms: readonly string[]): number {
  if (terms.length !== 1) return 0
  const [word] = terms
  const name = entry.name.toLowerCase()
  if (name === word || entry.qualifiedName.toLowerCase() === word) return 0
  if (name.startsWith(word)) return 1
  if (entry.qualifiedName.toLowerCase().includes(word)) return 2
  return 3
}

function marked(text: string, terms: readonly string[]) {
  if (!terms.length) return text
  const parts = []
  let offset = 0
  for (const [from, to] of termRanges(text, terms)) {
    if (to <= offset) continue
    if (from > offset) parts.push(text.slice(offset, from))
    parts.push(<mark key={to}>{text.slice(Math.max(offset, from), to)}</mark>)
    offset = to
  }
  parts.push(text.slice(offset))
  return parts
}

export function FunctionPanel({ active, activePath, onOpenFile }: FunctionPanelProps) {
  useLocale()
  const [query, setQuery] = useState('')
  const [preferredScope, setPreferredScope] = useState<Scope>(() => (localStorage.getItem(SCOPE_KEY) === 'file' ? 'file' : 'folder'))
  const { pinned, setPinned } = useFunctionPin()
  const [choosing, setChoosing] = useState(false)
  const scope = pinned === null ? preferredScope : 'file'
  const path = pinned ?? activePath
  const [selected, setSelected] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const deferredQuery = useDeferredValue(query)
  const terms = useMemo(() => searchTerms(deferredQuery), [deferredQuery])
  const folder = useFolderFunctions(active && scope === 'folder')
  const live = useLiveFunctions(path, active)
  const saved = useSavedFunctions(active && !live ? pinned : null)
  const file = live ?? (saved && 'functions' in saved ? saved : null)

  const sources: readonly FileFunctions[] = useMemo(() => {
    if (scope === 'file') return file ? [file] : []
    // The open document as it is in its editor, rather than as last saved.
    if (!live) return folder.files
    const others = folder.files.filter((file) => file.path !== live.path)
    return live.functions.length > 0 ? [...others, live] : others
  }, [scope, file, live, folder.files])

  const results = useMemo(() => {
    const found: (Result & { rank: number; order: number })[] = []
    for (const file of sources) {
      for (const entry of file.functions) {
        if (!matchesFunction(entry, file.path, terms)) continue
        found.push({
          key: `${file.path}\u0000${entry.cell ?? ''}\u0000${entry.line}\u0000${entry.qualifiedName}\u0000${entry.signature}`,
          path: file.path,
          entry,
          rank: rank(entry, terms),
          order: found.length
        })
      }
    }
    return found.sort((a, b) => a.rank - b.rank || a.order - b.order)
  }, [sources, terms])
  const shown = results.slice(0, MAX_RESULTS)

  // Keep the selected result in view while moving with the keyboard.
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  const go = (result: Result): void => {
    onOpenFile(result.path, { line: result.entry.line, ...(result.entry.cell !== undefined ? { cell: result.entry.cell } : {}) })
  }

  const move = (step: 1 | -1): void => {
    if (shown.length === 0) return
    const at = shown.findIndex((result) => result.key === selected)
    const next = at === -1 ? (step === 1 ? 0 : shown.length - 1) : Math.min(shown.length - 1, Math.max(0, at + step))
    setSelected(shown[next].key)
  }

  const changeScope = (next: Scope): void => {
    setPinned(null)
    setPreferredScope(next)
    localStorage.setItem(SCOPE_KEY, next)
  }

  const pin = (file: string): void => {
    setPinned(file)
    setChoosing(false)
    recordEvent('functions:pin')
  }

  if (choosing) return <FunctionFilePicker onPick={pin} onCancel={() => setChoosing(false)} />

  let empty: string | null = null
  let emptyIcon = SquareFunction
  if (shown.length === 0) {
    if (scope === 'file' && (path === null || functionSourceOf(path) === null)) {
      empty = t('functions.noCodeFile')
      emptyIcon = FileCode2
    } else if (pinned && saved && 'error' in saved) empty = t('functions.readError', { file: pinned })
    else if (pinned && !file) empty = t('functions.readingFile')
    else if (scope === 'folder' && !folder.loaded) empty = t('functions.reading')
    else if (query.trim() !== '') {
      empty = t('functions.noMatch')
      emptyIcon = SearchX
    } else empty = scope === 'file' ? t('functions.noneInFile') : t('functions.noneInFolder')
  }

  let lastPath: string | null = null
  return (
    <section className="function-panel" aria-label={t('functions.title')}>
      <PanelHeader
        title={t('functions.title')}
        help={t('functions.help')}
        detail={pinned && <span className="outline-pinned-name" title={pinned}>{baseName(pinned)}</span>}
      >
        <span className="links-tools">
          <button
            type="button"
            className="outline-pin"
            aria-label={t('functions.pickFile')}
            title={t('functions.pickFile')}
            onClick={() => setChoosing(true)}
          >
            <FileSearch size={14} />
          </button>
          <button
            type="button"
            className="outline-pin"
            aria-pressed={pinned !== null}
            aria-label={pinned ? t('functions.unpin') : t('functions.pin')}
            title={pinned ? t('outline.pinnedTo', { name: pinned }) + '\n' + t('functions.unpin') : t('functions.pin')}
            disabled={!pinned && (!activePath || functionSourceOf(activePath) === null)}
            onClick={() => {
              if (pinned) setPinned(null)
              else if (activePath) pin(activePath)
            }}
          >
            <Pin size={13} className={pinned ? 'icon-filled' : undefined} />
          </button>
        </span>
      </PanelHeader>
      <div className="formula-controls">
        <input
          type="search"
          className="formula-search"
          placeholder={t('functions.search')}
          aria-label={t('functions.search')}
          aria-controls="function-results"
          value={query}
          spellCheck={false}
          onChange={(event) => {
            setQuery(event.target.value)
            setSelected(null)
          }}
          onKeyDown={(event) => {
            // Keys that pick a candidate in an input method are its own.
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              move(event.key === 'ArrowDown' ? 1 : -1)
            } else if (event.key === 'Enter') {
              event.preventDefault()
              const result = shown.find((candidate) => candidate.key === selected) ?? shown[0]
              if (!result) return
              if (event.shiftKey) {
                setSelected(result.key)
                setOpen(open === result.key ? null : result.key)
              } else go(result)
            } else if (event.key === 'Escape' && query !== '') {
              event.preventDefault()
              setQuery('')
            }
          }}
        />
        <select
          className="formula-scope"
          aria-label={t('functions.scope')}
          value={pinned ? 'pinned' : scope}
          onChange={(event) => changeScope(event.target.value === 'file' ? 'file' : 'folder')}
        >
          {pinned && <option value="pinned">{t('outline.pinnedTo', { name: baseName(pinned) })}</option>}
          <option value="folder">{t('functions.scope.folder')}</option>
          <option value="file">{t('functions.scope.file')}</option>
        </select>
      </div>
      <ul id="function-results" ref={listRef} className="formula-results" role="listbox" aria-label={t('functions.results')}>
        {shown.map((result) => {
          const { entry, path } = result
          const expanded = open === result.key
          // In the folder, each file's functions follow its name, unless the search mixed them.
          const heading = scope === 'folder' && !terms.length && path !== lastPath
          lastPath = path
          // A name repeated in an example needn't displace the summary.
          const summary = functionPreview(entry.doc, terms.filter((term) => !entry.qualifiedName.toLowerCase().includes(term)))
          const file = baseName(path)
          const inPath = terms.filter((term) => path.toLowerCase().includes(term))
          const showFile = terms.length > 0 && (scope === 'folder' || inPath.length > 0)
          const label = inPath.some((term) => !file.toLowerCase().includes(term)) ? path : file
          return [
            heading && (
              <li key={`${path}\u0000heading`} className="function-file" role="presentation" title={path}>
                {path}
              </li>
            ),
            <li
              key={result.key}
              role="option"
              aria-selected={selected === result.key}
              aria-expanded={expanded}
              className="formula-item function-item"
              data-function={entry.qualifiedName}
              onContextMenu={(event) => {
                const view = activePath ? editorViewAt(activePath) : undefined
                void showActions(event, [
                  { label: t('functions.goTo'), run: () => go(result) },
                  { label: t('ctx.signature'), run: () => navigator.clipboard.writeText(entry.signature) },
                  { label: t('ctx.documentation'), run: () => { setOpen(result.key); setSelected(result.key) } },
                  { label: t('ctx.call'), enabled: !!view, run: () => {
                    if (!view) return
                    const call = (entry.isConstructor ? 'new ' + entry.qualifiedName.split('.').slice(0, -1).join('.') : entry.qualifiedName) + '()'
                    const { from, to } = view.state.selection.main
                    view.dispatch({ changes: { from, to, insert: call }, selection: { anchor: from + call.length - 1 }, userEvent: 'input' })
                    view.focus()
                  } }
                ])
              }}
              onClick={() => {
                setSelected(result.key)
                setOpen(expanded ? null : result.key)
              }}
              onDoubleClick={() => go(result)}
            >
              <div className="formula-item-head">
                <span className="formula-name function-name">{marked(entry.qualifiedName, terms)}</span>
                <button
                  type="button"
                  className="icon-button formula-insert"
                  title={t('functions.goTo')}
                  aria-label={`${t('functions.goTo')}: ${entry.qualifiedName}`}
                  onClick={(event) => {
                    event.stopPropagation()
                    go(result)
                  }}
                >
                  <ArrowRight size={14} />
                </button>
              </div>
              <div className="function-signature">{marked(entry.signature, terms)}</div>
              {(summary || showFile) && (
                <div className="formula-meta">
                  {summary && <span className="function-summary">{marked(summary, terms)}</span>}
                  {showFile && <span className="function-path">{marked(label, terms)}</span>}
                </div>
              )}
              {expanded && <FunctionCard entry={entry} path={path} onGo={() => go(result)} />}
            </li>
          ]
        })}
        {empty !== null && <li role="presentation"><PanelEmpty icon={emptyIcon}>{empty}</PanelEmpty></li>}
        {results.length > shown.length && (
          <li className="tree-note">{t('functions.more', { count: String(results.length - shown.length) })}</li>
        )}
      </ul>
    </section>
  )
}

/** The usage card of a function: its signature and the parts of its docstring. */
function FunctionCard({ entry, path, onGo }: { entry: FunctionEntry; path: string; onGo(): void }) {
  const where = entry.cell !== undefined ? t('functions.whereCell', { file: path, cell: String(entry.cell + 1), line: String(entry.line) }) : `${path}:${entry.line}`
  return (
    <div className="formula-details function-card" onClick={(event) => event.stopPropagation()}>
      <pre className="function-card-signature">{entry.signature}</pre>
      <DocBody doc={entry.doc} path={path} />
      <button type="button" className="formula-source" onClick={onGo} title={where}>
        {t('functions.goToWhere', { where })}
      </button>
    </div>
  )
}
