import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import { EditorView, ViewPlugin } from '@codemirror/view'
import type { ViewUpdate } from '@codemirror/view'
import type { SyntaxNode, Tree } from '@lezer/common'
import { isNoMove, moveBlock } from '../../../shared/blockMove'
import type { DropPlace, MovedBlock } from '../../../shared/blockMove'
import { t } from '../i18n'
import { shownRange } from './previewEditor'
import { isReading } from './reading'

/**
 * A handle beside the block under the pointer, in the live modes: dragging
 * it moves the block, shown by a line where it would go. A block is one of
 * the note's top level (a paragraph, a heading, a list, a quote or callout,
 * a code block, a formula, a table), or an item of a list, which moves with
 * what is indented under it, among the items of any list (blockMove.ts).
 */

interface Hovered {
  block: MovedBlock
  /** Where the block starts in the note. */
  from: number
}

interface Place extends DropPlace {
  /** How far down the note it is, from the top of the document, in pixels. */
  top: number
  /** Where on the screen its line starts, for an item: where the items it goes among start. */
  left: number | null
}

/** The note's syntax tree, all of it when it can be had quickly. */
function fullTree(state: EditorState): Tree {
  return ensureSyntaxTree(state, state.doc.length, 50) ?? syntaxTree(state)
}

function inQuote(node: SyntaxNode): boolean {
  for (let at: SyntaxNode | null = node.parent; at; at = at.parent) if (at.name === 'Blockquote') return true
  return false
}

/** The last line of a node, not counting a line break it ends with. */
function lastLine(state: EditorState, node: SyntaxNode): number {
  const end = node.to > node.from && state.doc.sliceString(node.to - 1, node.to) === '\n' ? node.to - 1 : node.to
  return state.doc.lineAt(end).number - 1
}

/** The block at `pos`: the innermost item of a list there, or else the top-level block. */
export function blockAt(state: EditorState, pos: number): Hovered | null {
  const tree = syntaxTree(state)
  let item: SyntaxNode | null = null
  let top: SyntaxNode | null = null
  // What the line starts with, which is in its block wherever on the line the pointer is.
  const lineOf = state.doc.lineAt(pos)
  const start = lineOf.from + (/^\s*/.exec(lineOf.text)?.[0].length ?? 0)
  if (start >= lineOf.to && lineOf.text.trim() === '') return null
  for (let node: SyntaxNode | null = tree.resolveInner(start, 1); node; node = node.parent) {
    if (!item && node.name === 'ListItem' && !inQuote(node)) item = node
    if (node.parent?.name === 'Document') top = node
  }
  const chosen = item ?? top
  if (!chosen || chosen.name === 'FrontMatter') return null
  const line = state.doc.lineAt(chosen.from)
  return {
    from: line.from,
    block: {
      kind: item ? 'item' : 'block',
      first: line.number - 1,
      last: lastLine(state, chosen),
      indent: item ? chosen.from - line.from : 0
    }
  }
}

/** The places where `block` can go, in order down the note. */
function placesFor(view: EditorView, block: MovedBlock): Place[] {
  const { state } = view
  const tree = fullTree(state)
  const places: Place[] = []
  const seen = new Set<string>()
  const add = (line: number, indent: number, marker: number | null = null, end = false): void => {
    const key = `${line}:${indent}:${end}`
    if (seen.has(key)) return
    seen.add(key)
    const top =
      line >= state.doc.lines ? view.lineBlockAt(state.doc.length).bottom : view.lineBlockAt(state.doc.line(line + 1).from).top
    // The blank before the items it goes among, tabs and all.
    const prefix = marker === null ? undefined : state.doc.sliceString(marker - indent, marker)
    places.push({ line, indent, prefix, end, top, left: marker === null ? null : (view.coordsAtPos(marker)?.left ?? null) })
  }
  if (block.kind === 'block') {
    let start = 0
    const top = tree.topNode
    for (let child = top.firstChild; child; child = child.nextSibling) {
      // Nothing goes above the properties.
      if (child.name === 'FrontMatter') {
        start = lastLine(state, child) + 1
        continue
      }
      const line = state.doc.lineAt(child.from).number - 1
      if (line >= start) add(line, 0)
    }
    add(state.doc.lines, 0)
  } else {
    tree.iterate({
      enter(ref) {
        if (ref.name === 'Blockquote' || ref.name === 'FencedCode') return false
        if (ref.name === 'ListItem') {
          const line = state.doc.lineAt(ref.from)
          add(line.number - 1, ref.from - line.from, ref.from)
        } else if (ref.name === 'BulletList' || ref.name === 'OrderedList') {
          const last = ref.node.lastChild
          if (last?.name === 'ListItem') {
            const line = state.doc.lineAt(last.from)
            add(lastLine(state, ref.node) + 1, last.from - line.from, last.from, true)
          }
        }
        return undefined
      }
    })
  }
  return places.sort((a, b) => a.top - b.top || a.indent - b.indent)
}

