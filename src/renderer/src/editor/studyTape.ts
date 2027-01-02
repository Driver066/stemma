import { eraseMasks, paintMask } from './imageMasks'
import { isolateHistory } from '@codemirror/commands'
import { syntaxTree } from '@codemirror/language'
import { EditorSelection, Facet, MapMode, Prec, StateEffect, StateField } from '@codemirror/state'
import type { Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, keymap } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import type { EditingStyle } from '../../../shared/settings'
import { createChannel } from '../events'
import { recordEvent } from '../exercises/facts'
import { t } from '../i18n'
import { addTape, lineTools, tapeTargets } from './tapeRanges'
import { erasePairs, stylePairs } from './inlineStyles'
import type { Pair } from './inlineStyles'
import './studyTape.css'

export type TapeTool = 'tape' | 'erase' | 'format'
export const tapeControlsChanged = createChannel<void>()
const style = Facet.define<EditingStyle, EditingStyle>({ combine: (values) => values[0] })
const redraw = StateEffect.define<TapeTool | null>()

// Tables are block widgets. While erasing, expose their editable text so a
// sweep uses the same source positions as in ordinary Markdown.
export const formatErasing = StateField.define<boolean>({
  create: () => false,
  update(active, tr) {
    if (tr.state.readOnly || tr.startState.facet(style) !== tr.state.facet(style)) return false
    for (const effect of tr.effects) if (effect.is(redraw)) return effect.value === 'format'
    return active
  }
})
const hide = Decoration.replace({})
const painting = Decoration.mark({ class: 'cm-tape-painting' })

interface Stroke {
  listeners: AbortController
  anchor: number
  head: number
  x: number
  y: number
  hits: Map<number, Pair>
  masks: Set<HTMLElement>
  paint?: ReturnType<typeof paintMask>
}

/** A note's tools and temporary answers belong to its view, not the file
 * or its undo history. A stroke writes one ordinary edit on pointer-up. */
class TapeOverlay {
  tool: TapeTool | null = null
  revealed = false
  decorations: DecorationSet = Decoration.none
  private flipped = new Set<number>()
  private stroke: Stroke | null = null
  private targets = new Map<number, Pair>()

  constructor(private readonly view: EditorView) {
    this.draw()
    view.contentDOM.addEventListener('pointerdown', this.down, true)
  }

  destroy(): void {
    this.cancel()
    this.view.contentDOM.removeEventListener('pointerdown', this.down, true)
  }

  private cancel(): void {
    this.stroke?.listeners.abort()
    this.stroke?.paint?.cancel()
    this.stroke?.masks.forEach((cover) => delete cover.dataset.erasing)
    this.stroke = null
  }

  private refresh(): void {
    this.view.dispatch({ effects: redraw.of(this.tool) })
  }

  // A caret inside a strip exposes its source for editing. When explicitly
  // previewing, move just those carets out so they can't expose the answer.
  private preview(only?: number): void {
    const { state } = this.view
    if (state.readOnly || state.facet(style).startsWith('source')) return this.refresh()
    const { ranges, mainIndex } = state.selection
    const moved = ranges.map((range) => {
      if (!range.empty) return range
      const line = state.doc.lineAt(range.head)
      const hit = lineTools(state, line).tapes.find(({ from, to }) =>
        (only === undefined || from === only) && from < range.head && range.head < to)
      if (!hit) return range
      return EditorSelection.cursor(range.head - hit.from < hit.to - range.head ? hit.from : hit.to)
    })
    this.view.dispatch({ effects: redraw.of(this.tool), selection: EditorSelection.create(moved, mainIndex) })
  }

  choose(tool: TapeTool | null): void {
    if (this.view.state.readOnly) return
    this.cancel()
    this.tool = this.tool === tool ? null : tool
    if (this.tool) this.refresh()
    else this.preview()
    this.view.focus()
    tapeControlsChanged.publish()
  }

  toggleAll(): void {
    this.view.contentDOM.querySelectorAll('[data-mask][data-flipped]').forEach((el) => el.removeAttribute('data-flipped'))
    this.revealed = !this.revealed
    this.flipped.clear()
    this.preview()
    recordEvent(this.revealed ? 'tape:show' : 'tape:hide')
    tapeControlsChanged.publish()
  }

