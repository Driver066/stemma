import type { Extension } from '@codemirror/state'
import { EditorSelection } from '@codemirror/state'
import { EditorView, ViewPlugin } from '@codemirror/view'
import type { ViewUpdate } from '@codemirror/view'
import { outlineOf } from '../../../shared/outline'
import type { OutlineHeading } from '../../../shared/outline'
import { appendHeading } from '../headingText'
import { translate } from '../i18n'
import { notePath } from './notePath'
import { plainLine } from './selectionLayer'

/**
 * A strip at the top of a note or LaTeX file that shows, once it is
 * scrolled, the headings the line at the top is under: Chapter 2 › Forces
 * › Friction. It covers the top of the text rather than pushing it down,
 * and only shows while the heading it ends with is out of sight above.
 * Each heading in it takes the editor there when clicked.
 */

/** The headings that `line` is under, outermost first. */
export function headingPathAt(headings: readonly OutlineHeading[], line: number): OutlineHeading[] {
  const path: OutlineHeading[] = []
  for (const heading of headings) {
    if (heading.line > line) break
    while (path.length > 0 && path[path.length - 1].level >= heading.level) path.pop()
    path.push(heading)
  }
  return path
}

/** How tall the strip is, in pixels, as the styles make it. */
const BAR_HEIGHT = 26
/** The padding at the left of a heading in the strip, as the styles give it. */
const CRUMB_PADDING = 5

export class HeadingPathView {
  private readonly bar: HTMLElement
  private headings: OutlineHeading[] | null = null
  /** The lines of the headings shown, to draw the strip again only when they change. */
  private shown = ''
  private frame = 0
  private readonly onScroll = (): void => this.schedule()

  constructor(private readonly view: EditorView, private readonly container?: HTMLElement) {
    this.bar = document.createElement('nav')
    this.bar.className = 'cm-heading-path'
    translate(this.bar, { 'aria-label': 'headingPath.label' })
    this.bar.hidden = true
    // Pressed without moving the cursor or taking the focus from the text.
    this.bar.addEventListener('mousedown', (event) => {
      const crumb = (event.target as HTMLElement).closest<HTMLElement>('[data-line]')
      event.preventDefault()
      if (crumb) this.go(Number(crumb.dataset.line))
    })
    const host = container ?? view.dom
    host.appendChild(this.bar)
    view.scrollDOM.addEventListener('scroll', this.onScroll, { passive: true })
    this.schedule()
  }

  update(update: ViewUpdate): void {
    if (update.docChanged) this.headings = null
    if (update.docChanged || update.geometryChanged || update.viewportChanged) this.schedule()
  }

  private schedule(): void {
    if (this.frame) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.draw()
    })
  }

  private draw(): void {
    const { view } = this
    this.headings ??= outlineOf(view.state.facet(notePath)(), view.state.doc.toString())
    const scroller = view.scrollDOM.getBoundingClientRect()
    // The line at the top, under where the strip is, whether or not it shows.
    const top = scroller.top + (this.container ? 0 : BAR_HEIGHT) - view.documentTop
    const block = top <= 0 ? null : view.lineBlockAtHeight(top)
    const line = block ? view.state.doc.lineAt(block.from).number : 0
    const path = line === 0 ? [] : headingPathAt(this.headings, line)
    // Only while the last heading of the path is out of sight above.
    const last = path[path.length - 1]
    const visible = last !== undefined && last.line < line
    const key = visible ? path.map((heading) => `${heading.line}:${heading.markup}`).join('\n') : ''
    if (!this.container) {
      // The strip starts where the text does, wherever the note's width puts
      // it: the text of a plain line, not of a nested callout's.
      const firstLine = plainLine(view) ?? view.contentDOM
      const textLeft = firstLine.getBoundingClientRect().left + (parseFloat(getComputedStyle(firstLine).paddingLeft) || 0)
      // Less the crumb's own padding, so that its words line up with the text.
      this.bar.style.paddingLeft = `${Math.max(4, textLeft - view.dom.getBoundingClientRect().left - CRUMB_PADDING)}px`
    }
    if (key === this.shown) return
    this.shown = key
    this.bar.hidden = !visible
    this.bar.replaceChildren()
    if (!visible) return
    path.forEach((heading, index) => {
      if (index > 0) {
        const separator = document.createElement('span')
        separator.className = 'cm-heading-path-separator'
        separator.textContent = '›'
        this.bar.append(separator)
      }
      const crumb = document.createElement('button')
      crumb.type = 'button'
      crumb.tabIndex = -1
      crumb.className = 'cm-heading-path-crumb'
      crumb.dataset.line = String(heading.line)
      crumb.dataset.level = String(heading.level)
      crumb.title = heading.text
      appendHeading(crumb, heading.markup)
      this.bar.append(crumb)
    })
  }

  /** Takes the editor to the heading on `line`, with the heading at the top. */
  private go(line: number): void {
    const { view } = this
    if (line < 1 || line > view.state.doc.lines) return
    const at = view.state.doc.line(line).from
    view.dispatch({
      selection: EditorSelection.cursor(at),
      effects: EditorView.scrollIntoView(at, { y: 'start', yMargin: 8 }),
      userEvent: 'select.reveal'
    })
    view.focus()
  }

  destroy(): void {
    cancelAnimationFrame(this.frame)
    this.view.scrollDOM.removeEventListener('scroll', this.onScroll)
    this.bar.remove()
  }
}

/** The heading path, for an editor that says which file it edits with `notePath`. */
export const headingPath: Extension = ViewPlugin.define((view) => new HeadingPathView(view))
