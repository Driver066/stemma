import { isolateHistory } from '@codemirror/commands'
import { syntaxTree } from '@codemirror/language'
import { EditorState, StateField } from '@codemirror/state'
import type { Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import { previewSelectionChanged, selectionTouches } from './reading'
import katex from '../katex'
import { plotFence, plotProblemText } from '../../../shared/plot/messages'
import type { PlotFence } from '../../../shared/plot/messages'
import { readPlot } from '../../../shared/plot/read'
import type { PlotSpec } from '../../../shared/plot/read'
import { buildScene, themedPlotColor } from '../../../shared/plot/scene'
import { plotWolfram } from '../../../shared/plot/wolfram'
import type { PlotView, Scene } from '../../../shared/plot/scene'
import { plainName, sceneSvg, valueTex } from '../../../shared/plot/svg'
import type { ValueScope } from '../../../shared/check/scope'
import { macrosVersion } from '../../../shared/mathMacros'
import { symbolLatex } from '../../../shared/symbolic'
import { t } from '../i18n'
import { setPlotIcon } from './plotIcons'
import { getSettings, subscribeSettings } from '../settings'
import { frameAt } from './callouts'
import { copyText, stripper } from './codeRun'
import { macrosChanged, noteValuesAt } from './noteMath'
import { PlotPointer, shortNumber as short } from './plotPointer'
import { domainRedraw, sharpenDomain } from './domainPreview'
import { plotSliders, plotSliderTheme, sliderValue, writtenValue } from './plotSliders'
import { highlightPlot, plotDetails, plotOptions, preferences } from './plotOptions'
import type { PlotPrefs } from './plotOptions'
import type { Pins } from './plotPointer'
import { buildSolidScene } from '../../../shared/plot/solid'
import type { SolidPeak, SolidScene } from '../../../shared/plot/solid'
import type { SolidIntersections } from '../../../shared/plot/solidIntersections'
import { solidSolutions } from './solidSolutions'
import { solidFeatures } from '../../../shared/plot/solidInspect'
import { solidPointer } from './solidPointer'
import { DEFAULT_CAMERA, SOLID_HEIGHT, SOLID_WIDTH } from '../../../shared/plot/solidDraw'
import type { Camera } from '../../../shared/plot/solidDraw'
import { paintOf, paintSolid } from './solidCanvas'
import { checkFit, fitCaption, fitLines, fitSource } from '../../../shared/tableFit'
import { parseTable } from '../../../shared/tableFormat'

/**
 * Draws the ```plot blocks of a note in place, also in quotes, callouts and
 * lists: the picture replaces the block while the cursor is elsewhere, and
 * shows below its lines while they are edited. Values the note gave earlier,
 * as `$g = 9.8$`, are used as they are, as Values to use says. Sliders change the parameters: the picture follows as one is
 * dragged, and the new value is written into the block when it is let go.
 * Dragging the picture moves it, pinching or ⌘-scrolling zooms; neither
 * changes the note. Near a line, the pointer shows the point of it there
 * and the line's zeros, extremes and meetings with others (plotPointer.ts);
 * a click keeps a point shown. A block in three dimensions is painted on a
 * canvas instead (solidCanvas.ts): dragging turns it, pinching zooms, and
 * the pointer shows x, y and z of what is under it.
 */

interface Block {
  /** From the opening fence to the end of the closing one. */
  from: number
  to: number
  /** From the start of the fence's line to the end of the closing fence's: what the picture replaces. */
  lineFrom: number
  lineTo: number
  /** Where each line of the block's source starts in the note, after any quote marks or indentation. */
  lineStarts: number[]
  source: string
  /** Only generated fits look back at the table immediately before them. */
  table?: string | null
  closed: boolean
  /** What a quote or a list puts before a new line of the block, as `> `. */
  prefix: string
  /** The values the note gave earlier that the block can use, as `$g = 9.8$`. */
  known: Map<string, number>
  /** What the fence says: ```plot3d, ```plot2d, `local`. */
  fence: PlotFence
  /** The box of the quote or callout the block is in, which the picture continues. */
  frame: { className: string; style: string } | null
}

export function plotBlocks(state: EditorState, scope: ValueScope): Block[] {
  const blocks: Block[] = []
  const { doc } = state
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name !== 'FencedCode') return
      const info = node.node.getChild('CodeInfo')
      const fence = info ? plotFence(doc.sliceString(info.from, info.to)) : null
      if (!fence) return false
      const first = doc.lineAt(node.from)
      // In a quote or a list, the lines lose what the quote or list puts before them, as code blocks do.
      const strip = stripper(doc.sliceString(first.from, node.from))
      const marks = node.node.getChildren('CodeMark')
      const closed = marks.length >= 2
      const end = doc.lineAt(node.to)
      const last = closed ? end.number - 1 : end.number
      const lineStarts: number[] = []
      const lines: string[] = []
      let prefix = ''
      for (let number = first.number + 1; number <= last; number++) {
        const line = doc.line(number)
        const text = strip(line.text)
        prefix = line.text.slice(0, line.text.length - text.length)
        lineStarts.push(line.from + line.text.length - text.length)
        lines.push(text)
      }
      if (lines.length === 0) prefix = strip(end.text) === end.text ? '' : end.text.slice(0, end.text.length - strip(end.text).length)
      const inQuote = first.from !== node.from && /^[ \t]*>/.test(first.text)
      let table: string | null | undefined
      if (fitSource(lines[0] ?? '')) {
        let previous = node.node.prevSibling
        while (previous?.name === 'QuoteMark') previous = previous.prevSibling
        const prior = blocks.at(-1)
        table = previous?.name === 'Table' ? doc.sliceString(doc.lineAt(previous.from).from, doc.lineAt(previous.to).to)
          : previous?.name === 'FencedCode' && prior?.from === previous.from ? prior.table ?? null : null
      }
      blocks.push({
        from: node.from,
        to: node.to,
        lineFrom: first.from,
        lineTo: end.to,
        lineStarts,
        source: lines.join('\n'),
        table,
        closed,
        prefix,
        known: fence.local ? new Map() : noteValuesAt(state, node.from, scope),
        fence,
        frame: inQuote ? frameAt(state, end.from + Math.min(1, end.length)) : null
      })
      return false
    }
  })
  return blocks
}

