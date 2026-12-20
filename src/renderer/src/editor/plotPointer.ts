import katex from '../katex'
import { exactRequest, written } from '../../../shared/plot/exact'
import { inspect } from '../../../shared/plot/inspect'
import type { Hit, Inspector, Mark } from '../../../shared/plot/inspect'
import type { PlotSpec } from '../../../shared/plot/read'
import { environment } from '../../../shared/plot/scene'
import type { Scene } from '../../../shared/plot/scene'
import { plainName } from '../../../shared/plot/svg'
import { t } from '../i18n'

/**
 * The pointer on a plot, as on Desmos: near a line, the point of it under
 * the pointer and its coordinates; the line's zeros, highest and lowest
 * points and where it meets the others as grey dots, which the pointer
 * snaps to; a click keeps a point shown, and its label can add it to the
 * block. Where SymPy can, a marked point also gets its exact value, as
 * x = π/4.
 */

/** A point kept on the plot by a click. */
export type Pin = Hit

interface PointLabel {
  pin: Pin
  dot: HTMLElement
  label: HTMLElement
}

/** The pins of a plot, and the values of the sliders they were made at. */
export interface Pins {
  list: Pin[]
  values: string
}

export interface PointerHost {
  spec: PlotSpec
  values: Record<string, number>
  scene(): Scene
  options(): { snap: boolean; digits: number }
  highlight(item: number | null): void
  pins: Pins
  /** Adds a point to the block, as `A = (x, y)`. */
  write?(x: string, y: string): void
}

type Exact = [string, string] | null
const exacts = new Map<string, Exact | Promise<Exact>>()

function exactOf(key: string, ask: () => Promise<Exact>): Exact | Promise<Exact> {
  const found = exacts.get(key)
  if (found === undefined) {
    if (exacts.size > 500) exacts.clear()
    const asked = ask().catch(() => null)
    exacts.set(key, asked)
    void asked.then((answer) => exacts.set(key, answer))
    return asked
  }
  return found
}

function tex(latex: string): string {
  return katex.renderToString(latex, { throwOnError: false, strict: 'ignore', trust: false, output: 'html' })
}

/** Significant figures for a coordinate, with powers of ten for the very large and small. */
export function shortNumber(value: number, digits = 4): string {
  const rounded = Number(value.toPrecision(digits))
  const size = Math.abs(rounded)
  const text = size >= 1e5 || (size > 0 && size < 1e-3) ? rounded.toExponential() : String(rounded)
  return text.replace('-', '−')
}

export class PlotPointer {
  readonly element: HTMLElement
  private hit: Hit | null = null
  private inspector: Inspector | null = null
  private env: Record<string, number> = {}
  private kept: PointLabel[] = []
  private hover: PointLabel | null = null
  private readonly marks = document.createElement('div')
  private readonly resize = new ResizeObserver(() => this.positionLabels())

  constructor(private readonly host: PointerHost) {
    this.element = document.createElement('div')
    this.element.className = 'cm-plot-overlay'
    this.element.append(this.marks)
    this.resize.observe(this.element)
  }

  destroy(): void {
    this.resize.disconnect()
    this.element.replaceChildren()
  }

  private inspected(): Inspector {
    return (this.inspector ??= inspect(this.host.spec, this.host.scene(), this.host.values))
  }

  /** The values the plot is drawn with, whether from a slider, the block's own text or the note. */
  private fingerprint(): string {
    const env = this.env
    return JSON.stringify(Object.keys(env).sort().map((name) => [name, env[name]]))
  }

  /** After the plot is drawn again: moved, zoomed, or a slider changed. */
  redrawn(): void {
    this.inspector = null
    this.env = environment(this.host.spec, this.host.values)
    const { pins } = this.host
    const values = this.fingerprint()
    if (pins.values !== values) {
      pins.values = values
      // A marked point follows its mark, as the meeting of two lines does while a slider moves; the others go.
      const marks = pins.list.some((pin) => pin.mark) ? this.inspected().marks() : []
      pins.list = pins.list.flatMap((pin) => {
        if (!pin.mark) return []
        const same = marks.filter((mark) => mark.kind === pin.mark!.kind && pin.mark!.items.every((item) => mark.items.includes(item)))
        const scene = this.host.scene()
        const scale = (dx: number, dy: number): number =>
          Math.hypot((dx * scene.width) / (scene.view.x1 - scene.view.x0), (dy * scene.height) / (scene.view.y1 - scene.view.y0))
        const nearest = same.sort((a, b) => scale(a.x - pin.x, a.y - pin.y) - scale(b.x - pin.x, b.y - pin.y))[0]
        return nearest && scale(nearest.x - pin.x, nearest.y - pin.y) < 60 ? [{ ...pin, x: nearest.x, y: nearest.y, mark: nearest }] : []
      })
    }
    this.renderPins()
  }

