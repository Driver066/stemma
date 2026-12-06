import { syntaxTree } from '@codemirror/language'
import { StateField } from '@codemirror/state'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import katex from '../katex'
import { isPlotFence, plotProblemText } from '../../../shared/plot/messages'
import { readPlot } from '../../../shared/plot/read'
import type { Param, PlotSpec } from '../../../shared/plot/read'
import { buildScene } from '../../../shared/plot/scene'
import type { PlotView, Scene } from '../../../shared/plot/scene'
import { plainName, sceneSvg } from '../../../shared/plot/svg'
import { symbolLatex } from '../../../shared/symbolic'
import { t } from '../i18n'

/**
 * Draws the ```plot blocks of a note in place: the picture replaces the
 * block while the cursor is elsewhere, and shows below its lines while they
 * are edited. Sliders change the parameters: the picture follows as one is
 * dragged, and the new value is written into the block when it is let go.
 * Dragging the picture moves it, pinching or ⌘-scrolling zooms; neither
 * changes the note.
 */

interface Block {
  /** From the opening fence to the end of the closing one. */
  from: number
  to: number
  /** Where each line of the block's source starts in the note. */
  lineStarts: number[]
  source: string
  closed: boolean
}

function plotBlocks(state: EditorState): Block[] {
  const blocks: Block[] = []
  const { doc } = state
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name !== 'FencedCode') return
      const info = node.node.getChild('CodeInfo')
      if (!info || !isPlotFence(doc.sliceString(info.from, info.to))) return false
      const first = doc.lineAt(node.from)
      // Only blocks of their own, not in a quote or a list.
      if (first.from !== node.from) return false
      const marks = node.node.getChildren('CodeMark')
      const closed = marks.length >= 2
      const last = closed ? doc.lineAt(node.to).number - 1 : doc.lineAt(node.to).number
      const lineStarts: number[] = []
      const lines: string[] = []
      for (let number = first.number + 1; number <= last; number++) {
        const line = doc.line(number)
        lineStarts.push(line.from)
        lines.push(line.text)
      }
      blocks.push({ from: node.from, to: node.to, lineStarts, source: lines.join('\n'), closed })
      return false
    }
  })
  return blocks
}

/** Where the cursor goes to edit a block: the end of its first line of source. */
function editAt(view: EditorView, block: Block): void {
  const line = view.state.doc.lineAt(block.lineStarts[0] ?? block.from)
  view.dispatch({ selection: { anchor: block.lineStarts.length > 0 ? line.to : block.from }, scrollIntoView: false })
  view.focus()
}

/** The step of a slider: 1, 2 or 5 times a power of ten, about a two-hundredth of its range. */
function sliderStep(param: Param): number {
  const raw = (param.max - param.min) / 200
  const power = Math.pow(10, Math.floor(Math.log10(raw)))
  for (const step of [1, 2, 5]) if (step * power >= raw) return step * power
  return 10 * power
}

/** A slider's value as it is written into the block. */
export function writtenValue(value: number, step: number): string {
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9))
  const rounded = Math.round(value / step) * step
  const text = rounded.toFixed(decimals).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
  return text === '-0' ? '0' : text
}

function tex(latex: string): string {
  return katex.renderToString(latex, { throwOnError: false, strict: 'ignore', trust: false, output: 'html' })
}

/** What is kept of a picture while it is shown again: where it was moved and zoomed to. */
type Place = { view: PlotView; height: number }
const places = new WeakMap<EditorView, Map<string, Place>>()

/** The places of the pictures of one editor, so that another note's plots never take them. */
function placesOf(view: EditorView): Map<string, Place> {
  let found = places.get(view)
  if (!found) places.set(view, (found = new Map()))
  return found
}

/** A plot's source without the values of its sliders, which change while it stays where it was moved. */
function placeKey(source: string, spec: PlotSpec): string {
  const lines = source.split('\n')
  for (const param of [...spec.params].sort((a, b) => b.valueFrom - a.valueFrom)) {
    const line = lines[param.line]
    if (line !== undefined) lines[param.line] = line.slice(0, param.valueFrom) + '#' + line.slice(param.valueTo)
  }
  return lines.join('\n')
}

function remember(remembered: Map<string, Place>, key: string, place: Place): void {
  remembered.delete(key)
  remembered.set(key, place)
  if (remembered.size > 50) remembered.delete(remembered.keys().next().value as string)
}

class PlotWidget extends WidgetType {
  constructor(
    readonly block: Block,
    /** Shown below the source being edited, rather than in its place. */
    readonly preview: boolean
  ) {
    super()
  }

