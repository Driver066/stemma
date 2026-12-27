import { observeSidebar } from '../illustrations/illustrationMotion'
import { recordEvent } from '../exercises/facts'
import { BookOpen, ChevronDown, ChevronRight, FileText, ListOrdered, ListTree, Pencil, Pin, SquareCode } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { currentItem, headingParts, outlineOf, plainHeading } from '../../../shared/outline'
import type { HeadingPart, OutlineHeading, OutlineItem } from '../../../shared/outline'
import { wikiTargetFor } from '../../../shared/links'
import { baseName, pathAfterMove } from '../../../shared/paths'
import { workspaceFiles } from '../links/fileIndex'
import { documentText, editorsAt, subscribeStatus } from '../editor/registry'
import type { RevealTarget } from '../editor/registry'
import { leaveSection, previewOutlineItem, previewSection } from '../editor/linkPreview'
import { moves } from '../fileOps'
import { useDocumentStatus } from '../hooks'
import { PanelEmpty, PanelHeader } from '../panels/PanelHeader'
import { t, useLocale } from '../i18n'
import { getSettings } from '../settings'
import { outlineSourceAt, subscribeOutlineSources } from '../outlineSources'
import type { BookmarkEditing, OutlineSource } from '../outlineSources'
import { ParagraphOutline } from './ParagraphOutline'
import { BookmarkEditor } from './BookmarkEditor'
import { Tex } from './Tex'

/**
 * The outline in the sidebar: the headings of the note or LaTeX file being
 * edited, indented by level and formatted as in the text, with the one the
 * cursor is under marked. Choosing a heading goes to it; with Option (Alt)
 * held, or from its menu, it opens in a view beside. Holding Cmd (Ctrl)
 * over a heading previews its section; over a notebook's entry, its cells,
 * and over a PDF's bookmark, its page. The outline can be pinned to the
 * file it shows, so that it stays while other files are edited, until
 * that file is closed.
 *
 * A notebook gives the headings of its Markdown cells and its code cells,
 * and a PDF its bookmarks, with the page each leads to: their tabs give
 * them through `outlineSources`.
 */

interface OutlinePanelProps {
  /** Whether the panel is showing; the document is only read while it is. */
  active: boolean
  activePath: string | null
  onOpenFile(path: string, target: RevealTarget): void
  /** Opens the file in a view beside the one in front, at `target`. */
  onOpenBeside(path: string, target: RevealTarget): void
}

const isMac = window.stemma.platform === 'darwin'
const modifierHeld = (event: { metaKey: boolean; ctrlKey: boolean }): boolean => (isMac ? event.metaKey : event.ctrlKey)