  update(update: ViewUpdate): void {
    const changedMode = update.startState.facet(style) !== update.state.facet(style) ||
      update.startState.readOnly !== update.state.readOnly
    if (changedMode) {
      this.tool = null
      this.revealed = false
      this.view.contentDOM.querySelectorAll('[data-mask][data-flipped]').forEach((el) => el.removeAttribute('data-flipped'))
      this.flipped.clear()
      queueMicrotask(() => tapeControlsChanged.publish())
    }
    if (update.docChanged || changedMode) this.cancel()
    if (update.docChanged && this.flipped.size) {
      const kept = new Set<number>()
      for (const at of this.flipped) {
        const next = update.changes.mapPos(at, 1, MapMode.TrackAfter)
        if (next !== null) kept.add(next)
      }
      this.flipped = kept
    }
    if (changedMode || update.docChanged || update.viewportChanged || update.selectionSet ||
      syntaxTree(update.startState) !== syntaxTree(update.state) ||
      update.transactions.some((tr) => tr.effects.some((e) => e.is(redraw)))) this.draw()
  }

  private draw(): void {
    const { state, visibleRanges } = this.view
    const mode = state.facet(style)
    const live = mode === 'live' || mode === 'live-marks'
    const marks: Range<Decoration>[] = []
    this.targets.clear()
    if (live || this.tool) {
      let seen = 0
      for (const visible of visibleRanges) {
        const last = state.doc.lineAt(visible.to).number
        for (let n = Math.max(seen + 1, state.doc.lineAt(visible.from).number); n <= last; n++) {
          seen = n
          const line = state.doc.line(n)
          if (!line.text.includes('%%tape%%')) continue
          const { tapes } = lineTools(state, line)
          for (const pair of tapes) {
            const { from, start, end, to } = pair
            const editing = !state.readOnly && !this.tool && state.selection.ranges.some((r) => r.empty && from < r.head && r.head < to)
            if (mode === 'live' && !editing) marks.push(hide.range(from, start), hide.range(end, to))
            const exposed = !live || editing || (this.revealed !== this.flipped.has(from))
            const pending = this.tool === 'erase' && this.stroke?.hits.has(from)
            const attributes = { 'data-tape': String(from), title: t(exposed ? 'tape.cover' : 'tape.reveal') }
            const name = pending ? 'erasing' : exposed ? 'open' : 'closed'
            marks.push(Decoration.mark({ class: 'cm-study-tape cm-tape-' + name, attributes }).range(start, end))
            if (this.tool === 'erase') this.targets.set(from, pair)
          }
        }
        if (this.tool === 'format') {
          for (const pair of stylePairs(state, syntaxTree(state), visible.from, visible.to)) {
            if (this.targets.has(pair.from)) continue
            this.targets.set(pair.from, pair)
            const pending = this.stroke?.hits.has(pair.from)
            marks.push(Decoration.mark({
              class: pending ? 'cm-tape-erasing' : 'cm-format-target',
              attributes: { 'data-erase-format': String(pair.from) }
            }).range(pair.start, pair.end))
          }
        }
      }
    }
    if (this.tool === 'tape' && this.stroke) {
      for (const { from, to } of tapeTargets(state, this.stroke.anchor, this.stroke.head)) marks.push(painting.range(from, to))
    }
    this.decorations = Decoration.set(marks, true)
  }

