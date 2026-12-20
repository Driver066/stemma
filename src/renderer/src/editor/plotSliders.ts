import { EditorView } from '@codemirror/view'
import type { Param } from '../../../shared/plot/read'
import { plainName } from '../../../shared/plot/svg'
import { symbolLatex } from '../../../shared/symbolic'
import { t } from '../i18n'
import katex from '../katex'

type Mode = 'loop' | 'once' | 'bounce'

interface Playback {
  mode: Mode
  speed: number
  // Keep the bounds chosen for an unbounded slider while it is being used.
  // Recomputing them from each new value would move the ends as well as the thumb.
  bounds?: Pick<Param, 'min' | 'max' | 'value'>
  backwards: boolean
}

export interface SliderPrefs {
  playback?: Map<string, Playback>
  // Handed to the replacement widget only while a change is being written.
  playing?: Map<string, number>
}

/** About two hundred steps, in increments of 1, 2 or 5 times a power of ten. */
function sliderStep(param: Param): number {
  const raw = (param.max - param.min) / 200
  const power = Math.pow(10, Math.floor(Math.log10(raw)))
  for (const step of [1, 2, 5]) if (step * power >= raw) return step * power
  return 10 * power
}

/** Round only adjustments, never a value supplied by the note or the number editor. */
export function sliderValue(param: Param, value: number): number {
  const { min, max } = param
  if (value <= min) return min
  if (value >= max) return max
  const step = sliderStep(param)
  const next = min + Math.round((value - min) / step) * step
  // A range such as [−0.7, 0.7] can otherwise give 1.11e−16 at the origin.
  const rounded = Math.abs(next) <= Number.EPSILON * Math.abs(min) ? 0 : Number(next.toPrecision(15))
  return Math.min(max, Math.max(min, rounded))
}

/** Numeric assignments in a plot take decimal literals. Avoid turning 1e-7 into an expression in e. */
export function writtenValue(value: number): string {
  const [coefficient, exponent] = String(Math.abs(value)).split('e')
  if (!exponent) return String(value)
  const digits = coefficient.replace('.', '')
  const point = 1 + Number(exponent)
  const sign = value < 0 ? '-' : ''
  if (point <= 0) return sign + '0.' + '0'.repeat(-point) + digits
  return sign + digits.padEnd(point, '0')
}

/** Fraction of the range after advancing by `distance` sweeps, accounting for missed frames at either end. */
export function advanceSlider(position: number, backwards: boolean, distance: number, mode: Mode) {
  const next = (backwards && mode === 'bounce' ? 2 - position : position) + distance
  if (mode === 'once') return { position: Math.min(1, next), backwards: false, done: next >= 1 }
  const phase = next % (mode === 'bounce' ? 2 : 1)
  return { position: phase > 1 ? 2 - phase : phase, backwards: phase >= 1, done: false }
}

function select(label: string, className: string, choices: [string, string][], value: string): HTMLSelectElement {
  const menu = document.createElement('select')
  menu.className = className
  menu.title = label
  menu.setAttribute('aria-label', label)
  for (const [key, text] of choices) menu.add(new Option(text, key))
  menu.value = value
  return menu
}

