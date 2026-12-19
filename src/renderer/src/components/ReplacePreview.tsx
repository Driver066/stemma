import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { TextMatch } from '../../../shared/api'
import { t } from '../i18n'
import { readText } from '../search/replaceInFiles'

// A regex may match an entire file on one line. Only lay out the full text in the hover preview.
const SNIPPET_LIMIT = 160

/** Keep the changed text together. The two ends of the line can be cut independently. */
export function ReplaceResult({ match }: { match: TextMatch }) {
  const { preview, previewStart, length } = match
  return (
    <>
      <span className="replace-line-number">{t('quickOpen.atLine', { line: String(match.line) })}</span>
      <span className="quick-open-line replace-snippet">
        <span className="replace-before">
          <bdi dir="ltr">{preview.slice(0, previewStart)}</bdi>
        </span>
        <del>{match.text?.slice(0, SNIPPET_LIMIT)}</del>
        <ins>{match.replacement?.slice(0, SNIPPET_LIMIT)}</ins>
        <span>{preview.slice(previewStart + length)}</span>
      </span>
    </>
  )
}

interface PreviewProps {
  match: TextMatch
  anchor: HTMLElement
  onEnter(): void
  onLeave(): void
}

/** Load just the hovered file, using the same editor buffer as Replace for an open file. */
export function ReplacePreview({ match, anchor, onEnter, onLeave }: PreviewProps) {
  const box = useRef<HTMLDivElement>(null)
  const [lines, setLines] = useState<string[] | null>(null)
  const { path, line, column, length } = match
  const first = Math.max(1, line - 3)

  useEffect(() => {
    let current = true
    void readText(path).then((file) => {
      if (!current) return
      const context = file?.text.split(/\r\n|\r|\n/).slice(first - 1, line + 3)
      // The file may have changed since the search. Never highlight unrelated text.
      setLines(context && context[line - first]?.slice(column, column + length) === match.text ? context : [])
    })
    return () => {
      current = false
    }
  }, [match, first, path, line, column, length])

  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const place = (): void => {
      const item = anchor.getBoundingClientRect()
      const list = anchor.closest('.quick-open-results')?.getBoundingClientRect() ?? item
      const margin = 8
      const right = list.right + margin
      const available = window.innerWidth - margin - right
      const beside = available >= 300
      // In narrow windows leave the fields and the hovered row accessible.
      const above = item.top - list.top
      const below = window.innerHeight - margin - item.bottom
      const room = beside ? window.innerHeight - 2 * margin : Math.max(above, below)
      element.style.maxHeight = `${Math.min(360, room)}px`
      element.style.width = `${beside ? Math.min(460, available) : item.width}px`
      element.style.left = `${beside ? right : item.left}px`
      const height = element.offsetHeight
      const top = beside
        ? Math.max(margin, Math.min(item.top + (item.height - height) / 2, window.innerHeight - height - margin))
        : below >= height - 1 ? item.bottom : item.top - height
      element.style.top = `${top}px`
      // A wrapped line can be taller than the preview itself.
      const change = element.querySelector('del')
      if (change) element.scrollTop = change.getBoundingClientRect().top - top + element.scrollTop - height / 2
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [anchor, lines])

  if (!lines) return null
  return (
    <div
      className="replace-preview"
      ref={box}
      role="tooltip"
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      onMouseDown={(event) => event.preventDefault()}
    >
      <div className="replace-preview-title">
        {path} · {t('quickOpen.atLine', { line: String(line) })}
      </div>
      {lines.length === 0 && <div className="quick-open-empty">{t('replace.contextUnavailable')}</div>}
      {lines.map((text, index) => (
        <div key={index} className="replace-preview-row" data-current={first + index === line || undefined}>
          <span className="replace-line-number">{first + index}</span>
          <span className="quick-open-line">
            {first + index !== line ? text : (
              <>
                {text.slice(0, column)}
                <del>{match.text}</del>
                <ins>{match.replacement}</ins>
                {text.slice(column + length)}
              </>
            )}
          </span>
        </div>
      ))}
    </div>
  )
}
