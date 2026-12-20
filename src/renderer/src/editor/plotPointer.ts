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
export interface Pin {
  x: number
  y: number
  item: number
  color: string
  mark?: Mark
  param?: { name: string; value: number }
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
  pins: Pins
  /** Adds a point to the block, as `A = (x, y)`. */
  write?(x: string, y: string): void
}

type Exact = [string, string] | null
const exacts = new Map<string, Exact | Promise<Exact>>()

function exactOf(key: string, ask: () => Promise<Exact>): Exact | undefined {
  const found = exacts.get(key)
  if (found === undefined) {
    if (exacts.size > 500) exacts.clear()
    const asked = ask().catch(() => null)
    exacts.set(key, asked)
    void asked.then((answer) => exacts.set(key, answer))
    return undefined
  }
  return found instanceof Promise ? undefined : found
}

function tex(latex: string): string {
  return katex.renderToString(latex, { throwOnError: false, strict: 'ignore', trust: false, output: 'html' })
}

/** A coordinate to read: four significant figures, and powers of ten for the very large and small. */
export function shortNumber(value: number): string {
  if (Math.abs(value) < 1e-12) return '0'
  const size = Math.abs(value)
  if (size >= 1e5 || size < 1e-3) return value.toExponential(2).replace('-', '−')
  return Number(value.toPrecision(4)).toString().replace('-', '−')
}

export class PlotPointer {
  readonly element: HTMLElement
  private hit: Hit | null = null
  private inspector: Inspector | null = null
  private waiting = 0

  constructor(private readonly host: PointerHost) {
    this.element = document.createElement('div')
    this.element.className = 'cm-plot-overlay'
  }

  private inspected(): Inspector {
    return (this.inspector ??= inspect(this.host.spec, this.host.scene(), this.host.values))
  }

  /** The values the plot is drawn with, whether from a slider, the block's own text or the note. */
  private fingerprint(): string {
    const env = environment(this.host.spec, this.host.values)
    return JSON.stringify(Object.keys(env).sort().map((name) => [name, env[name]]))
  }

  /** After the plot is drawn again: moved, zoomed, or a slider changed. */
  redrawn(): void {
    this.inspector = null
    this.hit = null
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
    this.render()
  }

  /** The pointer at (clientX, clientY); whether it is on a line. */
  move(clientX: number, clientY: number): boolean {
    const at = this.toPicture(clientX, clientY)
    this.hit = at ? this.inspected().near(at[0], at[1]) : null
    this.render()
    return this.hit !== null
  }

  leave(): void {
    this.hit = null
    this.render()
  }

  /** A click: keeps the point under the pointer, or takes away the one clicked. Whether it did either. */
  click(clientX: number, clientY: number): boolean {
    const at = this.toPicture(clientX, clientY)
    if (!at) return false
    const scene = this.host.scene()
    const { pins } = this.host
    const onPin = pins.list.findIndex((pin) => Math.hypot(this.px(pin.x, scene) - at[0], this.py(pin.y, scene) - at[1]) < 7)
    if (onPin >= 0) {
      pins.list.splice(onPin, 1)
      this.render()
      return true
    }
    const hit = this.inspected().near(at[0], at[1])
    if (!hit) return false
    pins.values = this.fingerprint()
    pins.list.push({ x: hit.x, y: hit.y, item: hit.item, color: hit.color, mark: hit.mark, param: hit.param })
    this.hit = null
    this.render()
    return true
  }

  private toPicture(clientX: number, clientY: number): [number, number] | null {
    const svg = this.element.parentElement?.querySelector(':scope > svg')
    const box = svg?.getBoundingClientRect()
    if (!box || box.width === 0) return null
    const scene = this.host.scene()
    return [((clientX - box.left) / box.width) * scene.width, ((clientY - box.top) / box.height) * scene.height]
  }

  private px(x: number, scene: Scene): number {
    return ((x - scene.view.x0) / (scene.view.x1 - scene.view.x0)) * scene.width
  }

  private py(y: number, scene: Scene): number {
    return scene.height - ((y - scene.view.y0) / (scene.view.y1 - scene.view.y0)) * scene.height
  }