/** The headings of the open document, read again a moment after it changes. */
function useLiveOutline(path: string | null, active: boolean): OutlineHeading[] | null {
  const [headings, setHeadings] = useState<OutlineHeading[] | null>(null)
  useEffect(() => {
    setHeadings(null)
    if (!active || path === null) return
    let text: string | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const read = (): void => {
      const now = documentText(path)
      if (now === null || now === text) return
      text = now
      setHeadings(outlineOf(path, now))
    }
    read()
    const unsubscribe = subscribeStatus(() => {
      clearTimeout(timer)
      timer = setTimeout(read, 250)
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [path, active])
  return headings
}

/** What the tab showing a notebook or a PDF gives for the outline: its entries, and where the reader is. */
interface SourceOutline {
  /** The file it is the outline of. */
  path: string
  source: OutlineSource
  items: OutlineItem[] | null
  place: { cell?: number; page?: number }
}

/** The outline that the tab showing the file at `path` gives, kept up to date; null if no tab gives one. */
function useSourceOutline(path: string | null, active: boolean): SourceOutline | null {
  const [outline, setOutline] = useState<SourceOutline | null>(null)
  useEffect(() => {
    setOutline(null)
    if (!active || path === null) return
    let source: OutlineSource | undefined
    let stopSource = (): void => undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    const read = (): void => {
      if (source) setOutline({ path, source, items: source.items(), place: source.place() })
    }
    const find = (): void => {
      const found = outlineSourceAt(path)
      if (found === source) return
      stopSource()
      source = found
      if (!found) {
        stopSource = () => undefined
        setOutline(null)
        return
      }
      // Typing in a cell changes the cells at each key: the outline follows a moment later.
      stopSource = found.subscribe(() => {
        clearTimeout(timer)
        timer = setTimeout(read, 150)
      })
      read()
    }
    find()
    const stopSources = subscribeOutlineSources(find)
    return () => {
      clearTimeout(timer)
      stopSource()
      stopSources()
    }
  }, [path, active])
  return outline
}

/**
 * A row of the outline: a heading of a note or a LaTeX file, or an entry
 * that a notebook or a PDF gives. `key` names it across changes, for
 * folding it.
 */
interface Row {
  key: string
  level: number
  text: string
  markup: string | null
  kind: OutlineItem['kind']
  /** A heading's line, in a note or a LaTeX file. */
  line?: number
  count?: number | null
  page?: number | null
  closed?: boolean
  bold?: boolean
  italic?: boolean
}

const headingRow = (heading: OutlineHeading): Row => ({
  key: `l${heading.line}`,
  level: heading.level,
  text: heading.text,
  markup: heading.markup,
  kind: 'heading',
  line: heading.line
})

const itemRow = (item: OutlineItem, index: number): Row => ({
  // Cells keep their place as others are typed in; bookmarks keep theirs until the outline is edited.
  key: item.cell !== undefined ? `c${item.cell}:${item.line ?? 0}` : `b${index}`,
  level: item.level,
  text: item.text,
  markup: item.markup ?? null,
  kind: item.kind,
  count: item.count,
  page: item.page,
  closed: item.closed,
  bold: item.bold,
  italic: item.italic
})

/** Whether the outline of a notebook lists its code cells, as last chosen. */
const CODE_CELLS_KEY = 'stemma.outline.codeCells'
function useCodeCells(): [boolean, (shown: boolean) => void] {
  const [shown, setShown] = useState(() => localStorage.getItem(CODE_CELLS_KEY) !== '0')
  return [
    shown,
    (value) => {
      localStorage.setItem(CODE_CELLS_KEY, value ? '1' : '0')
      setShown(value)
    }
  ]
}

/** Whether a tab still has the file at `path` open. */
const isOpen = (path: string): boolean =>
  editorsAt(path).some((document) => document.panelId !== undefined && !document.closing) || outlineSourceAt(path) !== undefined

/**
 * The file the outline is pinned to, or null: it follows the file when it
 * is renamed, and lets go once no tab has the file open any more.
 */
function usePin(): [string | null, (path: string | null) => void] {
  const [pinned, setPinned] = useState<string | null>(null)
  useEffect(() => {
    if (pinned === null) return
    const stopMoves = moves.subscribe(({ from, to }) => {
      const moved = pathAfterMove(pinned, from, to)
      if (moved !== null) setPinned(moved)
    })
    // A tab that is moved or reopened can be gone for a moment, so the pin waits a little before it lets go.
    let timer: ReturnType<typeof setTimeout> | undefined
    const check = (): void => {
      if (isOpen(pinned)) {
        clearTimeout(timer)
        timer = undefined
      } else if (timer === undefined) {
        timer = setTimeout(() => {
          if (!isOpen(pinned)) setPinned(null)
        }, 1000)
      }
    }
    check()
    const stopStatus = subscribeStatus(check)
    const stopSources = subscribeOutlineSources(check)
    return () => {
      stopMoves()
      stopStatus()
      stopSources()
      clearTimeout(timer)
    }
  }, [pinned])
  return [pinned, setPinned]
}

/** A heading's text, with its math typeset and its bold, italic, struck and highlighted runs shown so. */
function HeadingText({ parts }: { parts: HeadingPart[] }) {
  const show = (part: HeadingPart, index: number): ReactNode => {
    switch (part.kind) {
      case 'text':
        return part.text
      case 'math':
        return <Tex key={index} latex={part.tex} />
      case 'code':
        return <code key={index}>{part.text}</code>
      case 'strong':
        return <strong key={index}>{part.parts.map(show)}</strong>
      case 'em':
        return <em key={index}>{part.parts.map(show)}</em>
      case 'del':
        return <del key={index}>{part.parts.map(show)}</del>
      case 'mark':
        return <mark key={index}>{part.parts.map(show)}</mark>
    }
  }
  return <>{parts.map(show)}</>
}

/**
 * A link to the heading `markup` of the note at `path`: a wiki link, named
 * with its folder when another note has the same name; by its block id if
 * it has one; and as a Markdown link from the workspace's top, with the
 * heading encoded, when the heading has characters that end a wiki link.
 */
export function headingLink(path: string, markup: string): string {
  const id = /\s\^([\w-]+)$/.exec(markup)?.[1]
  if (id) return `[[${wikiTargetFor(path, workspaceFiles())}#^${id}]]`
  const heading = markup.trim()
  if (!/[|[\]#^]/.test(heading)) return `[[${wikiTargetFor(path, workspaceFiles())}#${heading}]]`
  const address = '/' + path.split('/').map(encodeURIComponent).join('/')
  return `[${plainHeading(heading).replace(/[[\]]/g, '\\$&')}](${address}#${encodeURIComponent(heading)})`
}

function PinIcon({ pinned }: { pinned: boolean }) {
  return <Pin size={13} className={pinned ? 'icon-filled' : undefined} />
}

export function OutlinePanel({ active, activePath, onOpenFile, onOpenBeside }: OutlinePanelProps) {
  useLocale()
  const [pinned, setPinned] = usePin()
  const [paragraphs, setParagraphs] = useState(false)
  // While a PDF's bookmarks are edited, the outline stays on that PDF.
  const [editing, setEditing] = useState<{ path: string; bookmarks: BookmarkEditing } | null>(null)
  const path = editing?.path ?? pinned ?? activePath
  const read = useSourceOutline(path, active)
  // Right after the file changes, the outline of the last one is still there for a moment.
  const given = read?.path === path ? read : null
  const bookmarkEditing = given?.source.bookmarks
  // The PDF closing, or read again, as after a rename, ends the editing.
  useEffect(() => {
    if (editing === null) return
    const check = (): void => {
      if (outlineSourceAt(editing.path)?.bookmarks !== editing.bookmarks) setEditing(null)
    }
    check()
    return subscribeOutlineSources(check)
  }, [editing])
  const editBookmarks = (): void => {
    if (path !== null && bookmarkEditing) setEditing({ path, bookmarks: bookmarkEditing })
  }
  const markdown = path !== null && /\.(?:md|markdown)$/i.test(path)
  const headings = useLiveOutline(given ? null : path, active)
  const status = useDocumentStatus(active && !given ? path : null)
  const [codeCells, setCodeCells] = useCodeCells()
  const notebook = path !== null && /\.ipynb$/i.test(path)
  const pdf = path !== null && /\.pdf$/i.test(path)

  // The entries, with each one's index among those the tab gives, to go to it.
  const all = useMemo((): { row: Row; index: number }[] | null => {
    if (given) {
      if (given.items === null) return null
      return given.items.map((item, index) => ({ row: itemRow(item, index), index })).filter(({ row }) => codeCells || row.kind !== 'code')
    }
    return (
      headings?.map((heading, index) => ({
        row: headingRow(heading),
        index
      })) ?? null
    )
  }, [given, headings, codeCells])
  const parts = useMemo(
    () => all?.map(({ row }) => (row.markup !== null ? headingParts(row.markup) : [{ kind: 'text' as const, text: row.text }])) ?? [],
    [all]
  )

  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  // A PDF's bookmarks start open or closed as the PDF has them, once they are read.
  const seeded = useRef<string | null>(null)
  useEffect(() => {
    setCollapsed(new Set())
    seeded.current = null
  }, [path])
  useEffect(() => {
    if (!given?.items || path === null || seeded.current === path) return
    seeded.current = path
    const closed = all?.filter(({ row }) => row.closed).map(({ row }) => row.key) ?? []
    if (closed.length > 0) setCollapsed(new Set(closed))
  }, [given, all, path])

  // The entry under the pointer, so that pressing Cmd (Ctrl) there previews it.
  const hovered = useRef<{ element: HTMLElement; row: Row; index: number } | null>(null)
  const preview = (element: HTMLElement, row: Row, index: number): void => {
    if (path === null || getSettings().linkPreview === 'off') return
    if (given) {
      // A notebook's cells or a PDF's page; a click on the box's title goes there, as a click on the entry does.
      if (given.items) void previewOutlineItem(element, path, given.items, index, () => given.source.go(index))
      return
    }
    if (row.line === undefined || row.markup === null) return
    void previewSection(element, path, row.line, row.markup)
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const now = hovered.current
      if (now && event.key === (isMac ? 'Meta' : 'Control') && now.element.isConnected) preview(now.element, now.row, now.index)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  const cursorLine = status?.line ?? 0
  const current = useMemo(() => {
    if (!all) return -1
    if (given?.items) {
      const at = currentItem(given.items, given.place)
      // A code cell that is not listed marks the heading above it.
      let found = -1
      all.forEach(({ index }, position) => {
        if (index <= at) found = position
      })
      return at === -1 ? -1 : found
    }
    let found = -1
    all.forEach(({ row }, position) => {
      if ((row.line ?? 0) <= cursorLine) found = position
    })
    return found
  }, [all, given, cursorLine])

  // The levels relative to the shallowest entry, so that a note starting at ## is not indented.
  const top = all && all.length > 0 ? Math.min(...all.map(({ row }) => row.level)) : 1
  const hasChildren = (position: number): boolean =>
    all !== null && position + 1 < all.length && all[position + 1].row.level > all[position].row.level

  let hiddenUnder: number | null = null
  const rows: { row: Row; index: number; position: number }[] = []
  all?.forEach(({ row, index }, position) => {
    if (hiddenUnder !== null && row.level > hiddenUnder) return
    hiddenUnder = collapsed.has(row.key) ? row.level : null
    rows.push({ row, index, position })
  })

  let empty: string | null = null
  if (path === null) empty = t('outline.noFile')
  else if (all !== null && all.length === 0) {
    if (pdf) empty = t('outline.noBookmarks')
    else if (notebook) empty = given?.items?.length ? t('outline.noHeadings') : t('outline.noCells')
    else empty = t('outline.none')
  }

  const go = (row: Row, index: number, beside: boolean): void => {
    if (path === null) return
    if (given) {
      given.source.go(index)
      if (pdf) recordEvent('outline:pdf-bookmark')
      return
    }
    if (row.line === undefined) return
    else if (beside) onOpenBeside(path, { line: row.line })
    else onOpenFile(path, { line: row.line })
  }

  const showMenu = async (event: ReactMouseEvent, row: Row, index: number): Promise<void> => {
    event.preventDefault()
    if (path === null) return
    if (given) {
      const choice = await window.stemma.showContextMenu([
        { id: 'go', label: t(pdf ? 'outline.goToBookmark' : 'outline.goTo') },
        ...(bookmarkEditing ? [{ type: 'separator' as const }, { id: 'edit', label: t('outline.editBookmarks') }] : [])
      ])
      if (choice === 'go') go(row, index, false)
      else if (choice === 'edit') editBookmarks()
      return
    }
    const note = /\.(md|markdown)$/i.test(path)
    const choice = await window.stemma.showContextMenu([
      { id: 'go', label: t('outline.goTo') },
      { id: 'beside', label: t('outline.openBeside') },
      ...(note ? [{ type: 'separator' as const }, { id: 'link', label: t('outline.copyLink') }] : [])
    ])
    if (choice === 'go') go(row, index, false)
    else if (choice === 'beside') go(row, index, true)
    else if (choice === 'link' && row.markup !== null) {
      void navigator.clipboard.writeText(headingLink(path, row.markup))
    }
  }

  const pinnedName = pinned === null ? null : baseName(pinned)

  return (
    <section className="outline-panel" aria-label={t('outline.title')}>
      <PanelHeader
        title={t('outline.title')}
        help={t('outline.help')}
        detail={pinnedName !== null && <span className="outline-pinned-name" title={pinnedName}>{pinnedName}</span>}
      >
        {markdown && (
          <button type="button" className="outline-pin" aria-pressed={paragraphs} aria-label={t('paragraphs.view')}
            title={t('paragraphs.view')} onClick={() => setParagraphs(!paragraphs)}>
            <ListOrdered size={14} />
          </button>
        )}
        {pdf && bookmarkEditing && editing === null && (
          <button
            type="button"
            className="outline-pin outline-edit-bookmarks"
            aria-label={t('outline.editBookmarks')}
            title={t('outline.editBookmarks')}
            disabled={given?.items === null}
            onClick={editBookmarks}
          >
            <Pencil size={13} />
          </button>
        )}
        {notebook && given && (
          <button
            type="button"
            className="outline-pin outline-code-cells"
            aria-pressed={codeCells}
            aria-label={t('outline.codeCells')}
            title={t('outline.codeCells')}
            onClick={() => setCodeCells(!codeCells)}
          >
            <SquareCode size={13} />
          </button>
        )}
        <button
          type="button"
          className="outline-pin"
          aria-pressed={pinned !== null}
          aria-label={pinned !== null ? t('outline.unpin') : t('outline.pin')}
          title={pinned !== null ? t('outline.pinnedTo', { name: pinnedName ?? '' }) + '\n' + t('outline.unpin') : t('outline.pin')}
          disabled={pinned === null && activePath === null}
          onClick={() => setPinned(pinned !== null ? null : activePath)}
        >
          <PinIcon pinned={pinned !== null} />
        </button>
      </PanelHeader>
      {markdown && paragraphs && path ? (
        <ParagraphOutline key={path} path={path} active={active} jump={(line) => onOpenFile(path, { line })} />
      ) : editing !== null ? (
        <BookmarkEditor key={editing.path} editing={editing.bookmarks} onDone={() => setEditing(null)} />
      ) : (
        <>
          {empty && (
            <PanelEmpty className="outline-empty" icon={path === null ? FileText : pdf ? BookOpen : ListTree}>{empty}</PanelEmpty>
          )}
          <ul className="outline-list" role="tree" aria-label={t('outline.title')}>
            {rows.map(({ row, index, position }) => {
              const parent = hasChildren(position)
              const folded = collapsed.has(row.key)
              return (
                <li
                  key={`${row.key}:${row.text}`}
                  role="treeitem"
                  aria-level={row.level - top + 1}
                  aria-current={position === current ? 'location' : undefined}
                  aria-expanded={parent ? !folded : undefined}
                  className="outline-item"
                  data-kind={row.kind}
                  style={{ paddingLeft: `${(row.level - top) * 14 + 4}px` }}
                  onMouseEnter={(event) => {
                    // The whole heading on hover, as plain text, only when the row cuts it short.
                    const text = event.currentTarget.querySelector<HTMLElement>('.outline-text')
                    if (text && text.scrollWidth > text.clientWidth) event.currentTarget.title = row.text
                    else event.currentTarget.removeAttribute('title')
                  }}
                  onClick={(event) => go(row, index, event.altKey)}
                  onContextMenu={(event) => void showMenu(event, row, index)}
                  onMouseMove={(event) => {
                    hovered.current = { element: event.currentTarget, row, index }
                    if (modifierHeld(event)) preview(event.currentTarget, row, index)
                  }}
                  onMouseLeave={(event) => {
                    hovered.current = null
                    leaveSection(event.relatedTarget)
                  }}
                >
                  <button
                    type="button"
                    className="outline-toggle"
                    tabIndex={-1}
                    aria-label={folded ? t('outline.expand') : t('outline.collapse')}
                    hidden={!parent}
                    onClick={(event) => {
                      event.stopPropagation()
                      setCollapsed((before) => {
                        const next = new Set(before)
                        if (next.has(row.key)) next.delete(row.key)
                        else next.add(row.key)
                        return next
                      })
                    }}
                  >
                    {folded ? <ChevronRight size={12} strokeWidth={2.25} /> : <ChevronDown size={12} strokeWidth={2.25} />}
                  </button>
                  {row.kind === 'code' && row.count != null && (
                    <span className="outline-count" aria-hidden="true">
                      [{row.count}]
                    </span>
                  )}
                  <span
                    className="outline-text"
                    style={
                      row.bold || row.italic
                        ? {
                            fontWeight: row.bold ? 600 : undefined,
                            fontStyle: row.italic ? 'italic' : undefined
                          }
                        : undefined
                    }
                  >
                    {row.kind === 'code' ? (
                      <code>{row.text || t('outline.emptyCell')}</code>
                    ) : (
                      <HeadingText parts={parts[position] ?? []} />
                    )}
                  </span>
                  {row.kind === 'bookmark' && typeof row.page === 'number' && <span className="outline-page">{row.page}</span>}
                </li>
              )
            })}
          </ul>
        </>
      )}
      <div ref={observeSidebar} className="sidebar-landscape" aria-hidden="true" />
    </section>
  )
}
