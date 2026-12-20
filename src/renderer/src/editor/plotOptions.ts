import type { EditorView } from '@codemirror/view'
import type { PlotSpec } from '../../../shared/plot/read'
import { environment } from '../../../shared/plot/scene'
import type { Scene } from '../../../shared/plot/scene'
import type { SolidScene } from '../../../shared/plot/solid'
import { plainName } from '../../../shared/plot/svg'
import { t } from '../i18n'
import type { SliderPrefs } from './plotSliders'

export interface PlotPrefs extends SliderPrefs {
  snap: boolean
  digits: number
  intersections?: boolean
  expanded?: boolean
}

// As for the camera and pins, trying a view in one note must not affect another.
const options = new WeakMap<EditorView, Map<string, PlotPrefs>>()

export function preferences(view: EditorView, key: string): PlotPrefs {
  let byKey = options.get(view)
  if (!byKey) options.set(view, (byKey = new Map()))
  let prefs = byKey.get(key)
  if (!prefs) {
    prefs = { snap: true, digits: 4 }
    byKey.set(key, prefs)
    if (byKey.size > 50) byKey.delete(byKey.keys().next().value as string)
  }
  return prefs
}

/** Keep the controls outside the drawing so the user can inspect a point even at the top edge. */
export function plotOptions(root: HTMLElement, prefs: PlotPrefs, refresh: () => void, lock?: HTMLButtonElement): void {
  const actions = root.querySelector<HTMLElement>('.cm-plot-actions')!
  const reset = root.querySelector<HTMLButtonElement>('.cm-plot-reset')!
  const tools = root.querySelector<HTMLElement>('.cm-plot-solid-tools')
  const panel = document.createElement('div')
  panel.className = 'cm-plot-settings'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'cm-plot-options'
  button.textContent = t('plot.options')
  const expand = (open: boolean): void => {
    prefs.expanded = open
    panel.hidden = !open
    button.setAttribute('aria-expanded', String(open))
  }
  expand(!!prefs.expanded)
  button.addEventListener('click', () => expand(!!panel.hidden))
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      expand(false)
      button.focus({ preventScroll: true })
    }
  })
  const snapping = document.createElement('label')
  const snap = document.createElement('input')
  snap.type = 'checkbox'
  snap.className = 'cm-plot-snap'
  snap.checked = prefs.snap
  snap.addEventListener('change', () => {
    prefs.snap = snap.checked
    refresh()
  })
  snapping.append(snap, t('plot.snap'))
  const precision = document.createElement('label')
  const digits = document.createElement('select')
  digits.className = 'cm-plot-digits'
  digits.title = t('plot.precisionHint')
  for (const n of [4, 6, 8, 10, 12, 15]) digits.add(new Option(String(n), String(n)))
  digits.value = String(prefs.digits)
  digits.addEventListener('change', () => {
    prefs.digits = Number(digits.value)
    refresh()
  })
  precision.append(t('plot.digits'), digits)
  panel.append(snapping, precision)
  actions.prepend(button)
  if (tools) actions.prepend(tools)
  if (lock) actions.prepend(lock)
  actions.append(reset)
  root.prepend(actions, panel)
}

/** Exact multiples on axes marked in π, numerical bounds after moving the view. */
export function bound(value: number, digits: number, pi: boolean): string {
  if (pi && value !== 0) {
    for (const d of [1, 2, 3, 4, 6, 8, 12]) {
      const n = Math.round((value * d) / Math.PI)
      if (n && Number.isSafeInteger(n) && Math.abs((n * Math.PI) / d - value) < 1e-12) {
        return (n < 0 ? '−' : '') + (Math.abs(n) === 1 ? '' : String(Math.abs(n))) + 'π' + (d === 1 ? '' : '/' + d)
      }
    }
  }
  return Number(value.toPrecision(digits)).toString().replace('-', '−')
}

export function plotDetails(spec: PlotSpec, prefs: PlotPrefs) {
  const element = document.createElement('div')
  element.className = 'cm-plot-details'
  const bounds = document.createElement('div')
  bounds.className = 'cm-plot-bounds'
  const local = document.createElement('div')
  local.className = 'cm-plot-local'
  const names = [
    ...spec.params.map(p => p.name),
    // Family expansion and functions introduce private names, not assignments the reader wrote.
    ...[...spec.constants.keys()].filter(name => !name.includes('#') && !spec.fromNote.some(item => item.name === name))
  ]
  element.append(bounds)
  if (names.length) element.append(local)
  const update = (scene: Scene | SolidScene, values: Record<string, number>): void => {
    const { digits } = prefs
    const axis = (name: string, a: number, b: number, pi = false): string => {
      // Zoom can bring both ends to the same rounded number.
      let n = digits
      while (n < 17 && a.toPrecision(n) === b.toPrecision(n)) n++
      return `${plainName(name)} ∈ [${bound(a, n, pi)}, ${bound(b, n, pi)}]`
    }
    const ranges = 'box' in scene
      ? [axis('x', scene.box.x0, scene.box.x1), axis('y', scene.box.y0, scene.box.y1), axis('z', scene.box.z0, scene.box.z1)]
      : [axis(scene.horizontal, scene.view.x0, scene.view.x1, scene.piX), axis(scene.vertical, scene.view.y0, scene.view.y1, scene.piY)]
    const label = [t('plot.bounds'), ...ranges].join('　')
    if (bounds.textContent !== label) bounds.textContent = label
    if (!names.length) return
    const env = environment(spec, values)
    const entries = names.filter(name => Number.isFinite(env[name])).map(name => {
      const value = spec.params.some(p => p.name === name) ? String(env[name]) : bound(env[name], digits, false)
      return `${plainName(name)} = ${value}`
    })
    const text = entries.length ? [t('plot.localValues'), ...entries].join('　') : ''
    if (local.textContent !== text) local.textContent = text
  }
  return { element, update }
}

export function highlightPlot(figure: HTMLElement, legend: HTMLElement[], spec: PlotSpec, item: number | null): void {
  const line = item === null ? undefined : spec.items[item]?.line
  const mark = (node: Element, active: boolean): void => {
    node.classList.toggle('cm-plot-active', line !== undefined && active)
    node.classList.toggle('cm-plot-muted', line !== undefined && !active)
  }
  for (const shape of figure.querySelectorAll('[data-plot-item]')) mark(shape, Number(shape.getAttribute('data-plot-item')) === item)
  for (const entry of legend) mark(entry, Number(entry.dataset.line) === line)
}
