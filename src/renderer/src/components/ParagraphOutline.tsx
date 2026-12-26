import { isolateHistory } from '@codemirror/commands'
import { ArrowDown, ArrowUp, GripVertical, ListRestart, Pencil, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { editDocumentInPlace, focusedEditorAt, subscribeStatus } from '../editor/registry'
import { moveTo, orderIssue, paragraphEdits, paragraphsOf, stepOrder } from '../editor/paragraphs'
import type { OrderIssue, Paragraph } from '../editor/paragraphs'
import { t } from '../i18n'
import { recordEvent } from '../exercises/facts'
import { paragraphLabel } from './ParagraphLabel'

type Summary = { text: string; index: number; key: string; size: number }
type Outline = { source: string; rows: Paragraph[]; custom: Map<number, string> }

function load(key: string): Summary[] {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(entries) ? entries.filter((s) => typeof s?.text === 'string' && typeof s.key === 'string') : []
  } catch {
    return []
  }
}

export function ParagraphOutline({ path, active, jump }: { path: string; active: boolean; jump(line: number): void }) {
  const [outline, setOutline] = useState<Outline | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [sorting, setSorting] = useState<Outline | null>(null)
  const [error, setError] = useState(false)
  const storage = useRef('')
  const save = (rows: Paragraph[], custom: Map<number, string>): void => {
    const entries = Array.from(custom, ([index, text]) => ({ index, text, key: rows[index].key, size: rows.length }))
    try {
      if (entries.length) localStorage.setItem(storage.current, JSON.stringify(entries))
      else localStorage.removeItem(storage.current)
      setError(false)
    } catch {
      setError(true)
    }
  }
  useEffect(() => {
    if (!active) return
    let live = true
    let timer: ReturnType<typeof setTimeout>
    let previous: string | null = null
    const read = (): void => {
      const state = focusedEditorAt(path)?.state?.()
      if (!state || !storage.current || !live) return
      const source = state.doc.toString()
      if (source === previous) return
      previous = source
      const rows = paragraphsOf(state)
      const custom = new Map<number, string>()
      const keys = new Map(rows.map((row, index) => [row.key, index]))
      // Prefer the exact paragraph, including after a move or Undo. If the
      // paragraph itself was edited, keep its annotation at the same slot.
      const entries = load(storage.current)
      for (const entry of entries) {
        const index = keys.get(entry.key)
        if (index !== undefined) custom.set(index, entry.text)
      }
      for (const entry of entries) {
        if (!keys.has(entry.key) && rows.length === entry.size && rows[entry.index] && !custom.has(entry.index)) {
          custom.set(entry.index, entry.text)
        }
      }
      const moved = entries.some((entry) => keys.get(entry.key) !== entry.index || rows.length !== entry.size)
      if (moved && custom.size === entries.length) save(rows, custom)
      setOutline({ source, rows, custom })
      setEditing(null)
    }
    void window.stemma.workspace.current().then((workspace) => {
      if (!live || !workspace) return
      storage.current = 'stemma.paragraphs.' + JSON.stringify([workspace.root, path])
      read()
    })
    const off = subscribeStatus(() => {
      clearTimeout(timer)
      timer = setTimeout(read, 150)
    })
    return () => {
      live = false
      clearTimeout(timer)
      off()
    }
  }, [active, path])

  if (!outline) return null
  const { rows, custom } = outline
  const update = (index: number, value: string): void => {
    const next = new Map(custom)
    if (value.trim()) next.set(index, value.trim())
    else next.delete(index)
    save(rows, next)
    setEditing(null)
    setOutline({ ...outline, custom: next })
  }
  return (
    <>
      <button className="paragraph-start" type="button" disabled={rows.length < 2}
        onClick={() => setSorting(outline)}>
        <ListRestart size={14} />{t('paragraphs.reorder')}
      </button>
      {error && <p role="alert">{t('paragraphs.storage')}</p>}
      {!rows.length && <p className="outline-empty muted">{t('paragraphs.empty')}</p>}
      {rows.map((row, index) => (
        <div className="paragraph-row" key={row.key} data-heading={row.info.kind === 'heading'}>
          <span className="paragraph-number">{index + 1}</span>
          {editing === index ? (
            <form onSubmit={(e) => { e.preventDefault(); update(index, draft) }}>
              <input autoFocus aria-label={t('paragraphs.edit')} value={draft} placeholder={row.summary}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return
                  if (e.key === 'Escape') { e.stopPropagation(); setEditing(null) }
                }} />
              <span className="muted">{t('paragraphs.local')}</span>
              <div className="paragraph-edit-actions">
                <button type="submit">{t('doc.apply')}</button>
                <button type="button" onClick={() => setEditing(null)}>{t('dialog.cancel')}</button>
                {custom.has(index) && <button type="button" title={t('paragraphs.reset')} aria-label={t('paragraphs.reset')}
                  onClick={() => update(index, '')}><RotateCcw size={14} /></button>}
              </div>
            </form>
          ) : (
            <>
              <button type="button" className="paragraph-label" {...paragraphLabel(row, custom.get(index), index + 1)}
                onClick={() => {
                  if (row.info.kind === 'table') recordEvent('outline:paragraph-table')
                  jump(row.line)
                }} />
              <button type="button" className="paragraph-pencil" title={t('paragraphs.edit')} aria-label={t('paragraphs.edit')}
                onClick={() => { setEditing(index); setDraft(custom.get(index) ?? row.summary) }}><Pencil size={12} /></button>
            </>
          )}
        </div>
      ))}
      {sorting && createPortal(
        <Reorder path={path} outline={sorting} stale={outline.source !== sorting.source} close={() => setSorting(null)} />,
        document.body
      )}
    </>
  )
}

