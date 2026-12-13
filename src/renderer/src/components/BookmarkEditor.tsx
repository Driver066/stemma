import { ArrowDown, ArrowUp, BookmarkPlus, IndentDecrease, IndentIncrease, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import {
  bookmarkId,
  deleteBookmark,
  flattenBookmarks,
  indentBookmark,
  insertBookmark,
  moveBookmark,
  outdentBookmark,
  sameBookmarks,
  updateBookmark
} from '../../../shared/bookmarks'
import type { BookmarkNode } from '../../../shared/bookmarks'
import { t, useLocale } from '../i18n'
import type { BookmarkEditing } from '../outlineSources'

/**
 * The bookmark editor of a PDF, in the outline panel: bookmarks are added
 * at the place being read, renamed, moved up and down and in and out a
 * level, given another page, and deleted. Nothing is written to the file
 * until Save, which writes them all at once; Cancel leaves the file as it was.
 */

interface BookmarkEditorProps {
  editing: BookmarkEditing
  /** Called after a save, or to leave without one. */
  onDone(): void
}

export function BookmarkEditor({ editing, onDone }: BookmarkEditorProps) {
  useLocale()
  const [start] = useState(() => editing.start() ?? { nodes: [], count: 0 })
  const [nodes, setNodes] = useState<BookmarkNode[]>(start.nodes)
  const [history, setHistory] = useState<BookmarkNode[][]>([])
  const [selected, setSelected] = useState<string | null>(start.nodes[0]?.id ?? null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const list = useRef<HTMLUListElement>(null)
  /** Set while the file is written: nothing changes then, as the save would drop it. */
  const locked = useRef(false)

  const flat = useMemo(() => flattenBookmarks(nodes), [nodes])
  const changed = !sameBookmarks(nodes, start.nodes)
  const index = flat.findIndex((entry) => entry.node.id === selected)

  /** Makes a change that Undo can take back. */
  const change = (next: BookmarkNode[]): void => {
    if (locked.current || sameBookmarks(next, nodes)) return
    setHistory((past) => [...past.slice(-99), nodes])
    setNodes(next)
    setFailure(null)
  }
  const undo = (): void => {
    const last = history[history.length - 1]
    if (!last || locked.current) return
    setHistory((past) => past.slice(0, -1))
    setNodes(last)
    if (!flattenBookmarks(last).some((entry) => entry.node.id === selected)) setSelected(flattenBookmarks(last)[0]?.node.id ?? null)
  }

  const rename = (id: string | null): void => {
    if (!locked.current || id === null) setRenaming(id)
  }
  const add = (child: boolean): void => {
    if (locked.current) return
    const here = editing.here()
    const node: BookmarkNode = {
      id: bookmarkId(),
      title: t('bookmarks.newTitle'),
      page: here.page,
      top: here.top,
      source: null,
      open: true,
      items: []
    }
    change(insertBookmark(nodes, node, selected, child && selected !== null))
    setSelected(node.id)
    rename(node.id)
  }
  const remove = (id: string): void => {
    if (locked.current) return
    const next = deleteBookmark(nodes, id)
    const after = flattenBookmarks(next)
    change(next)
    setSelected(after[Math.min(index, after.length - 1)]?.node.id ?? null)
  }
  const retarget = (id: string): void => {
    const here = editing.here()
    change(updateBookmark(nodes, id, { page: here.page, top: here.top }))
  }
  const setPage = (id: string, text: string): void => {
    const page = Number(text)
    if (!Number.isInteger(page) || page < 1 || page > editing.pages()) return
    const node = flat.find((entry) => entry.node.id === id)?.node
    if (node?.page === page) return
    change(updateBookmark(nodes, id, { page, top: null }))
    editing.show(page)
  }

  const save = async (): Promise<void> => {
    if (locked.current) return
    locked.current = true
    setRenaming(null)
    setSaving(true)
    setFailure(null)
    const why = await editing.save(nodes, start.count)
    locked.current = false
    setSaving(false)
    if (why === null) onDone()
    else setFailure(t('bookmarks.failed', { reason: why }))
  }
  // With changes, Cancel asks to be pressed again before it drops them.
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const timer = setTimeout(() => setArmed(false), 3000)
    return () => clearTimeout(timer)
  }, [armed])
  const cancel = (): void => {
    if (changed && !armed) setArmed(true)
    else onDone()
  }

  const select = (id: string): void => {
    setSelected(id)
    const node = flat.find((entry) => entry.node.id === id)?.node
    if (node?.page != null) editing.show(node.page, node.retargeted || node.source === null ? node.top : undefined)
  }

  // The selected bookmark stays in view as it moves.
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected, nodes])

  const onKeyDown = (event: ReactKeyboardEvent): void => {
    if (renaming !== null || (event.target as HTMLElement).tagName === 'INPUT') return
    const mod = event.metaKey || event.ctrlKey
    let handled = true
    if (mod && event.key.toLowerCase() === 'z') undo()
    else if (selected === null) handled = false
    else if (event.key === 'ArrowUp' && event.altKey) change(moveBookmark(nodes, selected, -1))
    else if (event.key === 'ArrowDown' && event.altKey) change(moveBookmark(nodes, selected, 1))
    else if (event.key === 'ArrowUp') index > 0 && select(flat[index - 1].node.id)
    else if (event.key === 'ArrowDown') index < flat.length - 1 && select(flat[index + 1].node.id)
    else if (event.key === 'Tab') change(event.shiftKey ? outdentBookmark(nodes, selected) : indentBookmark(nodes, selected))
    else if (event.key === 'Enter' || event.key === 'F2') rename(selected)
    else if (event.key === 'Delete' || event.key === 'Backspace') remove(selected)
    else handled = false
    if (handled) event.preventDefault()
  }

  const showMenu = async (event: ReactMouseEvent, id: string): Promise<void> => {
    event.preventDefault()
    if (locked.current) return
    setSelected(id)
    const choice = await window.stemma.showContextMenu([
      { id: 'rename', label: t('bookmarks.rename') },
      { id: 'retarget', label: t('bookmarks.setPage') },
      { type: 'separator' },
      { id: 'add', label: t('bookmarks.addAfter') },
      { id: 'child', label: t('bookmarks.addChild') },
      { type: 'separator' },
      { id: 'indent', label: t('bookmarks.indentMenu') },
      { id: 'outdent', label: t('bookmarks.outdentMenu') },
      { id: 'up', label: t('bookmarks.up') },
      { id: 'down', label: t('bookmarks.down') },
      { type: 'separator' },
      { id: 'delete', label: t('bookmarks.delete') }
    ])
    if (locked.current) return
    if (choice === 'rename') rename(id)
    else if (choice === 'retarget') retarget(id)
    else if (choice === 'add') {
      const here = editing.here()
      const node: BookmarkNode = {
        id: bookmarkId(),
        title: t('bookmarks.newTitle'),
        page: here.page,
        top: here.top,
        source: null,
        open: true,
        items: []
      }
      change(insertBookmark(nodes, node, id))
      setSelected(node.id)
      rename(node.id)
    } else if (choice === 'child') {
      const here = editing.here()
      const node: BookmarkNode = {
        id: bookmarkId(),
        title: t('bookmarks.newTitle'),
        page: here.page,
        top: here.top,
        source: null,
        open: true,
        items: []
      }
      change(insertBookmark(nodes, node, id, true))
      setSelected(node.id)
      rename(node.id)
    } else if (choice === 'indent') change(indentBookmark(nodes, id))
    else if (choice === 'outdent') change(outdentBookmark(nodes, id))
    else if (choice === 'up') change(moveBookmark(nodes, id, -1))
    else if (choice === 'down') change(moveBookmark(nodes, id, 1))
    else if (choice === 'delete') remove(id)
  }

  const tool = (label: string, icon: ReactNode, action: () => void, disabled = false) => (
    <button type="button" className="bookmark-tool" title={label} aria-label={label} disabled={disabled || saving} onClick={action}>
      {icon}
    </button>
  )

  return (
    <div className="bookmark-editor" aria-busy={saving || undefined}>
      <div className="bookmark-tools" role="toolbar" aria-label={t('bookmarks.title')}>
        {tool(t('bookmarks.add'), <BookmarkPlus size={14} />, () => add(false))}
        {tool(
          t('bookmarks.outdent'),
          <IndentDecrease size={14} />,
          () => selected && change(outdentBookmark(nodes, selected)),
          selected === null || flat[index]?.parent === null
        )}
        {tool(
          t('bookmarks.indent'),
          <IndentIncrease size={14} />,
          () => selected && change(indentBookmark(nodes, selected)),
          selected === null || index <= 0
        )}
        {tool(t('bookmarks.up'), <ArrowUp size={14} />, () => selected && change(moveBookmark(nodes, selected, -1)), selected === null)}
        {tool(t('bookmarks.down'), <ArrowDown size={14} />, () => selected && change(moveBookmark(nodes, selected, 1)), selected === null)}
        {tool(t('bookmarks.delete'), <Trash2 size={14} />, () => selected && remove(selected), selected === null)}
        <span className="bookmark-tools-gap" />
        {tool(t('bookmarks.undo'), <Undo2 size={14} />, undo, history.length === 0)}
      </div>
      <p className="bookmark-hint muted">{flat.length === 0 ? t('bookmarks.empty') : t('bookmarks.hint')}</p>
      <ul
        className="outline-list bookmark-list"
        role="tree"
        aria-label={t('bookmarks.title')}
        ref={list}
        tabIndex={0}
        onKeyDown={onKeyDown}
      >
        {flat.map(({ node, level }) => (
          <li
            key={node.id}
            role="treeitem"
            aria-level={level}
            aria-selected={node.id === selected}
            className="outline-item bookmark-item"
            style={{ paddingLeft: `${(level - 1) * 14 + 6}px` }}
            onClick={() => {
              if (renaming !== node.id) select(node.id)
              list.current?.focus({ preventScroll: true })
            }}
            onDoubleClick={() => rename(node.id)}
            onContextMenu={(event) => void showMenu(event, node.id)}
          >
            {renaming === node.id ? (
              <input
                className="bookmark-title-input"
                aria-label={t('bookmarks.rename')}
                defaultValue={node.title}
                autoFocus
                onFocus={(event) => event.currentTarget.select()}
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur()
                  else if (event.key === 'Escape') {
                    event.currentTarget.dataset.cancel = 'true'
                    event.currentTarget.blur()
                  }
                  event.stopPropagation()
                }}
                onBlur={(event) => {
                  const title = event.currentTarget.value.trim()
                  if (event.currentTarget.dataset.cancel !== 'true' && title !== '' && title !== node.title) {
                    change(updateBookmark(nodes, node.id, { title }))
                  }
                  setRenaming(null)
                  list.current?.focus({ preventScroll: true })
                }}
              />
            ) : (
              <span className="outline-text">{node.title}</span>
            )}
            <input
              className="bookmark-page"
              aria-label={t('bookmarks.page')}
              title={t('bookmarks.page')}
              inputMode="numeric"
              key={`${node.id}:${node.page}`}
              defaultValue={node.page ?? ''}
              readOnly={saving}
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
                event.stopPropagation()
              }}
              onBlur={(event) => setPage(node.id, event.currentTarget.value)}
            />
          </li>
        ))}
      </ul>
      {failure && (
        <p className="bookmark-failure" role="alert">
          {failure}
        </p>
      )}
      <div className="bookmark-actions">
        <button type="button" className="dialog-button" data-armed={armed || undefined} onClick={cancel} disabled={saving}>
          {armed ? t('bookmarks.discard') : t('bookmarks.cancel')}
        </button>
        <button type="button" className="dialog-button" data-primary="true" onClick={() => void save()} disabled={saving || !changed}>
          {saving ? t('bookmarks.saving') : t('bookmarks.save')}
        </button>
      </div>
    </div>
  )
}