const HANDLE_HEIGHT = 20
const GRIP =
  '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">' +
  [4, 8, 12].map((y) => `<circle cx="6" cy="${y}" r="1.2"/><circle cx="10" cy="${y}" r="1.2"/>`).join('') +
  '</svg>'

class BlockDrag {
  readonly handle: HTMLElement
  readonly indicator: HTMLElement
  hovered: Hovered | null = null
  dragging = false

  constructor(readonly view: EditorView) {
    this.handle = document.createElement('div')
    this.handle.className = 'cm-block-handle'
    this.handle.innerHTML = GRIP
    this.handle.title = t('editor.dragBlock')
    this.handle.setAttribute('aria-hidden', 'true')
    this.indicator = document.createElement('div')
    this.indicator.className = 'cm-block-drop'
    view.dom.append(this.handle, this.indicator)
    this.handle.addEventListener('pointerdown', (event) => this.start(event))
    // On the whole editor, so that the handle stays while the pointer goes to it.
    view.dom.addEventListener('mousemove', this.onMove)
    view.dom.addEventListener('mouseleave', this.onLeave)
    // While scrolling, the handle would point at what has moved away.
    view.scrollDOM.addEventListener('scroll', this.onLeave)
  }

  private readonly onMove = (event: MouseEvent): void => this.follow(event.clientX, event.clientY)
  private readonly onLeave = (): void => this.hide()

  /**
   * True when blocks can be moved: the note can be edited, and all of it is
   * shown (not one section of it, as in a link's preview).
   */
  get enabled(): boolean {
    const { state } = this.view
    return !state.readOnly && !isReading(state) && state.field(shownRange, false) === undefined
  }

  hide(): void {
    if (this.dragging) return
    this.hovered = null
    this.handle.classList.remove('cm-block-handle-shown')
  }

  /** Shows the handle beside the block at the height of `clientY`. */
  follow(clientX: number, clientY: number): void {
    if (this.dragging) return
    const { view } = this
    const content = view.contentDOM.getBoundingClientRect()
    if (!this.enabled || clientY < content.top || clientY > content.bottom || clientX > content.right) return this.hide()
    // The heading path overlays the top of the scroller when visible.
    const viewport = view.scrollDOM.getBoundingClientRect()
    const path = view.dom.querySelector(':scope > .cm-heading-path:not([hidden])')
    const visibleTop = Math.max(viewport.top, path?.getBoundingClientRect().bottom ?? viewport.top)
    if (clientY < visibleTop || clientY > viewport.bottom) return this.hide()
    const pos = view.posAtCoords({ x: Math.max(content.left + 30, Math.min(clientX, content.right - 4)), y: clientY }, false)
    const hovered = blockAt(view.state, pos)
    if (!hovered) return this.hide()
    const line = view.lineBlockAt(hovered.from)
    const lineHeight = Math.min(line.height, view.defaultLineHeight)
    // The handle lives outside the scroller. Keep it beside the visible
    // part of a tall block, without covering the tabs or the next block.
    const docTop = view.documentTop
    const top = Math.max(visibleTop, docTop + line.top + (lineHeight - HANDLE_HEIGHT) / 2)
    if (top + HANDLE_HEIGHT > viewport.bottom) return this.hide()
    if (docTop + line.top < visibleTop) {
      const last = view.state.doc.line(hovered.block.last + 1)
      if (docTop + view.lineBlockAt(last.from).bottom < top + HANDLE_HEIGHT) return this.hide()
    }
    this.hovered = hovered
    const editor = view.dom.getBoundingClientRect()
    // The line numbers sit immediately before the text column. Keep the
    // handle outside both, or in the line's padding when the margin is narrow.
    const gutter = view.contentDOM.previousElementSibling
    const edge = gutter?.classList.contains('cm-gutters') ? gutter.getBoundingClientRect().left : content.left
    let left = edge - editor.left >= 24 ? edge - 22 : content.left + 5
    if (hovered.block.kind === 'item') {
      const marker = view.coordsAtPos(hovered.from + hovered.block.indent)
      if (marker) left = marker.left - 20
    }
    this.handle.style.top = `${top - editor.top}px`
    this.handle.style.left = `${left - editor.left}px`
    this.handle.classList.add('cm-block-handle-shown')
  }

