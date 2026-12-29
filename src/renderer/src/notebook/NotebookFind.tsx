import { isolateHistory } from '@codemirror/commands'
import { SearchQuery } from '@codemirror/search'
import { Text, type TransactionSpec } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { ArrowDown, ArrowUp, ChevronRight, X } from 'lucide-react'
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { KeyboardEvent, Ref, RefObject } from 'react'
import type { NotebookCell } from '../../../shared/notebook'
import type { EditingMode } from '../../../shared/settings'
import { recordEvent, recordKey } from '../exercises/facts'
import { t } from '../i18n'
import { findMatches, findRegions, nearest, replacement } from './find'
import type { FindAnchor, FindHit, FindRegion } from './find'
import { markHits } from './findHighlights'

export interface NotebookFindHandle {
  /** A menu command always addresses a specific cell, even if a notebook search is open. */
  open(id?: string): void
  keyDown(event: KeyboardEvent): void
}

interface Props {
  ref: Ref<NotebookFindHandle>
  container: RefObject<HTMLDivElement | null>
  views: Map<string, EditorView>
  cells: RefObject<NotebookCell[]>
  changes: { subscribe(listener: () => void): () => void }
  selected: string | null
  select(id: string): void
  mode: EditingMode
  readOnly: boolean
  replacePreview(cell: NotebookCell, spec: TransactionSpec): void
}

const options = [
  ['caseSensitive', 'Aa', 'find.matchCase'],
  ['wholeWord', 'ab', 'find.wholeWord'],
  ['regexp', '.*', 'find.regexp']
] as const

const empty: FindHit[] = []

/** Plain text responds immediately. Only user patterns need an interruptible worker. */
function useMatches(regions: FindRegion[], query: SearchQuery): { hits: FindHit[]; pending?: boolean; failed?: boolean } {
  const [result, setResult] = useState<{ regions: FindRegion[]; query: SearchQuery; hits: FindHit[]; failed?: boolean }>()
  useEffect(() => {
    if (!query.regexp || !query.valid || !regions.length) {
      setResult(undefined)
      return
    }
    const worker = new Worker(new URL('./findWorker.ts', import.meta.url), { type: 'module' })
    const stop = (): void => {
      clearTimeout(timer)
      worker.terminate()
    }
    const fail = (): void => {
      stop()
      setResult({ regions, query, hits: empty, failed: true })
    }
    const timer = setTimeout(fail, 2000)
    worker.onerror = fail
    worker.onmessage = (event: MessageEvent<FindHit[]>) => {
      stop()
      setResult({ regions, query, hits: event.data })
    }
    worker.postMessage({ regions, query })
    return stop
  }, [regions, query])
  const plain = useMemo(() => query.regexp ? empty : findMatches(regions, query), [query, regions])
  if (!query.regexp || !query.valid || !regions.length) return { hits: plain }
  if (result?.regions === regions && result.query === query) return result
  return { hits: empty, pending: true }
}

function position(hit: FindHit): FindAnchor {
  return { cell: hit.region.cell, output: hit.region.output, from: hit.from }
}

/** The status bar can still describe the caret in another editor while finding. */
function MatchPlace({ hit, cells }: { hit: FindHit; cells: NotebookCell[] }) {
  const { region } = hit
  const source = useMemo(() => region.output < 0 ? Text.of(region.text.split('\n')) : null, [region])
  const index = cells.findIndex((cell) => cell.id === region.cell)
  if (index < 0) return null
  const cell = String(index + 1)
  return (
    <span className="nb-find-place" aria-live="polite">
      {source ? t('notebook.matchSource', { cell, line: String(source.lineAt(hit.from).number) })
        : t('notebook.matchOutput', { cell, output: String(region.output + 1) })}
    </span>
  )
}

function Snippet({ hit }: { hit: FindHit }) {
  const { region: { text }, from, to } = hit
  return (
    <code className="nb-find-snippet">
      {text.slice(Math.max(0, from - 22), from)}
      <mark>{text.slice(from, Math.min(to, from + 60))}</mark>
      {text.slice(to, to + 22)}
    </code>
  )
}