export function plotSliders(
  params: Param[],
  values: Record<string, number>,
  draw: () => void,
  write: (names: string[]) => void,
  prefs: SliderPrefs
) {
  const box = document.createElement('div')
  box.className = 'cm-plot-sliders'
  const playback = (prefs.playback ??= new Map<string, Playback>())
  const running = new Map<string, number>()
  const shows = new Map<string, () => void>()
  const ticks = new Map<string, (now: number) => boolean>()
  let frame = 0

  // Writing a number replaces the controls. Restore keyboard focus and let other
  // parameters keep moving, without carrying animations over to a reopened note.
  const commit = (names: string[]): void => {
    const root = box.closest('.cm-plot')
    const focus = document.activeElement
    const row = focus?.closest('.cm-plot-slider')
    const index = row ? Array.from(box.children).indexOf(row) : -1
    for (const param of params) {
      if (!names.includes(param.name) || values[param.name] === undefined) continue
      playback.get(param.name)!.bounds = { min: param.min, max: param.max, value: values[param.name] }
    }
    prefs.playing = running
    try {
      write(names)
    } finally {
      delete prefs.playing
    }
    if (index >= 0 && focus && !focus.isConnected && document.activeElement === document.body) {
      const replacement = root?.querySelectorAll('.cm-plot-slider')[index]
      replacement?.querySelector<HTMLElement>('.' + focus.classList[0])?.focus({ preventScroll: true })
    }
  }

  // A single redraw per frame even when several sliders are playing.
  const tick = (now: number): void => {
    frame = 0
    if (!box.isConnected || !running.size) return
    const done: string[] = []
    let changed = false
    for (const name of running.keys()) {
      const before = values[name]
      if (ticks.get(name)!(now)) done.push(name)
      if (before !== values[name]) changed = true
    }
    if (changed) draw()
    if (done.length) commit(done)
    if (box.isConnected && running.size) frame = requestAnimationFrame(tick)
  }

  for (const param of params) {
    const name = param.name
    const label = plainName(name)
    const settings: Playback = playback.get(name) ?? { speed: 1, mode: 'loop', backwards: false }
    playback.set(name, settings)
    if (settings.bounds?.value === param.value) {
      param.min = settings.bounds.min
      param.max = settings.bounds.max
    } else {
      settings.bounds = undefined
    }
    const { min, max } = param
    const row = document.createElement('div')
    row.className = 'cm-plot-slider'
    const lhs = document.createElement('span')
    lhs.className = 'cm-plot-slider-name'
    katex.render(symbolLatex(name) + ' =', lhs, { throwOnError: false, strict: 'ignore', trust: false, output: 'html' })
    const input = document.createElement('input')
    input.className = 'cm-plot-range'
    input.type = 'range'
    input.min = String(min)
    input.max = String(max)
    input.step = 'any'
    input.setAttribute('aria-label', label)
    const shown = document.createElement('button')
    shown.type = 'button'
    shown.className = 'cm-plot-slider-value'
    shown.title = t('plot.setValue', { name: label, min: String(min), max: String(max) })
    const play = document.createElement('button')
    play.type = 'button'
    play.className = 'cm-plot-play'
    const speed = select(t('plot.speed', { name: label }), 'cm-plot-speed',
      [0.25, 0.5, 1, 2, 4].map(x => [String(x), x + '×']), String(settings.speed))
    const mode = select(t('plot.mode', { name: label }), 'cm-plot-mode',
      [['loop', t('plot.loop')], ['once', t('plot.once')], ['bounce', t('plot.bounce')]], settings.mode)
    speed.onchange = () => { settings.speed = Number(speed.value) }
    mode.onchange = () => {
      settings.mode = mode.value as Mode
      settings.backwards = false
    }

    const current = (): number => values[name] ?? param.value
    const show = (): void => {
      input.value = String(current())
      shown.textContent = String(current())
      shown.setAttribute('aria-label', shown.title + ' · ' + shown.textContent)
    }
    let last = 0
    const playing = (position: number | null): void => {
      if (position !== null) {
        running.set(name, position)
        last = performance.now()
        if (!frame) frame = requestAnimationFrame(tick)
      } else {
        running.delete(name)
      }
      play.textContent = position === null ? '▶︎' : '❚❚'
      play.title = t(position === null ? 'plot.play' : 'plot.pause', { name: label })
      play.setAttribute('aria-label', play.title)
    }
    ticks.set(name, (now) => {
      const delta = (Math.max(0, now - last) * settings.speed) / 4000
      last = now
      const next = advanceSlider(running.get(name)!, settings.backwards, delta, settings.mode)
      settings.backwards = next.backwards
      if (next.done) playing(null)
      else running.set(name, next.position)
      values[name] = next.done ? max : sliderValue(param, min + next.position * (max - min))
      show()
      return next.done
    })
    play.onclick = () => {
      if (running.has(name)) {
        playing(null)
        commit([name])
      } else {
        const position = (current() - min) / (max - min)
        playing(position === 1 && settings.mode !== 'bounce' ? 0 : position)
      }
    }
    const manual = (): void => {
      if (running.has(name)) playing(null)
      settings.backwards = false
      show()
    }
    shows.set(name, manual)
    input.oninput = () => {
      values[name] = sliderValue(param, Number(input.value))
      manual()
      draw()
    }
    input.onchange = () => commit([name])
    // A native step would round even a precise initial value. Keep "any" and
    // supply the same increments as the mouse for the arrow and page keys.
    input.onkeydown = (event) => {
      const steps: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }
      const delta = steps[event.key]
      if (!delta) return
      event.preventDefault()
      values[name] = sliderValue(param, current() + delta * sliderStep(param))
      manual()
      draw()
      commit([name])
    }

    shown.onclick = () => {
      const edit = document.createElement('input')
      edit.className = 'cm-plot-number'
      edit.type = 'number'
      edit.step = 'any'
      edit.min = input.min
      edit.max = input.max
      edit.required = true
      edit.value = String(current())
      edit.setAttribute('aria-label', shown.title)
      const paused = running.has(name)
      if (paused) playing(null)
      const finish = (save: boolean, restoreFocus: boolean): void => {
        if (!edit.isConnected) return
        const value = save && edit.validity.valid ? edit.valueAsNumber : current()
        edit.onblur = null
        edit.replaceWith(shown)
        if (restoreFocus) shown.focus({ preventScroll: true })
        if (value !== current() || paused) {
          values[name] = value
          manual()
          draw()
          commit([name])
        }
      }
      edit.onkeydown = (event) => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
        if (event.key === 'Enter' && !edit.reportValidity()) return
        finish(event.key === 'Enter', true)
      }
      edit.onblur = () => finish(true, false)
      shown.replaceWith(edit)
      edit.focus()
      edit.select()
    }

    const resumed = prefs.playing?.get(name)
    if (resumed !== undefined) values[name] = sliderValue(param, min + resumed * (max - min))
    playing(resumed ?? null)
    show()
    const transport = document.createElement('span')
    transport.className = 'cm-plot-transport'
    transport.append(play, speed, mode)
    row.append(lhs, shown, input, transport)
    box.append(row)
  }
  return { box, show: (name: string) => shows.get(name)?.(), commit }
}

