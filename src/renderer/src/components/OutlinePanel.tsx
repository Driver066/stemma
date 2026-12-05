import { useEffect, useMemo, useState } from 'react'
import { outlineOf } from '../../../shared/outline'
import type { Heading } from '../../../shared/outline'
import { documentText, subscribeStatus } from '../editor/registry'
import type { RevealTarget } from '../editor/registry'
import { useDocumentStatus } from '../hooks'
import { t, useLocale } from '../i18n'

/**
 * The outline in the sidebar: the headings of the note or LaTeX file being
 * edited, indented by level, with the one the cursor is under marked.
 * Choosing a heading goes to it.
 */

interface OutlinePanelProps {
  /** Whether the panel is showing; the document is only read while it is. */
  active: boolean
  activePath: string | null
  onOpenFile(path: string, target: RevealTarget): void
}

/** The headings of the open document, read again a moment after it changes. */
function useLiveOutline(path: string | null, active: boolean): Heading[] | null {
  const [headings, setHeadings] = useState<Heading[] | null>(null)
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

export function OutlinePanel({ active, activePath, onOpenFile }: OutlinePanelProps) {
  useLocale()
  const headings = useLiveOutline(activePath, active)
  const status = useDocumentStatus(active ? activePath : null)
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set())
  useEffect(() => setCollapsed(new Set()), [activePath])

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
  const rows: { heading: Heading; index: number }[] = []
  headings?.forEach((heading, index) => {
    if (hiddenUnder !== null && heading.level > hiddenUnder) return
    hiddenUnder = collapsed.has(heading.line) ? heading.level : null
    rows.push({ heading, index })
  })

  let empty: string | null = null
  if (activePath === null) empty = t('outline.noFile')
  else if (headings !== null && headings.length === 0) empty = t('outline.none')

  return (
    <section className="outline-panel" aria-label={t('outline.title')}>
      <div className="formula-header">
        <span>{t('outline.title')}</span>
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
              title={heading.text}
              onClick={() => activePath && onOpenFile(activePath, { line: heading.line })}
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
                <svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true">
                  <path d={folded ? 'M6 4l4 4-4 4' : 'M4 6l4 4 4-4'} fill="none" stroke="currentColor" strokeWidth="1.6" />
                </svg>
              </button>
              <span className="outline-text">{heading.text}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
