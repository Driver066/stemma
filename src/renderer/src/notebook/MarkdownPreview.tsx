import { Text } from '@codemirror/state'
import { memo, useLayoutEffect, useRef } from 'react'
import type { MouseEvent } from 'react'
import { t } from '../i18n'
import { cellOfTable } from '../editor/tablePlaces'
import { openMarkdownLink, openWikiLink } from '../links/openLink'
import type { NotebookCell } from '../../../shared/notebook'
import type { RenderContext } from '../print/renderNote'
import { drawStructures, renderMarkdown } from './markdown'

interface PreviewProps {
  cell: NotebookCell
  path: string
  readOnly: boolean
  context(id: string): Partial<RenderContext>
}

/** Only rebuild the HTML and diagram observers when the rendered cell changes. */
export const MarkdownPreview = memo(function MarkdownPreview({ cell, path, readOnly, context }: PreviewProps) {
  const html = renderMarkdown(cell.source, path, cell.rest.attachments ?? {}, context(cell.id))
  const host = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => drawStructures(host.current), [html])
  useLayoutEffect(() => {
    for (const box of host.current!.querySelectorAll<HTMLInputElement>('input[data-task-line]')) {
      box.disabled = readOnly
    }
  }, [html, readOnly])
  const placeholder = !readOnly && !cell.source.trim() ? t('notebook.markdownPlaceholder') : undefined
  return <div className="nb-markdown" ref={host} data-placeholder={placeholder} dangerouslySetInnerHTML={{ __html: html }} />
})

/** Only the cell's own Markdown can navigate in the workspace, never kernel output. */
export function followCellLink(event: MouseEvent, link: HTMLAnchorElement, path: string): void {
  const newTab = event.metaKey || event.ctrlKey || event.button === 1
  const { wikiTarget, wikiHeading } = link.dataset
  if (wikiTarget !== undefined) {
    void openWikiLink(wikiTarget, wikiHeading ?? null, path, newTab)
    return
  }
  const href = link.getAttribute('href') ?? ''
  if (href.startsWith('#')) {
    // Footnote ids repeat across cells. Never let a browser-wide hash jump to the wrong one.
    const target = link.closest('.nb-markdown')?.querySelector<HTMLElement>(`[id="${CSS.escape(href.slice(1))}"]`)
    if (target) {
      target.scrollIntoView({ block: 'nearest' })
      return
    }
  }
  if (href && !/^[a-z][a-z0-9+.-]*:|^\/\//i.test(href)) void openMarkdownLink(href, path, newTab)
}

/**
 * The Markdown parser maps blocks to source lines, even after stripping front
 * matter and comments. Match visible text in order inside that block so that
 * adjacent emphasis markers and repeated words don't shift the cursor.
 */
export function sourcePosition(source: string, event: MouseEvent): number | undefined {
  const target = event.target as HTMLElement
  source = source.replace(/\r\n?/g, '\n')
  const doc = Text.of(source.split('\n'))
  const td = target.closest('td, th')
  const table = td?.closest('table')
  if (td && table && td instanceof HTMLTableCellElement && td.parentElement instanceof HTMLTableRowElement) {
    const start = Number(table.dataset.sourceLine)
    if (start > 0 && start <= doc.lines) {
      const cell = cellOfTable(doc, { from: doc.line(start).from, to: doc.length }, td.parentElement.rowIndex, td.cellIndex)
      if (cell) return cell.from
    }
  }
  const block = target.closest<HTMLElement>('[data-source-line]')
  const number = Number(block?.dataset.sourceLine)
  if (!block || !(number >= 1 && number <= doc.lines)) return undefined
  const line = doc.line(number)
  const point = document.caretPositionFromPoint(event.clientX, event.clientY)
  if (!point || !block.contains(point.offsetNode)) return line.from
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
  let offset = line.from
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest('.katex, svg, button')) continue
    const text = node.textContent
    if (!text) continue
    const at = source.indexOf(text, offset)
    if (at < 0) continue
    if (node === point.offsetNode) return at + Math.min(point.offset, text.length)
    offset = at + text.length
  }
  return line.from
}