function Reorder({ path, outline, stale, close }: { path: string; outline: Outline; stale: boolean; close(): void }) {
  const { source, rows, custom } = outline
  const dialog = useRef<HTMLDialogElement>(null)
  const [order, setOrder] = useState(() => rows.map((_, i) => i))
  const [selected, setSelected] = useState(new Set<number>())
  const [gap, setGap] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)
  const [issue, setIssue] = useState<OrderIssue | null>(null)
  const reorder = (next: number[]): void => {
    setOrder(next)
    setIssue(null)
  }
  const anchor = useRef<number | null>(null)
  const dragging = useRef<Set<number> | null>(null)
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  const toggle = (id: number, shift: boolean): void => {
    const next = new Set(selected)
    if (shift && anchor.current !== null) {
      const a = order.indexOf(anchor.current)
      const b = order.indexOf(id)
      for (const i of order.slice(Math.min(a, b), Math.max(a, b) + 1)) next.add(i)
    } else {
      if (next.has(id)) next.delete(id)
      else next.add(id)
      anchor.current = id
    }
    setSelected(next)
  }
  const up = stepOrder(order, selected, -1)
  const down = stepOrder(order, selected, 1)
  const same = (other: number[]): boolean => order.every((id, i) => other[i] === id)
  const apply = (): void => {
    let accepted = false
    let problem: OrderIssue | null = null
    editDocumentInPlace(path, (state) => {
      if (state.readOnly || state.doc.toString() !== source) return null
      const changes = paragraphEdits(source, rows, order)
      const check = orderIssue(state, rows, order, changes)
      if (check && !(check === 'mergeLists' && issue === 'mergeLists')) {
        problem = check
        return null
      }
      accepted = true
      return {
        changes,
        annotations: isolateHistory.of('full'),
        userEvent: 'input.reorder'
      }
    })
    if (accepted) close()
    else if (problem) setIssue(problem)
    else setFailed(true)
  }
  return (
    <dialog ref={dialog} className="paragraph-dialog" aria-label={t('paragraphs.reorder')}
      onCancel={(e) => { e.preventDefault(); close() }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
          e.preventDefault()
          setSelected(new Set(order))
        }
      }}>
      <header>
        <strong>{t('paragraphs.reorder')}</strong>
        <span className="muted">{t('paragraphs.count', { count: String(selected.size) })}</span>
        <button type="button" disabled={same(up)} onClick={() => reorder(up)}><ArrowUp size={14} />{t('paragraphs.up')}</button>
        <button type="button" disabled={same(down)} onClick={() => reorder(down)}><ArrowDown size={14} />{t('paragraphs.down')}</button>
      </header>
      <p className="muted">{t('paragraphs.hint')}</p>
      <div className="paragraph-stack">
        {order.map((id, i) => {
          const { children, ...props } = paragraphLabel(rows[id], custom.get(id), id + 1)
          return (
            <button type="button" key={id} draggable aria-pressed={selected.has(id)} {...props}
              data-gap={gap === i ? 'before' : gap === order.length && i === order.length - 1 ? 'after' : ''}
              onClick={(e) => toggle(id, e.shiftKey)}
              onDragStart={(e) => {
                dragging.current = selected.has(id) ? selected : new Set([id])
                setSelected(dragging.current)
                e.dataTransfer.setData('application/x-stemma-paragraphs', String(id))
                e.dataTransfer.effectAllowed = 'move'
              }}
              onDragOver={(e) => {
                if (!dragging.current) return
                e.preventDefault()
                const rect = e.currentTarget.getBoundingClientRect()
                setGap(e.clientY > rect.top + rect.height / 2 ? i + 1 : i)
              }}
              onDrop={(e) => {
                e.preventDefault()
                if (dragging.current && gap !== null) reorder(moveTo(order, dragging.current, gap))
                dragging.current = null
                setGap(null)
              }}
              onDragEnd={() => { dragging.current = null; setGap(null) }}>
              <GripVertical size={14} />
              <span className="paragraph-number">{id + 1}</span>
              {children}
            </button>
          )
        })}
      </div>
      <footer>
        {(stale || failed || issue) && <span role="alert">
          {stale || failed || !issue ? t('paragraphs.changed') : t(`paragraphs.${issue}`)}
        </span>}
        <button type="button" onClick={close}>{t('dialog.cancel')}</button>
        <button type="button" className="paragraph-apply" onClick={apply}
          disabled={failed || stale || (issue !== null && issue !== 'mergeLists') || order.every((id, i) => id === i)}>
          {t(issue === 'mergeLists' ? 'paragraphs.confirmMerge' : 'paragraphs.apply')}
        </button>
      </footer>
    </dialog>
  )
}
