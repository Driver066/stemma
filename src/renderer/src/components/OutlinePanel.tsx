import { ChevronDown, ChevronRight, Pin } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { headingParts, outlineOf, plainHeading } from '../../../shared/outline'
import type { HeadingPart, OutlineHeading } from '../../../shared/outline'
import { wikiTargetFor } from '../../../shared/links'
import { baseName, pathAfterMove } from '../../../shared/paths'
import { workspaceFiles } from '../links/fileIndex'
import { documentText, editorsAt, subscribeStatus } from '../editor/registry'
import type { RevealTarget } from '../editor/registry'
import { leaveSection, previewSection } from '../editor/linkPreview'
import { moves } from '../fileOps'
import { useDocumentStatus } from '../hooks'
import { t, useLocale } from '../i18n'
import { getSettings } from '../settings'
import { Tex } from './Tex'

/**
 * The outline in the sidebar: the headings of the note or LaTeX file being
 * edited, indented by level and formatted as in the text, with the one the
 * cursor is under marked. Choosing a heading goes to it; with Option (Alt)
 * held, or from its menu, it opens in a view beside. Holding Cmd (Ctrl)
 * over a heading previews its section. The outline can be pinned to the
 * file it shows, so that it stays while other files are edited, until
 * that file is closed.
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

/** Whether a tab still has the file at `path` open. */
const isOpen = (path: string): boolean => editorsAt(path).some((document) => document.panelId !== undefined && !document.closing)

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
    return () => {
      stopMoves()
      stopStatus()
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
  const path = pinned ?? activePath
  const headings = useLiveOutline(path, active)
  const status = useDocumentStatus(active ? path : null)
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set())
  useEffect(() => setCollapsed(new Set()), [path])
  const parts = useMemo(() => headings?.map((heading) => headingParts(heading.markup)) ?? [], [headings])

  // The heading under the pointer, so that pressing Cmd (Ctrl) there previews it.
  const hovered = useRef<{ element: HTMLElement; heading: OutlineHeading } | null>(null)
  const preview = (element: HTMLElement, heading: OutlineHeading): void => {
    if (path === null || getSettings().linkPreview === 'off') return
    void previewSection(element, path, heading.line, heading.markup)
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const now = hovered.current
      if (now && event.key === (isMac ? 'Meta' : 'Control') && now.element.isConnected) preview(now.element, now.heading)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  const cursorLine = status?.line ?? 0
  const current = useMemo(() => {
    let found = -1
    headings?.forEach((heading, index) => {
      if (heading.line <= cursorLine) found = index
    })
    return found
  }, [headings, cursorLine])

  // The levels relative to the shallowest heading, so that a note starting at ## is not indented.
  const top = headings && headings.length > 0 ? Math.min(...headings.map((heading) => heading.level)) : 1
  const hasChildren = (index: number): boolean =>
    headings !== null && index + 1 < headings.length && headings[index + 1].level > headings[index].level

  let hiddenUnder: number | null = null
  const rows: { heading: OutlineHeading; index: number }[] = []
  headings?.forEach((heading, index) => {
    if (hiddenUnder !== null && heading.level > hiddenUnder) return
    hiddenUnder = collapsed.has(heading.line) ? heading.level : null
    rows.push({ heading, index })
  })

  let empty: string | null = null
  if (path === null) empty = t('outline.noFile')
  else if (headings !== null && headings.length === 0) empty = t('outline.none')

  const showMenu = async (event: ReactMouseEvent, heading: OutlineHeading): Promise<void> => {
    event.preventDefault()
    if (path === null) return
    const note = /\.(md|markdown)$/i.test(path)
    const choice = await window.stemma.showContextMenu([
      { id: 'go', label: t('outline.goTo') },
      { id: 'beside', label: t('outline.openBeside') },
      ...(note ? [{ type: 'separator' as const }, { id: 'link', label: t('outline.copyLink') }] : [])
    ])
    if (choice === 'go') onOpenFile(path, { line: heading.line })
    else if (choice === 'beside') onOpenBeside(path, { line: heading.line })
    else if (choice === 'link') {
      void navigator.clipboard.writeText(headingLink(path, heading.markup))
    }
  }

  const pinnedName = pinned === null ? null : baseName(pinned)

  return (
    <section className="outline-panel" aria-label={t('outline.title')}>
      <div className="formula-header outline-header">
        <span className="outline-heading-title">
          {t('outline.title')}
          {pinnedName !== null && <span className="outline-pinned-name"> · {pinnedName}</span>}
        </span>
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
      </div>
      {empty && <p className="outline-empty muted">{empty}</p>}
      <ul className="outline-list" role="tree" aria-label={t('outline.title')}>
        {rows.map(({ heading, index }) => {
          const parent = hasChildren(index)
          const folded = collapsed.has(heading.line)
          return (
            <li
              key={`${heading.line}:${heading.text}`}
              role="treeitem"
              aria-level={heading.level - top + 1}
              aria-current={index === current ? 'location' : undefined}
              aria-expanded={parent ? !folded : undefined}
              className="outline-item"
              style={{ paddingLeft: `${(heading.level - top) * 14 + 4}px` }}
              onMouseEnter={(event) => {
                // The whole heading on hover, as plain text, only when the row cuts it short.
                const text = event.currentTarget.querySelector<HTMLElement>('.outline-text')
                if (text && text.scrollWidth > text.clientWidth) event.currentTarget.title = heading.text
                else event.currentTarget.removeAttribute('title')
              }}
              onClick={(event) => {
                if (path === null) return
                if (event.altKey) onOpenBeside(path, { line: heading.line })
                else onOpenFile(path, { line: heading.line })
              }}
              onContextMenu={(event) => void showMenu(event, heading)}
              onMouseMove={(event) => {
                hovered.current = { element: event.currentTarget, heading }
                if (modifierHeld(event)) preview(event.currentTarget, heading)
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
                    if (next.has(heading.line)) next.delete(heading.line)
                    else next.add(heading.line)
                    return next
                  })
                }}
              >
                {folded ? <ChevronRight size={12} strokeWidth={2.25} /> : <ChevronDown size={12} strokeWidth={2.25} />}
              </button>
              <span className="outline-text">
                <HeadingText parts={parts[index] ?? []} />
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