/** Where the cursor goes to edit a block: the end of its first line of source. */
function editAt(view: EditorView, block: Block): void {
  if (view.state.readOnly) return
  const line = view.state.doc.lineAt(block.lineStarts[0] ?? block.from)
  view.dispatch({ selection: { anchor: block.lineStarts.length > 0 ? line.to : block.from }, scrollIntoView: false })
  view.focus()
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

/** How the pictures in three dimensions of one editor are turned, by plot. */
const cameras = new WeakMap<EditorView, Map<string, Camera>>()

function camerasOf(view: EditorView): Map<string, Camera> {
  let found = cameras.get(view)
  if (!found) cameras.set(view, (found = new Map()))
  return found
}

/** The pictures in three dimensions of one editor that are seen through, by plot. */
const clearOnes = new WeakMap<EditorView, Set<string>>()

function clearOf(view: EditorView): Set<string> {
  let found = clearOnes.get(view)
  if (!found) clearOnes.set(view, (found = new Set()))
  return found
}

/** What to do when a picture's element leaves the editor, as stop following the theme. */
const cleanups = new WeakMap<HTMLElement, () => void>()

/** The points kept on the pictures of one editor by clicks, by plot. */
const pinned = new WeakMap<EditorView, Map<string, Pins>>()

function pinsOf(view: EditorView, key: string): Pins {
  let all = pinned.get(view)
  if (!all) pinned.set(view, (all = new Map()))
  let found = all.get(key)
  if (!found) {
    all.set(key, (found = { list: [], values: '' }))
    if (all.size > 50) all.delete(all.keys().next().value as string)
  }
  return found
}

/** A name for a new point of a block: the first capital letter it does not use. */
export function freePointName(source: string): string {
  const used = new Set(source.match(/(?<![\\A-Za-z])[A-Z](?![A-Za-z])/g) ?? [])
  for (const letter of 'ABCDEFGHJKLMNPQRSTUVW') if (!used.has(letter)) return letter
  return 'P_{1}'
}

function remember(remembered: Map<string, Place>, key: string, place: Place): void {
  remembered.delete(key)
  remembered.set(key, place)
  if (remembered.size > 50) remembered.delete(remembered.keys().next().value as string)
}

class PlotWidget extends WidgetType {
  private readonly macros = macrosVersion()

  constructor(
    readonly block: Block & { spec?: PlotSpec },
    /** Shown below the source being edited, rather than in its place. */
    readonly preview: boolean,
    /** How many blocks before this one draw the same plot, so that each keeps its own points and place. */
    readonly nth: number,
    readonly readOnly: boolean,
    // A live notebook preview can ask its owning cell to edit this block.
    readonly cellPreview = false
  ) {
    super()
  }

  eq(other: PlotWidget): boolean {
    return (
      other.block.source === this.block.source &&
      other.macros === this.macros &&
      other.block.table === this.block.table &&
      other.preview === this.preview &&
      other.nth === this.nth &&
      other.readOnly === this.readOnly &&
      other.block.from === this.block.from &&
      sameValues(other.block.known, this.block.known) &&
      other.block.fence.dimension === this.block.fence.dimension &&
      other.block.fence.local === this.block.fence.local &&
      other.block.frame?.className === this.block.frame?.className &&
      other.block.frame?.style === this.block.frame?.style
    )
  }

  toDOM(view: EditorView): HTMLElement {
    const root = document.createElement('div')
    root.className = 'cm-plot' + (this.preview ? ' cm-plot-preview' : '')
    this.fill(root, view)
    const { frame } = this.block
    if (!frame) return root
    // In a quote or a callout the picture continues its box.
    const wrap = document.createElement('div')
    wrap.className = frame.className
    wrap.setAttribute('style', frame.style)
    wrap.append(root)
    return wrap
  }

  updateDOM(dom: HTMLElement, view: EditorView): boolean {
    const root = this.block.frame ? (dom.firstElementChild as HTMLElement | null) : dom
    if (!root || !root.classList.contains('cm-plot') || root.classList.contains('cm-plot-preview') !== this.preview) return false
    if (this.block.frame && (dom.className !== this.block.frame.className || dom.getAttribute('style') !== this.block.frame.style)) return false
    this.fill(root, view)
    return true
  }

  ignoreEvent(): boolean {
    return true
  }

  destroy(dom: HTMLElement): void {
    const root = this.block.frame ? (dom.firstElementChild as HTMLElement | null) : dom
    if (root) cleanups.get(root)?.()
  }

  private fill(root: HTMLElement, view: EditorView): void {
    cleanups.get(root)?.()
    cleanups.delete(root)
    root.replaceChildren()
    // Sliders restore the bounds of each parameter for this view. They
    // must not write them back into the shared parse of a plot block.
    const parsed = this.block.spec
    const spec = parsed
      ? { ...parsed, params: parsed.params.map((param) => ({ ...param })) }
      : readPlot(this.block.source, this.block.known, this.block.fence)
    const values: Record<string, number> = {}
    const key = placeKey(this.block.source, spec) + '#' + this.nth
    const prefs = preferences(view, key)
    if (spec.three) {
      this.fillSolid(root, view, spec, values, key, prefs)
      return
    }
    const remembered = placesOf(view)
    let place = remembered.get(key) ?? null

    const figure = document.createElement('div')
    figure.className = 'cm-plot-figure'
    const readout = document.createElement('div')
    readout.className = 'cm-plot-readout'
    const reset = document.createElement('button')
    reset.type = 'button'
    reset.className = 'cm-plot-reset'
    setPlotIcon(reset, 'reset', t('plot.reset'))
    reset.hidden = place === null
    const lock = document.createElement('button')
    lock.type = 'button'
    lock.className = 'cm-plot-lock'
    lock.textContent = t('plot.lock')
    lock.title = t('plot.lockTitle')
    const details = plotDetails(spec, prefs)
    const notes = this.liveNotes(view, spec, prefs)
    let scene: Scene
    // A slider can already be on its next value while a domain frame is
    // in flight. Hit testing and pins must follow the displayed curves.
    let displayedValues: Record<string, number>
    const pointer = new PlotPointer({
      spec,
      get values() { return displayedValues },
      scene: () => scene,
      options: () => prefs,
      highlight: (item) => highlightPlot(figure, notes.items, spec, item),
      pins: pinsOf(view, key),
      write: this.readOnly ? undefined : (x, y) => this.addLine(view, `${freePointName(this.block.source)} = (${x}, ${y})`)
    })
    // Where the picture stays while a point is dragged, when it has no place of its own: fitting it to the point
    // as it moves would keep the point in the middle, away from the pointer.
    let held: Place | null = null
    const options = () => ({ values, ...(place ?? held), domainPreview: true, digits: prefs.digits })
    const show = (next: Scene, snapshot: Record<string, number>): void => {
      scene = next
      displayedValues = { ...snapshot }
      figure.innerHTML = sceneSvg(scene)
      sharpenDomain(figure, scene, spec, snapshot)
      figure.append(pointer.element, readout)
      lock.setAttribute('aria-pressed', String(place !== null))
      details.update(scene, snapshot)
      notes.update(scene)
      pointer.redrawn()
    }
    const immediate = (): void => show(buildScene(spec, options()), values)
    const initial = buildScene(spec, options())
    show(initial, values)
    const preview = initial.shapes.some((shape) => shape.kind === 'image') ? domainRedraw(spec, options, show) : null
    const draw = preview?.draw ?? immediate
    lock.addEventListener('click', () => {
      if (place) {
        reset.click()
        return
      }
      place = { view: scene.view, height: scene.height }
      remember(remembered, key, place)
      reset.hidden = false
      lock.setAttribute('aria-pressed', 'true')
    })

    // Moving and zooming; a click without moving keeps the point under the pointer.
    let drag: { x: number; y: number; view: PlotView; moved: boolean } | null = null
    // A point whose coordinates are sliders, dragged.
    let dragging: { x?: string; y?: string } | null = null
    let hovering = 0
    cleanups.set(root, () => {
      cancelAnimationFrame(hovering)
      preview?.cancel()
      pointer.destroy()
    })
    const svgScale = (): number => scene.width / (figure.querySelector(':scope > svg')?.getBoundingClientRect().width || scene.width)
    const sliders = spec.params.length > 0 ? this.sliders(view, spec, values, draw, prefs) : null
    /** The point to drag under the pointer, if there is one. */
    const handleAt = (clientX: number, clientY: number): { x?: string; y?: string } | null => {
      const box = figure.querySelector(':scope > svg')?.getBoundingClientRect()
      if (!box) return null
      const scale = svgScale()
      const [sx, sy] = [(clientX - box.left) * scale, (clientY - box.top) * scale]
      let best: { x?: string; y?: string } | null = null
      let least = 10
      for (const shape of scene.shapes) {
        if (shape.kind !== 'point') continue
        const item = spec.items[shape.item]
        if (item?.kind !== 'point' || !item.drag) continue
        const d = Math.hypot(shape.x - sx, shape.y - sy)
        if (d < least) [least, best] = [d, item.drag]
      }
      return best
    }
    const dragTo = (clientX: number, clientY: number): void => {
      const box = figure.querySelector(':scope > svg')?.getBoundingClientRect()
      if (!box || !dragging) return
      const at = {
        x: scene.view.x0 + ((clientX - box.left) / box.width) * (scene.view.x1 - scene.view.x0),
        y: scene.view.y1 - ((clientY - box.top) / box.height) * (scene.view.y1 - scene.view.y0)
      }
      for (const axis of ['x', 'y'] as const) {
        const name = dragging[axis]
        const param = spec.params.find((each) => each.name === name)
        if (!param) continue
        // On the slider's steps, and within its range.
        values[param.name] = sliderValue(param, at[axis])
        sliders?.show(param.name)
      }
      draw()
    }
    figure.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || (event.target as HTMLElement).closest('button')) return
      dragging = handleAt(event.clientX, event.clientY)
      if (dragging) {
        pointer.leave()
        if (!place) held = { view: scene.view, height: scene.height }
      }
      else drag = { x: event.clientX, y: event.clientY, view: place?.view ?? scene.view, moved: false }
      figure.setPointerCapture(event.pointerId)
      event.preventDefault()
    })
    figure.addEventListener('pointermove', (event) => {
      if (dragging) {
        dragTo(event.clientX, event.clientY)
        return
      }
      if (!drag) figure.classList.toggle('cm-plot-grab', handleAt(event.clientX, event.clientY) !== null)
      const box = figure.querySelector(':scope > svg')?.getBoundingClientRect()
      if (box) {
        const fx = (event.clientX - box.left) / box.width
        const fy = (event.clientY - box.top) / box.height
        const x = scene.view.x0 + fx * (scene.view.x1 - scene.view.x0)
        const y = scene.view.y1 - fy * (scene.view.y1 - scene.view.y0)
        readout.textContent = `${plainName(scene.horizontal)} = ${short(x, prefs.digits)}, ${plainName(scene.vertical)} = ${short(y, prefs.digits)}`
      }
      if (!drag || !drag.moved) {
        if (drag && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 3) {
          drag.moved = true
          pointer.leave()
        } else {
          // Not while a button of a label is held: drawing the label again would take the button away before its click.
          if (drag || event.buttons & 1) return
          const [cx, cy] = [event.clientX, event.clientY]
          cancelAnimationFrame(hovering)
          hovering = requestAnimationFrame(() => {
            const onLine = pointer.move(cx, cy)
            figure.classList.toggle('cm-plot-on-line', onLine)
            readout.hidden = onLine
          })
          return
        }
      }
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
      cancelAnimationFrame(hovering)
      pointer.leave()
      figure.classList.remove('cm-plot-on-line', 'cm-plot-grab')
    })
    figure.addEventListener('pointerup', (event) => {
      if (dragging) {
        // Into the block when let go, as a slider is.
        // Once each, as for A = (a, a).
        const names = [...new Set([dragging.x, dragging.y].filter((name): name is string => name !== undefined))]
        dragging = null
        // The picture stays where it was, also once the values are written.
        if (held) {
          place = held
          held = null
          remember(remembered, key, place)
          reset.hidden = false
        }
        sliders?.commit(names)
        return
      }
      if (drag && !drag.moved) pointer.click(event.clientX, event.clientY)
      drag = null
    })
    figure.addEventListener('pointercancel', () => {
      drag = null
      dragging = null
      held = null
    })
    figure.addEventListener(
      'wheel',
      (event) => {
        // A pinch on a trackpad comes as a wheel with Ctrl; plain scrolling scrolls the note.
        if (!event.ctrlKey && !event.metaKey) return
        event.preventDefault()
        const box = figure.querySelector(':scope > svg')?.getBoundingClientRect()
        if (!box) return
        const fx = (event.clientX - box.left) / box.width
        const fy = (event.clientY - box.top) / box.height
        const factor = Math.exp(Math.max(-0.5, Math.min(0.5, event.deltaY * 0.01)))
        // Each wheel delta starts where the previous one ended, even
        // when the corresponding frame has not been drawn yet.
        const v = place?.view ?? scene.view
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
      preview?.cancel()
      immediate()
    })
    if (!this.readOnly) figure.addEventListener('dblclick', (event) => {
      if (!(event.target as HTMLElement).closest('button')) editAt(view, this.block)
    })
    root.append(figure, reset)

    if (sliders) root.append(sliders.box)
    root.append(notes.element)
    if (spec.items.length) root.append(details.element)
    else figure.hidden = true
    root.append(this.actions(view, spec))
    plotOptions(root, prefs, draw, lock)
    if (this.block.table !== undefined) this.tableLink(root, view)
    lock.hidden = !spec.items.length
  }

  private tableLink(root: HTMLElement, view: EditorView): void {
    const { source, lineStarts, closed, table } = this.block
    const lines = source.split('\n')
    const linked = fitSource(lines[0])
    if (!linked) return
    const result = checkFit(linked, lines[1] ?? '', table ? parseTable(table.split('\n')) : null)
    const row = document.createElement('div')
    row.className = 'cm-fit-link'
    row.textContent = fitCaption(linked)
    root.querySelector('.cm-plot-figure')?.before(row)
    if (result === 'current') return
    const warning = document.createElement('div')
    warning.className = 'cm-plot-problem'
    warning.textContent = typeof result === 'string' ? t(`grid.fit.${result}`) : t('grid.fit.changed')
    row.append(warning)
    if (this.readOnly || !closed || typeof result === 'string') return
    const refresh = document.createElement('button')
    refresh.type = 'button'
    refresh.textContent = t('grid.fit.refresh')
    refresh.onmousedown = e => e.preventDefault()
    refresh.onclick = () => {
      if (!refresh.isConnected || view.state.readOnly) return
      const changes = fitLines(result).slice(0, 2).map((insert, i) =>
        ({ from: lineStarts[i], to: lineStarts[i] + lines[i].length, insert }))
      if (changes.some(({ from, to }, i) => view.state.sliceDoc(from, to) !== lines[i])) return
      view.dispatch({ changes, annotations: isolateHistory.of('full'), userEvent: 'input.table' })
      view.focus()
    }
    warning.append(' ', refresh)
  }

  /**
   * A block in three dimensions: painted on a canvas, turned by dragging and
   * zoomed by pinching, with its sliders, legend and problems below as a
   * flat plot has them.
   */
  private fillSolid(root: HTMLElement, view: EditorView, spec: PlotSpec, values: Record<string, number>, key: string, prefs: PlotPrefs): void {
    const remembered = camerasOf(view)
    let camera: Camera = remembered.get(key) ?? DEFAULT_CAMERA
    const figure = document.createElement('div')
    figure.className = 'cm-plot-figure cm-plot-figure-3d'
    const canvas = document.createElement('canvas')
    canvas.className = 'cm-plot-canvas'
    const readout = document.createElement('div')
    readout.className = 'cm-plot-readout'
    const reset = document.createElement('button')
    reset.type = 'button'
    reset.className = 'cm-plot-reset'
    setPlotIcon(reset, 'reset', t('plot.reset3d'))
    reset.hidden = !remembered.has(key)
    // See through every surface, so that what is inside a sphere shows.
    const clears = clearOf(view)
    const see = document.createElement('button')
    see.type = 'button'
    see.className = 'cm-plot-clear'
    see.textContent = t('plot.seeThrough')
    see.title = t('plot.seeThroughTitle')
    const tools = document.createElement('div')
    tools.className = 'cm-plot-solid-tools'
    tools.append(see)
    const intersect = document.createElement('button')
    intersect.type = 'button'
    intersect.className = 'cm-plot-intersections'
    intersect.textContent = t('plot.intersections')
    intersect.title = t('plot.intersectionsTitle')
    if (spec.solids.filter(s => s.kind === 'level' || s.kind === 'surface' || s.kind === 'patch').length >= 2) tools.append(intersect)
    const showClear = (): void => {
      see.setAttribute('aria-pressed', String(clears.has(key)))
      intersect.setAttribute('aria-pressed', String(!!prefs.intersections))
    }
    showClear()
    const overlay = document.createElement('div')
    overlay.className = 'cm-plot-overlay'
    const solutions = solidSolutions(spec, () => paint())
    let preview = false
    figure.append(canvas, overlay, readout)
    const details = plotDetails(spec, prefs)
    const notes = this.liveNotes(view, spec, prefs)
    const peaks: SolidPeak[] = []
    let scene: SolidScene = buildSolidScene(spec, { peaks })
    details.update(scene, values)
    notes.update(scene)
    let painted: ReturnType<typeof paintSolid> | undefined
    let cuts: SolidIntersections | undefined
    let features: ReturnType<typeof solidFeatures> | undefined
    let move: ReturnType<typeof solidPointer> | undefined
    let pointer: { x: number; y: number } | undefined
    const clearHover = (): void => {
      overlay.replaceChildren()
      readout.textContent = ''
      root.querySelectorAll('.cm-plot-active').forEach(entry => entry.classList.remove('cm-plot-active'))
      move = undefined
    }
    const leave = (): void => {
      pointer = undefined
      clearHover()
    }
    const inspect = (): void => {
      if (!painted || !pointer) return
      const box = canvas.getBoundingClientRect()
      if (!move) {
        const active = prefs.intersections ? cuts : undefined
        const targets = prefs.snap && !active ? (features ??= solidFeatures(scene, peaks)) : { points: [], zeros: [] }
        move = solidPointer(root, overlay, readout, spec, values, prefs, scene, painted, targets, active)
      }
      move(pointer.x - box.left, pointer.y - box.top)
    }
    let frame = 0
    // A full picture once a slider rests; a lighter one while it moves.
    let settle = 0
    const size = (): [number, number] => {
      const width = figure.clientWidth || SOLID_WIDTH
      return [width, Math.round((width * SOLID_HEIGHT) / SOLID_WIDTH)]
    }
    const paint = (): void => {
      cancelAnimationFrame(frame)
      clearHover()
      painted = undefined
      frame = requestAnimationFrame(() => {
        if (!canvas.isConnected) return
        const [width, height] = size()
        canvas.style.height = `${height}px`
        // Geometry depends on parameters, never on rotation or zoom.
        cuts = prefs.intersections ? solutions.get(scene, values, preview) : undefined
        painted = paintSolid(canvas, scene, { ...camera, clear: clears.has(key) || !!cuts }, width, height, paintOf(root), cuts)
        inspect()
      })
    }
    const rebuild = (draft: boolean): void => {
      preview = draft
      peaks.length = 0
      cuts = undefined
      features = undefined
      scene = buildSolidScene(spec, { values, draft, peaks: draft ? undefined : peaks })
      details.update(scene, values)
      notes.update(scene)
      paint()
    }
    const refreshOptions = (): void => {
      clearHover()
      details.update(scene, values)
      notes.update(scene)
      inspect()
    }
    const changed = (): void => {
      rebuild(true)
      clearTimeout(settle)
      settle = window.setTimeout(() => rebuild(false), 160)
    }
    const turned = (next: Camera): void => {
      camera = next
      remembered.set(key, camera)
      if (remembered.size > 50) remembered.delete(remembered.keys().next().value as string)
      reset.hidden = false
      paint()
    }
    // The page's colors change with the theme; the canvas is painted again in them.
    // (As theme.ts's subscribeTheme, which is not imported here: it reads the window as it loads.)
    const repaint = (): void => void requestAnimationFrame(paint)
    const system = window.matchMedia('(prefers-color-scheme: dark)')
    const unsubscribeSettings = subscribeSettings(repaint)
    system.addEventListener('change', repaint)
    const unsubscribe = (): void => {
      unsubscribeSettings()
      system.removeEventListener('change', repaint)
    }
    const resized = new ResizeObserver(() => paint())
    resized.observe(figure)
    cleanups.set(root, () => {
      unsubscribe()
      resized.disconnect()
      solutions.reset()
      cancelAnimationFrame(frame)
      clearTimeout(settle)
    })

    let drag: { x: number; y: number; camera: Camera } | null = null
    figure.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || (event.target as HTMLElement).closest('button')) return
      drag = { x: event.clientX, y: event.clientY, camera }
      leave()
      figure.setPointerCapture(event.pointerId)
      event.preventDefault()
    })
    figure.addEventListener('pointermove', (event) => {
      if (drag) {
        // Across turns it about the z axis; up and down tips it, no further than straight from above or below.
        const azimuth = drag.camera.azimuth - (event.clientX - drag.x) * 0.01
        const elevation = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, drag.camera.elevation + (event.clientY - drag.y) * 0.01))
        turned({ ...camera, azimuth, elevation })
        return
      }
      pointer = { x: event.clientX, y: event.clientY }
      inspect()
    })
    const release = (): void => {
      drag = null
    }
    figure.addEventListener('pointerup', release)
    figure.addEventListener('pointercancel', release)
    figure.addEventListener('pointerleave', () => {
      if (!drag) leave()
    })
    figure.addEventListener(
      'wheel',
      (event) => {
        // A pinch on a trackpad comes as a wheel with Ctrl; plain scrolling scrolls the note.
        if (!event.ctrlKey && !event.metaKey) return
        event.preventDefault()
        const factor = Math.exp(-Math.max(-0.5, Math.min(0.5, event.deltaY * 0.01)))
        turned({ ...camera, zoom: Math.max(0.3, Math.min(8, camera.zoom * factor)) })
      },
      { passive: false }
    )
    reset.addEventListener('click', () => {
      camera = DEFAULT_CAMERA
      remembered.delete(key)
      reset.hidden = true
      paint()
    })
    see.addEventListener('click', () => {
      solutions.reset()
      prefs.intersections = false
      if (clears.has(key)) clears.delete(key)
      else clears.add(key)
      showClear()
      paint()
    })
    intersect.addEventListener('click', () => {
      clears.delete(key)
      if (prefs.intersections) solutions.reset()
      prefs.intersections = !prefs.intersections
      showClear()
      paint()
    })
    if (!this.readOnly) figure.addEventListener('dblclick', (event) => {
      if ((event.target as HTMLElement).closest('button')) return
      editAt(view, this.block)
    })
    root.append(figure, tools, reset)
    paint()

    if (spec.params.length > 0) root.append(this.sliders(view, spec, values, changed, prefs).box)
    // Results can grow from a hint to several rows. Keep the controls still.
    root.append(solutions.element, notes.element, details.element, this.actions(view, spec))
    plotOptions(root, prefs, refreshOptions)
  }

  /** The buttons over the picture: copy as Wolfram Language, and edit. */
  private actions(view: EditorView, spec: PlotSpec): HTMLElement {
    const actions = document.createElement('div')
    actions.className = 'cm-plot-actions'
    // The block as Wolfram Language, to paste into Mathematica.
    const copy = document.createElement('button')
    copy.type = 'button'
    copy.className = 'cm-plot-copy'
    copy.textContent = t('plot.copyWolfram')
    copy.title = t('plot.copyWolframTitle')
    // Kept from taking the focus from the note on a press; the copy itself on click, which the keyboard gives too.
    copy.addEventListener('mousedown', (event) => event.preventDefault())
    copy.addEventListener('click', () => {
      void copyText(plotWolfram(spec, spec.three ? {} : { scene: buildScene(spec, { domainPreview: true }) })).then(() => {
        copy.textContent = t('run.copied')
        setTimeout(() => (copy.textContent = t('plot.copyWolfram')), 1500)
      })
    })
    actions.append(copy)
    if (!this.preview && (!this.readOnly || this.cellPreview)) {
      const edit = document.createElement('button')
      edit.type = 'button'
      edit.className = 'cm-plot-edit'
      edit.textContent = t('plot.edit')
      edit.addEventListener('mousedown', (event) => event.preventDefault())
      if (!this.cellPreview) edit.addEventListener('click', () => editAt(view, this.block))
      actions.append(edit)
    }
    return actions
  }

  /** Adds a line at the end of the block. */
  private addLine(view: EditorView, line: string): void {
    const lastStart = this.block.lineStarts[this.block.lineStarts.length - 1]
    const at = lastStart === undefined ? view.state.doc.lineAt(this.block.from).to : view.state.doc.lineAt(lastStart).to
    view.dispatch({ changes: { from: at, insert: `\n${this.block.prefix}${line}` }, userEvent: 'input.plot' })
  }

  /** Writes the values of these sliders into the block, in one change. */
  private writeValues(view: EditorView, spec: PlotSpec, values: Record<string, number>, names: string[]): void {
    // Reading allows trying parameters, without writing them back into the note.
    if (this.readOnly) return
    const changes: { from: number; to: number; insert: string }[] = []
    for (const name of names) {
      const param = spec.params.find((each) => each.name === name)
      const value = values[name]
      if (!param || value === undefined) continue
      const lineFrom = this.block.lineStarts[param.line]
      if (lineFrom === undefined) continue
      const from = lineFrom + param.valueFrom
      const to = lineFrom + param.valueTo
      const text = writtenValue(value)
      if (view.state.sliceDoc(from, to) !== text) changes.push({ from, to, insert: text })
    }
    if (changes.length > 0) view.dispatch({ changes, userEvent: 'input.plot' })
  }

  private sliders(view: EditorView, spec: PlotSpec, values: Record<string, number>, draw: () => void, prefs: PlotPrefs) {
    return plotSliders(spec.params, values, draw, names => this.writeValues(view, spec, values, names), prefs)
  }

  /** A slider can change a result, or even invalidate a distribution.
   * Rebuild the controls only when the problems or legend rows change. */
  private liveNotes(view: EditorView, spec: PlotSpec, prefs: PlotPrefs) {
    const element = document.createElement('div')
    element.className = 'cm-plot-notes'
    let items: HTMLElement[] = []
    let previous = ''
    const update = (scene: Pick<Scene, 'legend' | 'problems'>): void => {
      const signature = JSON.stringify([prefs.digits, scene.problems, scene.legend.map(entry => entry.line)])
      if (signature !== previous) {
        previous = signature
        element.replaceChildren()
        this.fillNotes(element, view, spec, scene, prefs.digits)
        items = Array.from(element.querySelectorAll<HTMLElement>('.cm-plot-legend-item'))
        return
      }
      scene.legend.forEach(({ latex }, index) => {
        const item = items[index]
        if (item.dataset.latex !== latex) {
          item.dataset.latex = latex
          item.innerHTML = tex(latex)
        }
      })
    }
    return { element, update, get items() { return items } }
  }

  private fillNotes(box: HTMLElement, view: EditorView, spec: PlotSpec, scene: Pick<Scene, 'legend' | 'problems'>, digits: number): void {
    // Even a single series can carry a result (e.g. the regression equation).
    if (scene.legend.length) {
      const legend = document.createElement('div')
      legend.className = 'cm-plot-legend'
      for (const entry of scene.legend) {
        const item = document.createElement('span')
        item.className = 'cm-plot-legend-item'
        item.style.setProperty('--plot-color', themedPlotColor(entry.color))
        item.dataset.latex = entry.latex
        item.dataset.line = String(entry.line)
        const dash = entry.dash ?? spec.solids.find(s => s.line === entry.line)?.look?.dash
        if (dash) item.dataset.dash = dash
        item.innerHTML = tex(entry.latex)
        legend.append(item)
      }
      box.append(legend)
    }
    if (spec.fromNote.length > 0) {
      const values = document.createElement('div')
      values.className = 'cm-plot-from-note'
      values.append(t('plot.fromNote'))
      for (const { name, value } of spec.fromNote) {
        const item = document.createElement('span')
        item.innerHTML = tex(`${symbolLatex(name)} = ${valueTex(value, Math.max(6, digits))}`)
        values.append(' ', item)
      }
      box.append(values)
    }
    if (spec.items.length === 0 && spec.solids.length === 0 && scene.problems.length === 0) {
      const hint = document.createElement('div')
      hint.className = 'cm-plot-hint'
      hint.textContent = t('plot.empty')
      box.append(hint)
    }
    for (const { line, problem } of scene.problems) {
      const row = document.createElement('div')
      row.className = 'cm-plot-problem'
      row.textContent = plotProblemText(t, line, problem)
      if (!this.readOnly && problem.kind === 'unknown') {
        for (const symbol of problem.symbols) {
          const add = document.createElement('button')
          add.type = 'button'
          add.className = 'cm-plot-add'
          add.textContent = t('plot.addSlider', { name: plainName(symbol) })
          add.addEventListener('mousedown', (event) => event.preventDefault())
          add.addEventListener('click', () => {
            const keyboard = document.activeElement === add
            const root = add.closest('.cm-plot')
            this.addLine(view, `${symbolLatex(symbol)} = 1`)
            if (keyboard) root?.querySelector<HTMLInputElement>('.cm-plot-slider:last-child input[type=range]')?.focus({ preventScroll: true })
          })
          row.append(' ', add)
        }
      }
      box.append(row)
    }
  }
}