export const plotSliderTheme = EditorView.baseTheme({
  '.cm-plot-sliders': { display: 'flex', flexWrap: 'wrap', gap: '4px 18px', margin: '6px 2px 0' },
  '.cm-plot-slider': { display: 'flex', alignItems: 'center', gap: '4px', flex: '1 1 320px', minWidth: '0', flexWrap: 'wrap' },
  '.cm-plot-slider-name': { minWidth: '1.8em', textAlign: 'right' },
  '.cm-plot-range': { flex: '1 1 72px', minWidth: '56px', accentColor: 'var(--accent)' },
  '.cm-plot-slider button': { border: 'none', background: 'none', color: 'var(--text)', cursor: 'pointer', font: 'inherit', padding: '1px 3px', borderRadius: '4px', minHeight: '24px' },
  '.cm-plot-slider button:hover': { backgroundColor: 'var(--hover)' },
  '.cm-plot-slider-value': { fontVariantNumeric: 'tabular-nums', textDecoration: 'underline dotted var(--text-muted)', textUnderlineOffset: '3px', minWidth: '3em', textAlign: 'left' },
  '.cm-plot-transport': { display: 'inline-flex', alignItems: 'center', gap: '4px', marginLeft: 'auto' },
  '.cm-plot-play': { width: '24px' },
  '.cm-plot-slider select, .cm-plot-number': { backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '4px', color: 'var(--text)', fontSize: '12px', minHeight: '24px' },
  '.cm-plot-number': { width: '9em', padding: '1px 4px' }
})