  /** Measure distance in CSS pixels even after fitting the drawing into a narrow editor. */
  private pick(clientX: number, clientY: number): Hit | null {
    const box = this.element.getBoundingClientRect()
    if (!box.width || !box.height) return null
    const x = clientX - box.left
    const y = clientY - box.top
    const scene = this.host.scene()
    const { snap } = this.host.options()
    const scale = scene.width / box.width
    const nearest = (qx: number, qy: number, radius: number): Pin | null => {
      let best: Pin | null = null
      for (const { pin } of this.kept) {
        const d = Math.hypot(this.px(pin.x, scene) / scale - qx, this.py(pin.y, scene) / scale - qy)
        if (d <= radius) [best, radius] = [pin, d]
      }
      return best
    }
    const pin = nearest(x, y, snap ? 12 : 4.5)
    if (pin) return pin
    const hit = this.inspected().near(x * scale, y * scale, (snap ? 12 : 4) * scale, snap ? 9 * scale : 0)
    if (!hit) return null
    // Projecting onto a steep curve may land on an existing pin even when the cursor missed its dot.
    return nearest(this.px(hit.x, scene) / scale, this.py(hit.y, scene) / scale, snap ? 10 : 1) ?? hit
  }

  move(clientX: number, clientY: number): boolean {
    const hit = this.pick(clientX, clientY)
    this.showHover(hit)
    return hit !== null
  }

  leave(): void {
    this.showHover(null)
  }

  /** Hover and click target the very same pin, even if several are nearby. */
  click(clientX: number, clientY: number): boolean {
    const hit = this.pick(clientX, clientY)
    if (!hit) return false
    const { pins } = this.host
    if (pins.list.includes(hit)) this.remove(hit)
    else {
      pins.list.push(hit)
      this.renderPins()
    }
    return true
  }

  private remove(pin: Pin): void {
    this.host.pins.list = this.host.pins.list.filter((p) => p !== pin)
    this.renderPins()
  }

  private px(x: number, scene: Scene): number {
    return ((x - scene.view.x0) / (scene.view.x1 - scene.view.x0)) * scene.width
  }

  private py(y: number, scene: Scene): number {
    return scene.height - ((y - scene.view.y0) / (scene.view.y1 - scene.view.y0)) * scene.height
  }