function sameValues(one: ReadonlyMap<string, number>, other: ReadonlyMap<string, number>): boolean {
  if (one.size !== other.size) return false
  for (const [name, value] of one) if (other.get(name) !== value) return false
  return true
}

/** Positions, earlier values and duplicate plot numbers do not depend on the cursor. */
function indexedPlots(state: EditorState) {
  const seen = new Map<string, number>()
  return plotBlocks(state, getSettings().valueScope).map((block) => {
    const spec = readPlot(block.source, block.known, block.fence)
    const same = placeKey(block.source, spec)
    const nth = seen.get(same) ?? 0
    seen.set(same, nth + 1)
    return { from: block.lineFrom, to: block.lineTo, block: { ...block, spec }, nth }
  })
}

function build(state: EditorState, plots = indexedPlots(state)) {
  const decorations: Range<Decoration>[] = []
  for (const { block, nth } of plots) {
    if (selectionTouches(state, block.lineFrom, block.lineTo) || !block.closed) {
      decorations.push(Decoration.widget({ widget: new PlotWidget(block, true, nth, state.readOnly), block: true, side: 1 }).range(block.lineTo))
    } else {
      decorations.push(Decoration.replace({ widget: new PlotWidget(block, false, nth, state.readOnly), block: true }).range(block.lineFrom, block.lineTo))
    }
  }
  return { plots, decorations: Decoration.set(decorations, true) }
}