export function NotebookFind({ ref, container, cells, changes, views, selected, select, mode, readOnly, replacePreview }: Props) {
  const bar = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const origin = useRef<{ cell: string; element: HTMLElement | null } | null>(null)
  const destination = useRef<FindHit | null>(null)
  const [open, setOpen] = useState(false)
  const [all, setAll] = useState(false)
  const [outputs, setOutputs] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [search, setSearch] = useState('')
  const [replace, setReplace] = useState('')
  const [flags, setFlags] = useState({ caseSensitive: false, wholeWord: false, regexp: false })
  const [anchor, setAnchor] = useState<FindAnchor>({ cell: '', output: -1, from: 0 })
  const [hidden, setHidden] = useState(false)
  const [, refresh] = useReducer((n) => n + 1, 0)
  // Typing updates the in-memory cells, without rerendering the notebook.
  useEffect(() => open ? changes.subscribe(refresh) : undefined, [changes, open])
  const list = cells.current
  const current = selected ?? list[0]?.id ?? ''
  const scope = all ? null : current
  const query = useMemo(() => new SearchQuery({ search, ...flags }), [search, flags])
  const regions = useMemo(() => open && query.valid ? findRegions(list, scope, outputs) : [], [list, scope, outputs, open, query.valid])
  const result = useMatches(regions, query)
  const { hits } = result
  const index = useMemo(() => nearest(hits, regions, anchor), [hits, regions, anchor])
  const active = hits[index]
  const writable = !readOnly && !all && !outputs && !!current

  const focus = (): void => {
    input.current?.focus()
    input.current?.select()
  }
  useLayoutEffect(() => {
    if (open) focus()
  }, [open])
  useLayoutEffect(() => {
    if (open && document.activeElement?.classList.contains('mode-button')) input.current?.focus({ preventScroll: true })
  }, [mode, open])
  useLayoutEffect(() => {
    if (!open || !active || !container.current) return
    const reveal = !!bar.current?.contains(document.activeElement)
    if (reveal) {
      destination.current = active
      if (current !== active.region.cell) select(active.region.cell)
      if (active.region.output >= 0) recordEvent('notebook-find-output')
    }
    return markHits(container.current, views, hits, active, reveal, setHidden)
  }, [active, hits, mode, open, container, views])

  const close = (): void => {
    setOpen(false)
    // An incomplete pattern or a query without matches must never select an old hit.
    const hit = destination.current === active ? active : null
    const previous = origin.current
    origin.current = null
    destination.current = null
    if (!hit && previous?.element?.isConnected) {
      previous.element.focus({ preventScroll: current === previous.cell })
      return
    }
    // Moving to another result can unmount the Markdown editor we started from.
    const id = hit?.region.cell ?? previous?.cell ?? current
    const view = views.get(id)
    if (hit && hit.region.output < 0 && view && view.state.doc.toString() === hit.region.text) {
      view.dispatch({ selection: { anchor: hit.from, head: hit.to }, userEvent: 'select.search' })
      view.focus()
      return
    }
    // Rendered Markdown stays rendered. Output matches never enter the code editor.
    const cell = container.current?.querySelector<HTMLElement>(':scope > .nb-cell[data-cell="' + CSS.escape(id) + '"]')
    ;(cell ?? container.current)?.focus({ preventScroll: !!hit || current === id })
  }

  const step = (previous: boolean): void => {
    if (!hits.length) return
    const next = hits[(index + (previous ? hits.length - 1 : 1)) % hits.length]
    setAnchor(position(next))
    input.current?.focus()
  }

  const show = (target?: string): void => {
    const id = target ?? current
    if (target && !cells.current.some((cell) => cell.id === id)) return
    if (target && target !== current) select(id)
    if (open) {
      if (target) {
        setAll(false)
        setAnchor({ cell: id, output: -1, from: 0 })
      }
      return focus()
    }
    const focused = document.activeElement
    origin.current = {
      cell: id,
      element: focused instanceof HTMLElement && focused.closest<HTMLElement>('.nb-cell')?.dataset.cell === id &&
        container.current?.contains(focused) ? focused : null
    }
    destination.current = null
    const view = views.get(id)
    const range = view?.hasFocus ? view.state.selection.main : null
    const text = view && range && !range.empty ? view.state.sliceDoc(range.from, range.to) : ''
    setAnchor({ cell: id, output: -1, from: range?.from ?? 0 })
    setSearch(text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n'))
    setFlags({ caseSensitive: false, wholeWord: false, regexp: false })
    setAll(false)
    setExpanded(false)
    setOutputs(false)
    setReplace('')
    setOpen(true)
  }

  useImperativeHandle(ref, () => ({
    open: (id) => show(id ?? current),
    keyDown(event) {
      if (event.nativeEvent.isComposing || event.keyCode === 229 || event.altKey) return
      const mod = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      const next = (mod && key === 'g') || (!mod && key === 'f3')
      if ((mod && key === 'f' && !event.shiftKey) || (!open && next)) {
        event.preventDefault()
        event.stopPropagation()
        recordKey('find')
        show()
      } else if (open && next) {
        event.preventDefault()
        event.stopPropagation()
        step(event.shiftKey)
      }
    }
  }))

  if (!open) return null
  const changeScope = (whole: boolean, include: boolean): void => {
    if (active) {
      select(active.region.cell)
      setAnchor(!include && active.region.output >= 0 ? { cell: active.region.cell, output: -1, from: 0 } : position(active))
    }
    setAll(whole)
    setOutputs(include)
    input.current?.focus()
  }
  const apply = (every: boolean): void => {
    if (!writable || !active || active.region.cell !== current || active.region.output !== -1) return
    const cell = cells.current.find((cell) => cell.id === current)
    if (!cell || cell.source.replace(/\r\n?/g, '\n') !== active.region.text) return
    const changes = (every ? hits : [active]).map((hit) => ({ from: hit.from, to: hit.to, insert: replacement(hit, replace) }))
    const spec = { changes, annotations: isolateHistory.of('full'), userEvent: 'input.replace' }
    const view = views.get(current)
    if (view) {
      if (view.state.readOnly || view.state.doc.toString() !== active.region.text) return
      view.dispatch(spec)
    } else if (cell.cell_type === 'markdown') {
      replacePreview(cell, spec)
    }
    setAnchor({ cell: current, output: -1, from: every ? 0 : active.from + changes[0].insert.length })
    refresh()
  }
  const keyDown = (event: KeyboardEvent): void => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
    } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      event.preventDefault()
      event.stopPropagation()
      if (event.target === input.current) step(event.shiftKey)
      else if (event.target.type === 'text') apply(false)
    }
  }
  const label = t(all ? 'notebook.findInNotebook' : 'notebook.findInCell')
  const count = result.pending ? '…' : hits.length ? (index + 1) + '/' + hits.length : t('find.noResults')
  return (
    <div className="find-bar nb-find" role="search" ref={bar} onKeyDown={keyDown}>
      {writable && (
        <button type="button" className="find-button find-expand" aria-expanded={expanded}
          aria-label={t('find.toggleReplace')} title={t('find.toggleReplace')} onClick={() => setExpanded(!expanded)}>
          <ChevronRight size={15} />
        </button>
      )}
      <div className="find-rows">
        <div className="find-row">
          <div className="find-field">
            <input ref={input} className="find-input" aria-label={label} placeholder={label} spellCheck={false}
              aria-invalid={(!!search && !query.valid) || undefined} value={search} onChange={(event) => setSearch(event.target.value)} />
            {options.map(([key, text, name]) => (
              <button type="button" className={key === 'wholeWord' ? 'find-toggle find-toggle-word' : 'find-toggle'}
                key={key} aria-label={t(name)} title={t(name)} aria-pressed={flags[key]}
                onClick={() => { setFlags({ ...flags, [key]: !flags[key] }); input.current?.focus() }}>
                {text}
              </button>
            ))}
          </div>
          <div className="nb-find-navigation">
            <span className="find-count" role="status" data-empty={(!!search && !hits.length && !result.pending) || undefined}>
              {search ? count : ''}
            </span>
            <button type="button" className="find-button" aria-label={t('find.previous')} title={t('find.previous')} onClick={() => step(true)}>
              <ArrowUp size={15} />
            </button>
            <button type="button" className="find-button" aria-label={t('find.next')} title={t('find.next')} onClick={() => step(false)}>
              <ArrowDown size={15} />
            </button>
          </div>
          <div className="nb-find-scope">
            <button type="button" className="find-toggle" aria-pressed={!all} onClick={() => changeScope(false, outputs)}>{t('notebook.findCell')}</button>
            <button type="button" className="find-toggle" aria-pressed={all} onClick={() => changeScope(true, outputs)}>{t('notebook.findAll')}</button>
          </div>
          <label><input type="checkbox" checked={outputs} onChange={(event) => changeScope(all, event.target.checked)} />{t('notebook.findOutputs')}</label>
          {active && <MatchPlace hit={active} cells={list} />}
        </div>
        {writable && expanded && (
          <div className="find-row">
            <div className="find-field">
              <input className="find-input" aria-label={t('find.replacePlaceholder')} placeholder={t('find.replacePlaceholder')}
                spellCheck={false} value={replace} onChange={(event) => setReplace(event.target.value)} />
            </div>
            <button type="button" className="find-text-button" disabled={!active} onClick={() => apply(false)}>{t('find.replace')}</button>
            <button type="button" className="find-text-button" disabled={!active} onClick={() => apply(true)}>{t('find.replaceAll')}</button>
          </div>
        )}
        {active && hidden && <Snippet hit={active} />}
        {result.failed && <span role="alert">{t('replace.tooSlow')}</span>}
      </div>
      <button type="button" className="find-button" aria-label={t('find.close')} title={t('find.close')} onClick={close}>
        <X size={15} />
      </button>
    </div>
  )
}