  /** Update the text in place when SymPy replies, leaving the pin buttons intact during a click. */
  private exact(mark: Mark | undefined): Exact | Promise<Exact> {
    if (!mark?.exact || !window.stemma?.formulas?.symbolic) return null
    const request = exactRequest(mark.exact, this.host.spec, this.env)
    if (!request) return null
    return exactOf(JSON.stringify(request), async () => {
      const answer = await window.stemma.formulas.symbolic(request)
      if (!answer.ok || !answer.point || !answer.values) return null
      const [x, y] = answer.values
      const close = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b))
      return close(x, mark.x) && close(y, mark.y) ? answer.point : null
    })
  }

  private renderPins(): void {
    this.leave()
    for (const point of this.kept) this.discard(point)
    const { view } = this.host.scene()
    this.kept = this.host.pins.list
      .filter((p) => p.x >= view.x0 && p.x <= view.x1 && p.y >= view.y0 && p.y <= view.y1)
      .map((p) => this.point(p, true))
  }

  private discard({ label, dot }: PointLabel): void {
    this.resize.unobserve(label)
    label.remove()
    dot.remove()
  }

  private showHover(hit: Hit | null): void {
    if (this.hit === hit) return
    if (this.hit?.item !== hit?.item) {
      this.host.highlight(hit?.item ?? null)
      this.marks.replaceChildren()
      if (hit && this.host.options().snap) {
        for (const mark of this.inspected().marksOf(hit.item)) this.dot(mark, 'cm-plot-mark', this.marks)
      }
    }
    this.hit = hit
    if (this.hover) this.discard(this.hover)
    this.hover = null
    for (const { pin, dot } of this.kept) dot.classList.toggle('cm-plot-dot-target', hit === pin)
    if (hit && !this.host.pins.list.includes(hit)) this.hover = this.point(hit, false)
  }

  private dot(p: { x: number; y: number }, className: string, parent: HTMLElement): HTMLElement {
    const scene = this.host.scene()
    const dot = document.createElement('div')
    dot.className = className
    dot.style.left = `${(this.px(p.x, scene) / scene.width) * 100}%`
    dot.style.top = `${(this.py(p.y, scene) / scene.height) * 100}%`
    parent.append(dot)
    return dot
  }

  private point(pin: Pin, pinned: boolean): PointLabel {
    const dot = this.dot(pin, 'cm-plot-dot' + (pin.mark ? ' cm-plot-dot-mark' : ''), this.element)
    dot.style.setProperty('--plot-color', pin.color)
    if (pinned) dot.title = t('plot.unpin')
    const label = document.createElement('div')
    label.className = 'cm-plot-label' + (pinned ? ' cm-plot-label-pinned' : '')
    if (pin.mark) {
      const kind = document.createElement('span')
      kind.className = 'cm-plot-label-kind'
      kind.textContent = t(`plot.mark.${pin.mark.kind}`)
      label.append(kind, ' ')
    }
    const { digits } = this.host.options()
    const decimals = `(${shortNumber(pin.x, digits)}, ${shortNumber(pin.y, digits)})`
    const coordinates = document.createElement('span')
    coordinates.textContent = decimals
    label.append(coordinates)
    let exact: Exact = null
    const show = (answer: Exact): void => {
      if (!answer) return
      exact = answer
      coordinates.innerHTML = tex(`\\left(${answer[0]},\\ ${answer[1]}\\right)`)
      if (answer.some((text) => !/^-?\d+$/.test(text))) {
        const approx = document.createElement('span')
        approx.className = 'cm-plot-label-approx'
        approx.textContent = `≈ ${decimals}`
        coordinates.append(' ', approx)
      }
    }
    const result = this.exact(pin.mark)
    if (result instanceof Promise) void result.then((answer) => { if (this.element.contains(label)) show(answer) })
    else show(result)

    const parameter = (name: string, value: number): void => {
      const param = document.createElement('span')
      param.className = 'cm-plot-label-approx'
      param.textContent = `${plainName(name)} = ${shortNumber(value, digits)}`
      label.append('  ', param)
    }
    if (pin.param) parameter(pin.param.name, pin.param.value)
    const family = this.host.spec.items[pin.item]?.familyMember
    if (family && Number.isFinite(this.env[family.symbol])) parameter(family.name, this.env[family.symbol])

    if (pinned) {
      // Keep clicks on a label from pinning a second point on a curve behind it.
      label.style.pointerEvents = 'auto'
      label.style.cursor = 'default'
      label.addEventListener('pointerenter', () => this.showHover(pin))
      for (const event of ['pointerdown', 'pointermove', 'click', 'dblclick']) label.addEventListener(event, (e) => e.stopPropagation())
      const actions = document.createElement('span')
      actions.className = 'cm-plot-label-actions'
      const button = (name: string, text: string, title: string, click: () => void): void => {
        const control = document.createElement('button')
        control.type = 'button'
        control.className = 'cm-plot-label-' + name
        control.textContent = text
        control.title = title
        control.setAttribute('aria-label', title)
        control.addEventListener('click', click)
        actions.append(control)
      }
      if (this.host.write) button('add', '+', t('plot.writePoint'), () => {
        const precision = Math.max(6, digits)
        const [x, y] = exact && exact.every((text) => text.length <= 40) ? exact : [written(pin.x, precision), written(pin.y, precision)]
        this.host.write?.(x, y)
      })
      button('remove', '×', t('plot.removePin'), () => this.remove(pin))
      label.append(actions)
    }
    this.element.append(label)
    this.resize.observe(label)
    return { dot, label, pin }
  }

  /** Fit the measured labels again after a pane resize, a font load or an exact result. */
  private positionLabels(): void {
    const { clientWidth: width, clientHeight: height } = this.element
    if (!width || !height) return
    const scene = this.host.scene()
    const occupied: { left: number; right: number; top: number; bottom: number }[] = []
    const points = this.hover ? [...this.kept, this.hover] : this.kept
    const positions = points.map(({ label, pin }) => {
      const x = this.px(pin.x, scene) * width / scene.width
      const y = this.py(pin.y, scene) * height / scene.height
      const w = label.offsetWidth
      const h = label.offsetHeight
      const sides = [x + 13, x - 13 - w]
      const rows = [y - h - 7, y + 10]
      if (sides[0] + w > width - 2) sides.reverse()
      if (rows[0] < 2) rows.reverse()
      // Prefer an empty quadrant. A long label can go directly above or below its point.
      const candidates = rows.flatMap((top) => sides.map((left) => ({
        left: Math.max(2, Math.min(left, width - 2 - w)), top: Math.max(2, Math.min(top, height - 2 - h))
      })))
      const { left, top } = candidates.find((at) => !occupied.some((other) =>
        at.left < other.right && at.left + w > other.left && at.top < other.bottom && at.top + h > other.top
      )) ?? candidates[0]
      occupied.push({ left, top, right: left + w, bottom: top + h })
      return { label, left, top }
    })
    for (const { label, left, top } of positions) {
      label.style.left = `${left}px`
      label.style.top = `${top}px`
    }
  }
}