  eq(other: PlotWidget): boolean {
    return other.block.source === this.block.source && other.preview === this.preview && other.block.from === this.block.from
  }

  toDOM(view: EditorView): HTMLElement {
    const root = document.createElement('div')
    root.className = 'cm-plot' + (this.preview ? ' cm-plot-preview' : '')
    this.fill(root, view)
    return root
  }

  updateDOM(dom: HTMLElement, view: EditorView): boolean {
    if (dom.classList.contains('cm-plot-preview') !== this.preview) return false
    this.fill(dom, view)
    return true
  }

  ignoreEvent(): boolean {
    return true
  }

  private fill(root: HTMLElement, view: EditorView): void {
    root.replaceChildren()
    const spec = readPlot(this.block.source)
    const values: Record<string, number> = {}
    const key = placeKey(this.block.source, spec)
    const remembered = placesOf(view)
    let place = remembered.get(key) ?? null

    const figure = document.createElement('div')
    figure.className = 'cm-plot-figure'
    const readout = document.createElement('div')
    readout.className = 'cm-plot-readout'
    const reset = document.createElement('button')
    reset.type = 'button'
    reset.className = 'cm-plot-reset'
    reset.textContent = '⟲'
    reset.title = t('plot.reset')
    reset.hidden = place === null
    let scene: Scene = buildScene(spec)
    const draw = (): void => {
      scene = buildScene(spec, place ? { values, view: place.view, height: place.height } : { values })
      figure.innerHTML = sceneSvg(scene)
      figure.append(readout, reset)
    }
    draw()

    // Moving and zooming.
    let drag: { x: number; y: number; view: PlotView } | null = null
    const svgScale = (): number => scene.width / (figure.querySelector('svg')?.getBoundingClientRect().width || scene.width)
    figure.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || (event.target as HTMLElement).closest('button')) return
      drag = { x: event.clientX, y: event.clientY, view: scene.view }
      figure.setPointerCapture(event.pointerId)
      event.preventDefault()
    })
    figure.addEventListener('pointermove', (event) => {
      const box = figure.querySelector('svg')?.getBoundingClientRect()
      if (box) {
        const fx = (event.clientX - box.left) / box.width
        const fy = (event.clientY - box.top) / box.height
        const x = scene.view.x0 + fx * (scene.view.x1 - scene.view.x0)
        const y = scene.view.y1 - fy * (scene.view.y1 - scene.view.y0)
        readout.textContent = `${plainName(scene.horizontal)} = ${short(x)}, ${plainName(scene.vertical)} = ${short(y)}`
      }
      if (!drag) return
      const scale = svgScale()
      const dx = ((event.clientX - drag.x) * scale * (drag.view.x1 - drag.view.x0)) / scene.width
      const dy = ((event.clientY - drag.y) * scale * (drag.view.y1 - drag.view.y0)) / scene.height
      place = { view: { x0: drag.view.x0 - dx, x1: drag.view.x1 - dx, y0: drag.view.y0 + dy, y1: drag.view.y1 + dy }, height: scene.height }
      remember(remembered, key, place)
      reset.hidden = false
      draw()
    })
    figure.addEventListener('pointerleave', () => {
      readout.textContent = ''
    })
    const endDrag = (): void => {
      drag = null
    }
    figure.addEventListener('pointerup', endDrag)
    figure.addEventListener('pointercancel', endDrag)
    figure.addEventListener(
      'wheel',
      (event) => {
        // A pinch on a trackpad comes as a wheel with Ctrl; plain scrolling scrolls the note.
        if (!event.ctrlKey && !event.metaKey) return
        event.preventDefault()
        const box = figure.querySelector('svg')?.getBoundingClientRect()
        if (!box) return
        const fx = (event.clientX - box.left) / box.width
        const fy = (event.clientY - box.top) / box.height
        const factor = Math.exp(Math.max(-0.5, Math.min(0.5, event.deltaY * 0.01)))
        const v = scene.view
        const cx = v.x0 + fx * (v.x1 - v.x0)
        const cy = v.y1 - fy * (v.y1 - v.y0)
        place = {
          view: { x0: cx - (cx - v.x0) * factor, x1: cx + (v.x1 - cx) * factor, y0: cy - (cy - v.y0) * factor, y1: cy + (v.y1 - cy) * factor },
          height: scene.height
        }
        remember(remembered, key, place)
        reset.hidden = false
        draw()
      },
      { passive: false }
    )
    reset.addEventListener('click', () => {
      place = null
      remembered.delete(key)
      reset.hidden = true
      draw()
    })
    figure.addEventListener('dblclick', () => editAt(view, this.block))
    root.append(figure)

    if (spec.params.length > 0) root.append(this.sliders(view, spec, values, draw))
    const notes = this.notes(view, spec, scene)
    if (notes) root.append(notes)
    if (!this.preview) {
      const edit = document.createElement('button')
      edit.type = 'button'
      edit.className = 'cm-plot-edit'
      edit.textContent = t('plot.edit')
      edit.addEventListener('mousedown', (event) => {
        event.preventDefault()
        editAt(view, this.block)
      })
      root.append(edit)
    }
  }

  private sliders(view: EditorView, spec: PlotSpec, values: Record<string, number>, draw: () => void): HTMLElement {
    const box = document.createElement('div')
    box.className = 'cm-plot-sliders'
    for (const param of spec.params) {
      const step = sliderStep(param)
      const row = document.createElement('label')
      row.className = 'cm-plot-slider'
      const name = document.createElement('span')
      name.className = 'cm-plot-slider-name'
      name.innerHTML = tex(symbolLatex(param.name))
      const input = document.createElement('input')
      input.type = 'range'
      input.min = String(param.min)
      input.max = String(param.max)
      input.step = String(step)
      input.value = String(param.value)
      const shown = document.createElement('span')
      shown.className = 'cm-plot-slider-value'
      shown.textContent = writtenValue(param.value, step)
      const play = document.createElement('button')
      play.type = 'button'
      play.className = 'cm-plot-play'
      play.textContent = '▶'
      play.title = t('plot.play')
      let frame = 0
      const set = (value: number): void => {
        values[param.name] = value
        shown.textContent = writtenValue(value, step)
        draw()
      }
      const write = (): void => {
        const value = values[param.name]
        if (value === undefined) return
        const lineFrom = this.block.lineStarts[param.line]
        if (lineFrom === undefined) return
        const from = lineFrom + param.valueFrom
        const to = lineFrom + param.valueTo
        const text = writtenValue(value, step)
        if (view.state.sliceDoc(from, to) === text) return
        view.dispatch({ changes: { from, to, insert: text }, userEvent: 'input.plot' })
      }
      input.addEventListener('input', () => set(Number(input.value)))
      input.addEventListener('change', write)
      play.addEventListener('click', () => {
        if (frame) {
          cancelAnimationFrame(frame)
          frame = 0
          play.textContent = '▶'
          write()
          return
        }
        play.textContent = '❚❚'
        // Kept apart from the slider, which rounds to its step: small moves would be lost.
        let value = values[param.name] ?? param.value
        let last = performance.now()
        const tick = (now: number): void => {
          if (!play.isConnected) return
          // A sweep of the range takes four seconds, then starts again.
          value += ((param.max - param.min) * (now - last)) / 4000
          if (value > param.max) value = param.min
          last = now
          input.value = String(value)
          set(value)
          frame = requestAnimationFrame(tick)
        }
        frame = requestAnimationFrame(tick)
      })
      row.append(name, input, shown, play)
      box.append(row)
    }
    return box
  }

  private notes(view: EditorView, spec: PlotSpec, scene: Scene): HTMLElement | null {
    const box = document.createElement('div')
    box.className = 'cm-plot-notes'
    if (spec.items.length > 1) {
      const legend = document.createElement('div')
      legend.className = 'cm-plot-legend'
      for (const entry of scene.legend) {
        const item = document.createElement('span')
        item.className = 'cm-plot-legend-item'
        item.style.setProperty('--plot-color', entry.color)
        item.innerHTML = tex(entry.latex)
        legend.append(item)
      }
      box.append(legend)
    }
    if (spec.items.length === 0 && scene.problems.length === 0) {
      const hint = document.createElement('div')
      hint.className = 'cm-plot-hint'
      hint.textContent = t('plot.empty')
      box.append(hint)
    }
    for (const { line, problem } of scene.problems) {
      const row = document.createElement('div')
      row.className = 'cm-plot-problem'
      row.textContent = plotProblemText(t, line, problem)
      if (problem.kind === 'unknown') {
        for (const symbol of problem.symbols) {
          const add = document.createElement('button')
          add.type = 'button'
          add.className = 'cm-plot-add'
          add.textContent = t('plot.addSlider', { name: plainName(symbol) })
          add.addEventListener('mousedown', (event) => {
            event.preventDefault()
            const lastStart = this.block.lineStarts[this.block.lineStarts.length - 1]
            const at = lastStart === undefined ? view.state.doc.lineAt(this.block.from).to : view.state.doc.lineAt(lastStart).to
            view.dispatch({ changes: { from: at, insert: `\n${symbolLatex(symbol)} = 1` }, userEvent: 'input.plot' })
          })
          row.append(' ', add)
        }
      }
      box.append(row)
    }
    return box.childElementCount > 0 ? box : null
  }
}