  start(event: PointerEvent): void {
    const hovered = this.hovered
    if (event.button !== 0 || !hovered || !this.enabled) return
    event.preventDefault()
    event.stopPropagation()
    const { view, handle, indicator } = this
    handle.setPointerCapture(event.pointerId)
    this.dragging = true
    view.dom.classList.add('cm-block-dragging')
    const lines = view.state.doc.toString().split('\n')
    const places = placesFor(view, hovered.block)
    let chosen: Place | null = null
    let pointerY = event.clientY
    let pointerX = event.clientX
    let scrolling = 0

    const choose = (): void => {
      const y = pointerY - view.documentTop
      chosen = null
      let distance = Infinity
      for (const place of places) {
        const gap = Math.abs(place.top - y)
        // At one height, as the end of a sublist and the next item of its
        // list, the one whose items start nearest the pointer.
        const tie = chosen !== null && Math.abs(gap - distance) < 1
        if (tie) {
          const sideways = (option: Place): number => (option.left === null ? Infinity : Math.abs(option.left - pointerX))
          if (sideways(place) < sideways(chosen as Place)) chosen = place
        } else if (gap < distance) {
          distance = gap
          chosen = place
        }
      }
      if (!chosen || isNoMove(lines, hovered.block, chosen)) {
        indicator.classList.remove('cm-block-drop-shown')
        return
      }
      const editor = view.dom.getBoundingClientRect()
      const content = view.contentDOM.getBoundingClientRect()
      const at = chosen.line < view.state.doc.lines ? view.state.doc.line(chosen.line + 1).from + chosen.indent : null
      const left = at !== null && chosen.indent > 0 ? (view.coordsAtPos(at)?.left ?? content.left + 24) : content.left + 24
      indicator.style.top = `${view.documentTop + chosen.top - editor.top - 1}px`
      indicator.style.left = `${left - editor.left}px`
      indicator.style.width = `${Math.max(40, content.right - 24 - left)}px`
      indicator.classList.add('cm-block-drop-shown')
    }
    // Near the top or bottom of the editor, the note scrolls.
    const scroll = (): void => {
      const box = view.scrollDOM.getBoundingClientRect()
      const by = pointerY < box.top + 40 ? -12 : pointerY > box.bottom - 40 ? 12 : 0
      if (by !== 0) {
        view.scrollDOM.scrollTop += by
        choose()
      }
      scrolling = requestAnimationFrame(scroll)
    }
    scrolling = requestAnimationFrame(scroll)

    const move = (moved: PointerEvent): void => {
      pointerY = moved.clientY
      pointerX = moved.clientX
      choose()
    }
    const stop = (drop: boolean): void => {
      cancelAnimationFrame(scrolling)
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', up)
      handle.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key, true)
      this.dragging = false
      view.dom.classList.remove('cm-block-dragging')
      indicator.classList.remove('cm-block-drop-shown')
      this.hide()
      if (drop && chosen) this.drop(lines, hovered.block, chosen)
    }
    const up = (): void => stop(true)
    const cancel = (): void => stop(false)
    const key = (pressed: KeyboardEvent): void => {
      if (pressed.key !== 'Escape') return
      pressed.preventDefault()
      pressed.stopPropagation()
      stop(false)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', up)
    handle.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key, true)
  }

  drop(lines: string[], block: MovedBlock, place: DropPlace): void {
    const { view } = this
    // The note may have changed while dragging, as when it was saved elsewhere.
    if (view.state.doc.toString() !== lines.join('\n')) return
    const result = moveBlock(lines, block, place)
    if (!result) return
    const before = lines.join('\n')
    const after = result.lines.join('\n')
    // One change, from where the two first differ to where they last do.
    let start = 0
    while (start < before.length && start < after.length && before[start] === after[start]) start++
    let endBefore = before.length
    let endAfter = after.length
    while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) {
      endBefore--
      endAfter--
    }
    view.dispatch({
      changes: { from: start, to: endBefore, insert: after.slice(start, endAfter) },
      userEvent: 'move.drop'
    })
  }

  update(update: ViewUpdate): void {
    if (update.docChanged || update.geometryChanged) this.hide()
  }

  destroy(): void {
    this.view.dom.removeEventListener('mousemove', this.onMove)
    this.view.dom.removeEventListener('mouseleave', this.onLeave)
    this.view.scrollDOM.removeEventListener('scroll', this.onLeave)
    this.handle.remove()
    this.indicator.remove()
  }
}

/** Handles that move a note's blocks, for the live modes. */
export const blockDrag = [
  ViewPlugin.fromClass(BlockDrag),
  EditorView.baseTheme({
    '.cm-block-handle': {
      position: 'absolute',
      zIndex: '5',
      width: '18px',
      height: `${HANDLE_HEIGHT}px`,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: '4px',
      color: 'var(--text-faint)',
      fill: 'currentColor',
      cursor: 'grab',
      opacity: '0',
      pointerEvents: 'none',
      transition: 'opacity 120ms',
      touchAction: 'none'
    },
    '.cm-block-handle-shown': { opacity: '1', pointerEvents: 'auto' },
    '.cm-block-handle:hover': { backgroundColor: 'var(--hover)', color: 'var(--text-muted)' },
    '&.cm-block-dragging, &.cm-block-dragging .cm-block-handle': { cursor: 'grabbing' },
    '&.cm-block-dragging .cm-content': { userSelect: 'none' },
    '.cm-block-drop': {
      position: 'absolute',
      zIndex: '5',
      height: '2px',
      borderRadius: '1px',
      backgroundColor: 'var(--accent)',
      pointerEvents: 'none',
      display: 'none'
    },
    '.cm-block-drop-shown': { display: 'block' }
  })
]