  // Sample the path between events too. A fast swipe can entirely skip a
  // short word. DOM hit testing follows wrapped and bidirectional text.
  private sweep(stroke: Stroke, x: number, y: number): void {
    const attr = this.tool === 'erase' ? 'data-tape' : 'data-erase-format'
    const dx = x - stroke.x, dy = y - stroke.y
    const count = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 4))
    for (let i = 1; i <= count; i++) {
      const hit = this.view.dom.ownerDocument.elementFromPoint(stroke.x + dx * i / count, stroke.y + dy * i / count)
      if (!hit || !this.view.contentDOM.contains(hit)) continue
      if (this.tool === 'erase' && hit instanceof HTMLElement && hit.hasAttribute('data-mask')) {
        stroke.masks.add(hit)
        hit.dataset.erasing = 'true'
      }
      for (let el: Element | null = hit; el && el !== this.view.contentDOM; el = el.parentElement) {
        if (!el.hasAttribute(attr)) continue
        const key = Number(el.getAttribute(attr))
        const pair = this.targets.get(key)
        if (pair) stroke.hits.set(key, pair)
      }
    }
    stroke.x = x
    stroke.y = y
  }

  private down = (event: PointerEvent): void => {
    if (event.button !== 0 || !event.isPrimary || event.ctrlKey || event.metaKey || event.altKey || this.stroke) return
    const { view, tool } = this
    const target = event.target
    if (!(target instanceof Element) || target.closest('.cm-content') !== view.contentDOM) return
    if (target.closest('button, input, textarea')) return
    const image = target.closest<HTMLElement>('.cm-embed-image')
    if (image && target.closest('.cm-image-resize')) return
    if (image && !tool && target.hasAttribute('data-mask')) {
      event.preventDefault()
      event.stopPropagation()
      target.toggleAttribute('data-flipped')
      return
    }
    // Reading View makes the whole content DOM read-only. Only exclude
    // embedded widgets, not that outer editor.
    const widget = target.closest('[contenteditable=false]')
    if (!image && widget && view.contentDOM.contains(widget) && widget !== view.contentDOM) return
    if (!tool) {
      const tape = target.closest<HTMLElement>('[data-tape]')
      if (!tape) return
      event.preventDefault()
      const from = Number(tape.dataset.tape)
      const show = tape.classList.contains('cm-tape-closed')
      if (show === this.revealed) this.flipped.delete(from)
      else this.flipped.add(from)
      this.preview(from)
      recordEvent('tape:flip')
      return
    }
    if (view.state.readOnly || !target.closest('.cm-line')) return
    if (image && tool === 'format') return
    const anchor = image ? view.posAtDOM(image) : view.posAtCoords({ x: event.clientX, y: event.clientY })
    if (anchor === null) return
    event.preventDefault()
    view.focus()
    const listeners = new AbortController()
    const stroke: Stroke = { anchor, head: anchor, x: event.clientX, y: event.clientY, hits: new Map(), masks: new Set(), listeners }
    if (image && tool === 'tape') {
      stroke.paint = paintMask(view, image, event)
      if (!stroke.paint) return
    }
    this.stroke = stroke
    const move = (e: PointerEvent): void => {
      if (e.pointerId !== event.pointerId) return
      if (stroke.paint) return stroke.paint.move(e)
      const before = stroke.hits.size, previous = stroke.head
      if (tool === 'tape') stroke.head = view.posAtCoords({ x: e.clientX, y: e.clientY }, false)
      else this.sweep(stroke, e.clientX, e.clientY)
      if (before !== stroke.hits.size || previous !== stroke.head) this.refresh()
    }
    const cancel = (): void => {
      this.cancel()
      this.refresh()
    }
    const finish = (e: PointerEvent): void => {
      if (e.pointerId !== event.pointerId) return
      move(e)
      const images = stroke.paint ? stroke.paint.change() : eraseMasks(view, stroke.masks)
      this.cancel()
      const spans = tool === 'tape' && !stroke.paint ? tapeTargets(view.state, anchor, stroke.head) : []
      if (view.state.readOnly || (!spans.length && !stroke.hits.size && !images.length)) return this.refresh()
      const changes = view.state.changes([tool === 'tape' ? addTape(spans) : erasePairs(stroke.hits.values()), ...images])
      view.dispatch({
        changes,
        // Keep the caret clear of image markup and let table previews return on exit.
        selection: image || tool === 'format' ? undefined : { anchor: changes.mapPos(stroke.head, stroke.head < anchor ? -1 : 1) },
        annotations: isolateHistory.of('full'), userEvent: 'input.tape'
      })
      if (stroke.paint && images.length) recordEvent('tape:image')
      recordEvent('tape:' + (tool === 'tape' ? 'add' : tool))
    }
    const options = { signal: listeners.signal, capture: true }
    window.addEventListener('pointermove', move, options)
    window.addEventListener('pointerup', finish, options)
    window.addEventListener('pointercancel', cancel, options)
    window.addEventListener('blur', cancel, options)
    move(event)
  }
}

export const tapeOverlay = ViewPlugin.fromClass(TapeOverlay, { decorations: (plugin) => plugin.decorations })

export function studyTape(mode: EditingStyle): Extension {
  return [
    style.of(mode), formatErasing, tapeOverlay,
    EditorView.editorAttributes.of((view) => {
      const plugin = view.plugin(tapeOverlay)
      const attrs: Record<string, string> = {}
      if (plugin?.tool) attrs['data-tape-tool'] = plugin.tool
      if (plugin?.revealed) attrs['data-images-open'] = 'true'
      return attrs
    }),
    Prec.highest(keymap.of([{ key: 'Escape', run(view) {
      const plugin = view.plugin(tapeOverlay)
      if (!plugin?.tool) return false
      plugin.choose(null)
      return true
    } }]))
  ]
}