function short(value: number): string {
  if (value === 0) return '0'
  const size = Math.abs(value)
  if (size >= 1e5 || size < 1e-3) return value.toExponential(2).replace('-', '−')
  return Number(value.toPrecision(4)).toString().replace('-', '−')
}

function build(state: EditorState): DecorationSet {
  const decorations: Range<Decoration>[] = []
  const touched = (from: number, to: number): boolean => state.selection.ranges.some((range) => range.from <= to && range.to >= from)
  for (const block of plotBlocks(state)) {
    if (touched(block.from, block.to) || !block.closed) {
      decorations.push(Decoration.widget({ widget: new PlotWidget(block, true), block: true, side: 1 }).range(block.to))
    } else {
      decorations.push(Decoration.replace({ widget: new PlotWidget(block, false), block: true }).range(block.from, block.to))
    }
  }
  return Decoration.set(decorations, true)
}

const plotField = StateField.define<DecorationSet>({
  create: build,
  update(value, transaction) {
    return transaction.docChanged || transaction.selection || syntaxTree(transaction.startState) !== syntaxTree(transaction.state)
      ? build(transaction.state)
      : value
  },
  provide: (field) => EditorView.decorations.from(field)
})

export const plotPreview: Extension = [
  plotField,
  EditorView.baseTheme({
    '.cm-plot': {
      position: 'relative',
      margin: '6px 0 10px',
      maxWidth: '720px',
      fontFamily: 'var(--font-ui, inherit)',
      fontSize: '13px',
      color: 'var(--text)'
    },
    '.cm-plot-preview': { padding: '6px', borderRadius: '8px', backgroundColor: 'var(--hover)' },
    '.cm-plot-figure': { position: 'relative', cursor: 'grab', touchAction: 'none', userSelect: 'none' },
    '.cm-plot-figure:active': { cursor: 'grabbing' },
    '.cm-plot-figure svg': { display: 'block', width: '100%', height: 'auto' },
    '.cm-plot-readout': {
      position: 'absolute',
      right: '6px',
      bottom: '4px',
      fontSize: '11px',
      color: 'var(--text-muted)',
      fontVariantNumeric: 'tabular-nums',
      pointerEvents: 'none'
    },
    '.cm-plot-reset, .cm-plot-edit': {
      border: '1px solid var(--border)',
      borderRadius: '5px',
      backgroundColor: 'var(--surface)',
      color: 'var(--text-muted)',
      fontSize: '12px',
      padding: '1px 7px',
      cursor: 'pointer'
    },
    '.cm-plot-reset': { position: 'absolute', top: '6px', right: '6px' },
    '.cm-plot-edit': { position: 'absolute', top: '6px', right: '40px', opacity: '0', transition: 'opacity 120ms' },
    '.cm-plot:hover .cm-plot-edit': { opacity: '1' },
    '.cm-plot-sliders': { display: 'flex', flexWrap: 'wrap', gap: '4px 18px', margin: '6px 2px 0' },
    '.cm-plot-slider': { display: 'flex', alignItems: 'center', gap: '8px', minWidth: '240px', flex: '1 1 240px' },
    '.cm-plot-slider input': { flex: '1 1 auto', accentColor: 'var(--accent)' },
    '.cm-plot-slider-name': { minWidth: '1.6em', textAlign: 'right' },
    '.cm-plot-slider-value': { minWidth: '3.5em', fontVariantNumeric: 'tabular-nums', color: 'var(--text-muted)' },
    '.cm-plot-play': { border: 'none', background: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '11px', width: '22px' },
    '.cm-plot-notes': { margin: '6px 2px 0', display: 'flex', flexDirection: 'column', gap: '3px' },
    '.cm-plot-legend': { display: 'flex', flexWrap: 'wrap', gap: '4px 16px' },
    '.cm-plot-legend-item': { display: 'inline-flex', alignItems: 'center', gap: '6px' },
    '.cm-plot-legend-item::before': {
      content: '""',
      display: 'inline-block',
      width: '14px',
      height: '3px',
      borderRadius: '2px',
      backgroundColor: 'var(--plot-color)'
    },
    '.cm-plot-problem': { color: 'var(--danger)' },
    '.cm-plot-hint': { color: 'var(--text-muted)' },
    '.cm-plot-add': {
      border: '1px solid var(--border)',
      borderRadius: '5px',
      backgroundColor: 'var(--surface)',
      color: 'var(--text)',
      fontSize: '12px',
      padding: '0 6px',
      cursor: 'pointer'
    }
  })
]