const plotField = StateField.define<ReturnType<typeof build>>({
  create: build,
  update(value, transaction) {
    // A change of settings, as of the values to use, comes as a reconfiguration.
    const { startState, state } = transaction
    if (transaction.docChanged || transaction.reconfigured || syntaxTree(startState) !== syntaxTree(state) ||
        transaction.effects.some((effect) => effect.is(macrosChanged))) return build(state)
    return previewSelectionChanged(startState, state, value.plots) ? build(state, value.plots) : value
  },
  provide: (field) => EditorView.decorations.from(field, (value) => value.decorations)
})

const plotTheme: Extension = [
  plotSliderTheme,
  EditorView.baseTheme({
    // Room above and below as padding or a clear border, never a margin: the editor leaves a block's margins out
    // of its heights, which put the lines below off from where it thinks they are (arrow keys skip them).
    '.cm-plot': {
      position: 'relative',
      padding: '6px 0 10px',
      maxWidth: '720px',
      fontFamily: 'var(--font-ui, inherit)',
      fontSize: '13px',
      color: 'var(--text)'
    },
    '.cm-plot-preview': {
      padding: '6px',
      borderTop: '6px solid transparent',
      borderBottom: '10px solid transparent',
      backgroundClip: 'padding-box',
      // Round where the color ends, inside the clear borders.
      borderRadius: '8px / 14px 14px 18px 18px',
      backgroundColor: 'var(--hover)'
    },
    '.cm-plot-figure': { position: 'relative', cursor: 'grab', touchAction: 'none', userSelect: 'none' },
    '.cm-plot-figure:active': { cursor: 'grabbing' },
    '.cm-plot-figure.cm-plot-on-line': { cursor: 'pointer' },
    '.cm-plot-figure.cm-plot-grab': { cursor: 'grab' },
    '.cm-plot-figure.cm-plot-grab:active': { cursor: 'grabbing' },
    '.cm-plot-overlay': { position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'hidden' },
    '.cm-plot-mark, .cm-plot-dot': { position: 'absolute', borderRadius: '50%', transform: 'translate(-50%, -50%)' },
    '.cm-plot-mark': { width: '7px', height: '7px', backgroundColor: 'var(--surface)', border: '1.5px solid var(--text-muted)' },
    '.cm-plot-dot': { width: '9px', height: '9px', backgroundColor: 'var(--plot-color)', border: '2px solid var(--surface)', boxShadow: '0 0 0 1px var(--plot-color)' },
    '.cm-plot-dot-mark': { backgroundColor: 'var(--text-muted)', boxShadow: '0 0 0 1px var(--text-muted)' },
    '.cm-plot-label': {
      position: 'absolute',
      width: 'max-content',
      maxWidth: 'calc(100% - 4px)',
      boxSizing: 'border-box',
      whiteSpace: 'normal',
      overflowWrap: 'anywhere',
      lineHeight: '1.4',
      padding: '2px 7px',
      borderRadius: '6px',
      border: '1px solid var(--border)',
      backgroundColor: 'var(--surface)',
      color: 'var(--text)',
      fontSize: '12px',
      fontVariantNumeric: 'tabular-nums',
      boxShadow: '0 1px 4px rgba(0, 0, 0, 0.12)'
    },
    '.cm-plot-dot-target': { outline: '2px solid var(--accent)', outlineOffset: '2px' },
    '.cm-plot button > svg': { display: 'block', margin: 'auto', pointerEvents: 'none' },
    '.cm-plot-label-actions': { display: 'inline-flex', whiteSpace: 'nowrap', verticalAlign: 'middle' },
    '.cm-plot-label-kind, .cm-plot-label-approx': { color: 'var(--text-muted)' },
    '.cm-plot-label .katex': { fontSize: '1.05em' },
    '.cm-plot-label-add, .cm-plot-label-remove': {
      minWidth: '22px',
      minHeight: '22px',
      pointerEvents: 'auto',
      marginLeft: '6px',
      border: '1px solid var(--border)',
      borderRadius: '4px',
      backgroundColor: 'var(--hover)',
      color: 'var(--text)',
      padding: '0 4px',
      cursor: 'pointer'
    },
    // Only the plot's own picture: a label's math is KaTeX, whose root sign and wide arrows are SVG too.
    '.cm-plot-figure > svg': { display: 'block', width: '100%', height: 'auto' },
    '.cm-plot-canvas': { display: 'block', width: '100%' },
    '.cm-plot-readout': {
      position: 'absolute',
      right: '6px',
      bottom: '4px',
      fontSize: '11px',
      color: 'var(--text-muted)',
      fontVariantNumeric: 'tabular-nums',
      pointerEvents: 'none'
    },
    '.cm-plot-actions button, .cm-plot-settings select, .cm-fit-link button': {
      minHeight: '24px',
      border: '1px solid var(--border)',
      borderRadius: '5px',
      backgroundColor: 'var(--surface)',
      color: 'var(--text-muted)',
      fontSize: '12px',
      padding: '1px 7px',
      cursor: 'pointer'
    },
    '.cm-plot-actions, .cm-plot-solid-tools, .cm-plot-settings:not([hidden])': {
      display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap'
    },
    '.cm-plot-actions': { justifyContent: 'flex-end', marginBottom: '5px' },
    '.cm-plot-actions button': { whiteSpace: 'nowrap' },
    '.cm-plot-lock, .cm-plot-solid-tools': { marginRight: 'auto' },
    '.cm-plot-actions button:hover, .cm-plot-actions button:focus-visible': { color: 'var(--text)', background: 'var(--hover)' },
    '.cm-plot-actions button[aria-pressed=true], .cm-plot-actions button[aria-expanded=true]': { color: 'var(--accent)', borderColor: 'var(--accent)' },
    '.cm-plot-settings:not([hidden])': { marginBottom: '6px', fontSize: '12px', columnGap: '18px' },
    '.cm-plot-settings label': { display: 'inline-flex', gap: '5px', alignItems: 'center', cursor: 'pointer' },
    '.cm-plot-settings input': { accentColor: 'var(--accent)' },
    '.cm-plot-details': { margin: '5px 2px 0', fontSize: '12px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' },
    '.cm-plot-local': { color: 'var(--text)' },
    '.cm-plot-muted': { opacity: '0.32' },
    '.cm-plot-figure path.cm-plot-active': { strokeWidth: '3.6px' },
    '.cm-plot-legend-item.cm-plot-active': { background: 'var(--hover)' },
    '.cm-plot-notes': { margin: '6px 2px 0', display: 'flex', flexDirection: 'column', gap: '3px' },
    '.cm-plot-legend': { display: 'flex', flexWrap: 'wrap', gap: '4px 16px' },
    '.cm-plot-legend-item': { display: 'inline-flex', alignItems: 'center', gap: '6px', maxWidth: '100%', overflowX: 'auto', overflowY: 'hidden', padding: '2px 0' },
    '.cm-plot-legend-item::before': {
      content: '""',
      display: 'inline-block',
      width: '14px',
      flexShrink: '0',
      height: '3px',
      borderRadius: '2px',
      backgroundColor: 'var(--plot-color)'
    },
    '.cm-plot-legend-item[data-dash]::before': {
      height: '0', width: '19px', backgroundColor: 'transparent', borderTop: '2px dashed var(--plot-color)'
    },
    '.cm-plot-legend-item[data-dash=dotted]::before': { borderTopStyle: 'dotted' },
    '.cm-plot-problem': { color: 'var(--danger)' },
    '.cm-fit-link': { margin: '4px 0 8px', overflowWrap: 'anywhere', whiteSpace: 'normal' },
    '.cm-fit-link button': { color: 'var(--accent)' },
    '.cm-fit-link button:hover': { background: 'var(--hover)' },
    '.cm-plot-hint': { color: 'var(--text-muted)' },
    '.cm-plot-intersection-results': { margin: '4px 2px 0', fontSize: '12px' },
    '.cm-plot-solutions': { maxHeight: '12em', overflow: 'auto' },
    '.cm-plot-solution': {
      display: 'flex', alignItems: 'center', gap: '10px', padding: '3px 6px',
      borderLeft: '2px solid #bb255c', margin: '3px 0', width: 'max-content', minWidth: '100%'
    },
    '.cm-plot-solution > span:first-child': { color: 'var(--text-muted)', flexShrink: '0' },
    '.cm-plot-solution.cm-plot-active': { backgroundColor: 'var(--hover)' },
    '.cm-plot-from-note': { color: 'var(--text-muted)' },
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

export const plotPreview: Extension = [plotField, plotTheme]

/** A visible plot needs just the plot widget and its themes. No editable
 * surface, Markdown parser, key bindings or undo history. */
export function mountCellPlot(parent: HTMLElement, block: Block): () => void {
  const widget = new PlotWidget({ ...block, frame: null }, false, 0, true, true)
  const view = new EditorView({
    parent, doc: '\uFFFC',
    extensions: [
      EditorState.readOnly.of(true), EditorView.editable.of(false), plotTheme,
      EditorView.decorations.of(Decoration.set([Decoration.replace({ widget, block: true }).range(0, 1)]))
    ]
  })
  return () => view.destroy()
}
