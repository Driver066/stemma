import { EditorView } from '@codemirror/view'
import { Text as DocumentText } from '@codemirror/state'
import type { FindHit, FindRegion } from './find'

/** Source offsets in rendered Markdown and the styled spans of terminal output. */
function renderedRanges(root: HTMLElement, source: string): (hit: FindHit) => Range | null {
  const doc = DocumentText.of(source.split('\n'))
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const parts: { node: Node; from: number; to: number }[] = []
  let offset = 0
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest('.katex, svg, button, [aria-hidden="true"]')) continue
    const text = node.textContent
    if (!text) continue
    const line = Number(node.parentElement?.closest<HTMLElement>('[data-source-line]')?.dataset.sourceLine)
    if (line > 0 && line <= doc.lines) offset = Math.max(offset, doc.line(line).from)
    const from = source.indexOf(text, offset)
    if (from < 0) continue
    offset = from + text.length
    parts.push({ node, from, to: offset })
  }
  // Hits arrive in document order, so even a very long stream is visited once.
  let index = 0
  return ({ from, to }) => {
    while (index < parts.length && parts[index].to <= from) index++
    const first = parts[index]
    if (!first || first.from > from) return null
    let last = first
    while (last.to < to && parts[index + 1]?.from === last.to) last = parts[++index]
    if (last.to < to) return null
    const range = new Range()
    range.setStart(first.node, from - first.from)
    range.setEnd(last.node, to - last.from)
    return range
  }
}

/** Do not select text or reveal hidden markup while navigating the live editor. */
function editorRange(view: EditorView, { from, to, region }: FindHit): Range | null {
  if (to > view.state.doc.length || !view.visibleRanges.some((part) => part.from <= from && part.to >= to)) return null
  const start = view.domAtPos(from)
  const end = view.domAtPos(to)
  const range = new Range()
  range.setStart(start.node, start.offset)
  range.setEnd(end.node, end.offset)
  return range.toString() === region.text.slice(from, to).replace(/\n/g, '') ? range : null
}

function content(cell: HTMLElement, output: number): HTMLElement | null {
  if (output < 0) return cell.querySelector(':scope > .nb-body > .nb-markdown')
  return cell.querySelector<HTMLElement>('.nb-outputs > .nb-output:nth-child(' + (output + 1) + ')')
}

/** The output itself may scroll inside the notebook. Reveal the line in both. */
function showRange(range: Range, container: HTMLElement): void {
  for (let node = range.startContainer.parentElement; node; node = node.parentElement) {
    if (node.matches('.nb-text, .nb-outputs') || node === container) {
      const box = node.getBoundingClientRect()
      const line = range.getBoundingClientRect()
      if (line.top < box.top || line.bottom > box.bottom) node.scrollTop += line.top - box.top - box.height / 2
      if (line.left < box.left || line.right > box.right) node.scrollLeft += line.left - box.left - box.width / 2
    }
    if (node === container) break
  }
}

/** CSS highlights leave React, CodeMirror widgets and repeated notebook panes independent. */
function paint(name: string, ranges: Range[], priority: number): () => void {
  const highlight = CSS.highlights.get(name) ?? new Highlight()
  highlight.priority = priority
  for (const range of ranges) highlight.add(range)
  CSS.highlights.set(name, highlight)
  return () => {
    for (const range of ranges) highlight.delete(range)
    if (!highlight.size) CSS.highlights.delete(name)
  }
}

export function markHits(
  container: HTMLElement,
  views: Map<string, EditorView>,
  hits: FindHit[],
  active: FindHit,
  reveal: boolean,
  hidden: (value: boolean) => void
): () => void {
  const elements = new Map(Array.from(container.querySelectorAll<HTMLElement>(':scope > .nb-cell'), (cell) => [cell.dataset.cell, cell]))
  const target = elements.get(active.region.cell)
  const output = active.region.output
  const folded = output >= 0 && target?.querySelector<HTMLDetailsElement>('.nb-folded-outputs:not([open])')
  if (folded) folded.open = true
  let clear = (): void => {}
  let frame = 0
  let scrolled = !reveal
  const refresh = (): void => {
    clear()
    const others: Range[] = []
    let current: Range | null = null
    let region: FindRegion | undefined
    let locate: ((hit: FindHit) => Range | null) | undefined
    for (const hit of hits) {
      if (hit.region !== region) {
        region = hit.region
        const cell = elements.get(region.cell)
        const view = region.output === -1 && views.get(region.cell)
        const root = !view && cell && content(cell, region.output)
        locate = view ? (hit) => editorRange(view, hit) : root ? renderedRanges(root, region.text) : undefined
      }
      const range = locate?.(hit)
      if (hit === active) current = range ?? null
      else if (range) others.push(range)
    }
    const normal = paint('nb-find', others, 0)
    const selected = paint('nb-find-current', current ? [current] : [], 1)
    clear = () => { normal(); selected() }
    const visible = !!current?.getClientRects().length
    hidden(!visible || active.from === active.to)
    if (!scrolled && target) {
      scrolled = true
      const editor = output < 0 && views.get(active.region.cell)
      if (editor && active.from <= editor.state.doc.length) {
        editor.dispatch({ effects: EditorView.scrollIntoView(active.from, { y: 'nearest' }) })
      } else if (visible && current) {
        showRange(current, container)
      } else {
        ;(content(target, output) ?? target).scrollIntoView({ block: 'nearest' })
      }
    }
  }
  // CodeMirror remounts and recycles nodes as the viewport changes.
  const redraw = (): void => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(refresh)
  }
  const observer = new MutationObserver(redraw)
  observer.observe(container, { childList: true, subtree: true, characterData: true })
  redraw()
  return () => {
    observer.disconnect()
    cancelAnimationFrame(frame)
    clear()
    if (folded) folded.open = false
  }
}