  /** The exact value of a mark, if SymPy found one; undefined while it is asked, or when it cannot be. */
  private exact(mark: Mark | undefined): Exact | undefined {
    if (!mark?.exact || !window.stemma?.formulas?.symbolic) return undefined
    const request = exactRequest(mark.exact, this.host.spec, environment(this.host.spec, this.host.values))
    if (!request) return undefined
    const found = exactOf(JSON.stringify(request), async () => {
      const answer = await window.stemma.formulas.symbolic(request)
      if (!answer.ok || !answer.point || !answer.values) return null
      // Only an answer that is the point found.
      const [x, y] = answer.values
      const close = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b))
      return close(x, mark.x) && close(y, mark.y) ? answer.point : null
    })
    if (found === undefined) {
      // Shown when it comes.
      window.clearTimeout(this.waiting)
      this.waiting = window.setTimeout(() => this.render(), 300)
    }
    return found ?? undefined
  }

  private render(): void {
    const scene = this.host.scene()
    const out = this.element
    out.replaceChildren()
    const place = (element: HTMLElement, x: number, y: number): HTMLElement => {
      element.style.left = `${(this.px(x, scene) / scene.width) * 100}%`
      element.style.top = `${(this.py(y, scene) / scene.height) * 100}%`
      out.append(element)
      return element
    }
    const hit = this.hit
    // The marks of the line under the pointer.
    if (hit) {
      for (const mark of this.inspected().marksOf(hit.item)) {
        const dot = document.createElement('div')
        dot.className = 'cm-plot-mark'
        place(dot, mark.x, mark.y)
      }
    }
    for (const pin of this.host.pins.list) this.point(place, pin, true)
    if (hit) this.point(place, { ...hit }, false)
  }

  private point(place: (element: HTMLElement, x: number, y: number) => HTMLElement, pin: Pin, pinned: boolean): void {
    const scene = this.host.scene()
    const dot = document.createElement('div')
    dot.className = 'cm-plot-dot' + (pin.mark ? ' cm-plot-dot-mark' : '')
    dot.style.setProperty('--plot-color', pin.color)
    if (pinned) dot.title = t('plot.unpin')
    place(dot, pin.x, pin.y)

    const label = document.createElement('div')
    label.className = 'cm-plot-label' + (pinned ? ' cm-plot-label-pinned' : '')
    const exact = this.exact(pin.mark)
    if (pin.mark) {
      const kind = document.createElement('span')
      kind.className = 'cm-plot-label-kind'
      kind.textContent = t(`plot.mark.${pin.mark.kind}`)
      label.append(kind, ' ')
    }
    const decimals = `(${shortNumber(pin.x)}, ${shortNumber(pin.y)})`
    if (exact) {
      const math = document.createElement('span')
      math.innerHTML = tex(`\\left(${exact[0]},\\ ${exact[1]}\\right)`)
      label.append(math)
      // The decimals too, unless they say the same.
      if (exact.some((text) => !/^-?\d+$/.test(text))) {
        const approx = document.createElement('span')
        approx.className = 'cm-plot-label-approx'
        approx.textContent = `≈ ${decimals}`
        label.append(' ', approx)
      }
    } else label.append(decimals)
    if (pin.param) {
      const param = document.createElement('span')
      param.className = 'cm-plot-label-approx'
      param.textContent = `${plainName(pin.param.name)} = ${shortNumber(pin.param.value)}`
      label.append('  ', param)
    }
    if (pinned && this.host.write) {
      const add = document.createElement('button')
      add.type = 'button'
      add.className = 'cm-plot-label-add'
      add.textContent = '+'
      add.title = t('plot.writePoint')
      add.addEventListener('pointerdown', (event) => event.stopPropagation())
      add.addEventListener('click', (event) => {
        event.stopPropagation()
        const [x, y] = exact && exact.every((text) => text.length <= 40) ? exact : [written(pin.x), written(pin.y)]
        this.host.write?.(x, y)
      })
      label.append(add)
    }
    // Labels go to the side with room.
    const right = this.px(pin.x, scene) < scene.width * 0.7
    const below = this.py(pin.y, scene) < 36
    label.classList.add(right ? 'cm-plot-label-right' : 'cm-plot-label-left', below ? 'cm-plot-label-below' : 'cm-plot-label-above')
    place(label, pin.x, pin.y)
  }
}
