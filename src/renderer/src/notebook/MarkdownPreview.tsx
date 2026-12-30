import { Text } from '@codemirror/state'
import { memo, useLayoutEffect, useRef } from 'react'
import type { MouseEvent } from 'react'
import { t } from '../i18n'
import type { MarkdownLayout } from './markdownLayout'
import { mountCellPlot, type plotBlocks } from '../editor/plotPreview'
import { codeLanguage } from '../editor/languages'
import { highlightCpp, highlighted, highlightJava, highlightPython } from '../editor/staticHighlight'
import { cellOfTable } from '../editor/tablePlaces'
import { openMarkdownLink, openWikiLink } from '../links/openLink'
import type { NotebookCell } from '../../../shared/notebook'
import type { RenderContext } from '../print/renderNote'
import { drawStructures, renderMarkdown } from './markdown'

/** Reuse the same syntax colors as the notebook's static code previews.
 * Keep the exact fence lines so that a DOM text offset is a source offset. */
function showFences(host: HTMLElement, source: string): void {
  const fences = host.querySelectorAll<HTMLElement>('.nb-fence > pre > code')
  if (!fences.length) return
  const lines = source.split(/\r\n?|\n/)
  for (const code of fences) {
    const { sourceLine, sourceEnd, info } = code.closest<HTMLElement>('.nb-fence')!.dataset
    const block = lines.slice(Number(sourceLine) - 1, Number(sourceEnd))
    const first = block.shift() ?? ''
    const last = /^[ \t>]*(?:`{3,}|~{3,})\s*$/.test(block.at(-1) ?? '') ? block.pop() : undefined
    const description = codeLanguage(info ?? '')
    const language = description?.name
    const highlight = language === 'python' ? highlightPython : language === 'java' ? highlightJava : language === 'cpp' ? highlightCpp : null
    const middle = block.join('\n')
    const content = document.createElement('span')
    if (highlight) content.innerHTML = highlight(middle)
    else {
      content.textContent = middle
      // The rest use the same on-demand parsers as fences in a note.
      if (description) void description.load().then(({ language }) => {
        if (content.isConnected) content.innerHTML = highlighted(middle, language.parser)
      }).catch(() => { /* Keep the unstyled code when a language fails to load. */ })
    }
    code.replaceChildren(content)
    const delimiter = (text: string): HTMLElement => {
      const span = document.createElement('span')
      span.className = 'nb-code-mark'
      span.textContent = text
      return span
    }
    code.prepend(delimiter(first + (block.length ? '\n' : '')))
    if (last !== undefined) code.append(delimiter('\n' + last))
  }
}

type Plots = ReturnType<typeof plotBlocks>

/** Keep static figures for distant cells and for reading. Only mount the
 * interactive widget near the viewport, and release its canvas on exit. */
function showPlots(host: HTMLElement, source: string, plots: Plots): () => void {
  const doc = Text.of(source.split(/\r\n?|\n/))
  const mounted = new Map<Element, () => void>()
  const byLine = new Map(plots.map((block) => [doc.lineAt(block.lineFrom).number, block]))
  const mount = (target: HTMLElement): void => {
    if (mounted.has(target) || !target.isConnected) return
    const block = byLine.get(Number(target.parentElement?.dataset.sourceLine))
    if (!block?.closed) return
    const still = [...target.childNodes]
    target.replaceChildren()
    target.style.height = ''
    const stop = mountCellPlot(target, block)
    mounted.set(target, () => {
      const height = target.offsetHeight
      if (height) target.style.height = height + 'px'
      stop()
      target.replaceChildren(...still)
    })
  }
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!(target instanceof HTMLElement)) continue
      if (isIntersecting) mount(target)
      else {
        mounted.get(target)?.()
        mounted.delete(target)
      }
    }
  }, { rootMargin: '640px' })
  for (const figure of host.querySelectorAll<HTMLElement>('.nb-fence > figure.plot')) {
    // During a cell handoff an observer would paint the smaller PDF figure
    // for one frame. Mount visible plots before that first paint.
    const box = figure.getBoundingClientRect()
    if (box.height && box.bottom >= 0 && box.top <= window.innerHeight) mount(figure)
    observer.observe(figure)
  }
  return () => {
    observer.disconnect()
    for (const stop of mounted.values()) stop()
  }
}

interface PreviewProps {
  plots?: Plots
  layout: MarkdownLayout
  cell: NotebookCell
  path: string
  readOnly: boolean
  context(id: string): Partial<RenderContext>
}

/** Only rebuild the HTML and diagram observers when the rendered cell changes. */
export const MarkdownPreview = memo(function MarkdownPreview({ cell, path, readOnly, context, layout, plots }: PreviewProps) {
  const html = renderMarkdown(cell.source, path, cell.rest.attachments ?? {}, { ...context(cell.id), liveCell: !readOnly })
  const host = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = host.current!
    if (!readOnly) showFences(element, cell.source)
    const saveLayout = layout.preview(element, cell.source)
    const stop = drawStructures(element)
    const release = !readOnly && plots?.length ? showPlots(element, cell.source, plots) : undefined
    return () => {
      saveLayout()
      release?.()
      stop?.()
    }
  }, [html, readOnly, cell.source, layout, plots])
  useLayoutEffect(() => {
    for (const box of host.current!.querySelectorAll<HTMLInputElement>('input[data-task-line]')) {
      box.disabled = readOnly
    }
  }, [html, readOnly])
  const placeholder = !readOnly && !cell.source.trim() ? t('notebook.markdownPlaceholder') : undefined
  return <div className="nb-markdown" data-live={!readOnly || undefined} ref={host} data-placeholder={placeholder} dangerouslySetInnerHTML={{ __html: html }} />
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
  const point = document.caretPositionFromPoint(event.clientX, event.clientY)
  const block = target.closest<HTMLElement>('.nb-fence') ?? target.closest<HTMLElement>('[data-source-line]')
  const number = Number(block?.dataset.sourceLine)
  if (!block || !Number.isInteger(number) || number < 1 || number > doc.lines) return undefined
  const line = doc.line(number)

  if (target.closest('figure.plot')) return doc.line(Math.min(number + 1, doc.lines)).from
  // Fence text includes the actual delimiters. A DOM range counts the same
  // UTF-16 units as CodeMirror, including line breaks between highlighted runs.
  const code = target.closest('pre')?.querySelector('code')
  if (code && block.classList.contains('nb-fence')) {
    if (point && code.contains(point.offsetNode)) {
      const range = document.createRange()
      range.setStart(code, 0)
      range.setEnd(point.offsetNode, point.offset)
      return Math.min(doc.length, line.from + range.toString().length)
    }
    return doc.line(Math.min(number + 1, doc.lines)).from
  }
  if (block.classList.contains('math-block')) {
    return line.from + Math.max(0, line.text.indexOf('$$')) + 2
  }

  let root = block
  let start = line.from
  let end = doc.length
  const td = target.closest('td, th')
  if (td instanceof HTMLTableCellElement && td.parentElement instanceof HTMLTableRowElement) {
    const table = td.closest<HTMLElement>('.nb-table, table[data-source-line]')
    const first = Number(table?.dataset.sourceLine)
    if (first > 0 && first <= doc.lines) {
      const cell = cellOfTable(doc, { from: doc.line(first).from, to: doc.length }, td.parentElement.rowIndex, td.cellIndex)
      if (cell) {
        root = td
        start = cell.from
        end = cell.to
      }
    }
  }
  // A rendered break can be an inline tag or an actual newline. Only the
  // latter moves past indentation and quote prefixes on the next line.
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode(node) {
      if (node instanceof Element) {
        if (node.matches('svg, button, input')) return NodeFilter.FILTER_REJECT
        return node.matches('br, [data-cell-latex]') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
      }
      return node.parentElement?.closest('[data-cell-latex]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    }
  })
  let offset = start
  let fallback = start
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof HTMLBRElement) {
      const tag = node.dataset.cellBreak
      if (tag) {
        const at = source.indexOf(tag, offset)
        if (at >= 0 && at + tag.length <= end) offset = at + tag.length
        continue
      }
      const next = source.indexOf('\n', offset)
      if (next >= 0 && next < end) {
        const prefix = /^(?:[ \t]*>[ \t]?)+/.exec(doc.lineAt(next + 1).text)?.[0] ?? ''
        offset = next + 1 + prefix.length
      }
      continue
    }
    const latex = node instanceof HTMLElement ? node.dataset.cellLatex : undefined
    const mark = node instanceof HTMLElement && node.querySelector('.katex-display') ? '$$' : '$'
    const raw = node.textContent ?? ''
    const text = latex !== undefined ? mark + latex + mark : raw.replace(/^\n/, '')
    if (!text) continue
    const at = source.indexOf(text, offset)
    if (at < 0 || at + text.length > end) continue
    if (offset === start) fallback = at
    if (latex !== undefined && node.contains(target)) return at + mark.length
    if (point?.offsetNode === node) return at + Math.max(0, Math.min(point.offset - (raw.length - text.length), text.length))
    offset = at + text.length
  }
  return fallback
}
