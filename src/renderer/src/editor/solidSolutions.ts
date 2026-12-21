import type { SymbolicAnswer, SymbolicRequest } from '../../../shared/symbolic'
import type { PlotSpec } from '../../../shared/plot/read'
import type { SolidScene } from '../../../shared/plot/solid'
import { solidExactRequest } from '../../../shared/plot/solidExact'
import { solidIntersections } from '../../../shared/plot/solidIntersections'
import type { SolidIntersections } from '../../../shared/plot/solidIntersections'
import { getSettings } from '../settings'
import { t } from '../i18n'
import katex from '../katex'

// Share the same calculation across widgets, including a slider's writeback.
// A failure (missing Python, timeout, etc.) must be retryable on the next visit.
const answers = new Map<string, Promise<SymbolicAnswer>>()
function solve(request: SymbolicRequest, python: string): Promise<SymbolicAnswer> {
  const key = JSON.stringify([python, request])
  const known = answers.get(key)
  if (known) return known
  const answer = window.stemma.formulas.symbolic(request)
    .catch((): SymbolicAnswer => ({ ok: false }))
  answers.set(key, answer)
  if (answers.size > 12) answers.delete(answers.keys().next().value as string)
  void answer.then(reply => {
    if ((!reply.ok || !reply.cuts?.length) && answers.get(key) === answer) answers.delete(key)
  })
  return answer
}

/** Keep geometry available to the pointer during a solve. A new scene, a
 * change of interpreter or closing the view invalidates outstanding replies.
 * Turning or zooming the camera never changes the equations. */
export function solidSolutions(spec: PlotSpec, repaint: () => void) {
  const element = document.createElement('div')
  element.className = 'cm-plot-intersection-results'
  element.hidden = true
  const status = document.createElement('div')
  status.className = 'cm-plot-hint cm-plot-intersection-status'
  status.setAttribute('role', 'status')
  const formulas = document.createElement('div')
  formulas.className = 'cm-plot-solutions'
  element.append(status, formulas)

  let current: SolidScene | undefined
  let geometry: SolidIntersections | undefined
  let interpreter = ''
  let timer = 0
  let revision = 0

  const reset = (): void => {
    clearTimeout(timer)
    revision++
    current = undefined
    geometry = undefined
    element.hidden = true
    formulas.replaceChildren()
    status.textContent = ''
  }

  const display = (cuts: SolidIntersections, mode: 'preview' | 'pending' | 'numeric' | 'exact', unavailable = false): void => {
    const estimated = mode === 'numeric' || mode === 'preview'
    const empty = !cuts.segments.length && !cuts.points.length
    const hints: string[] = []
    if (mode === 'pending') hints.push(t('plot.solvingIntersections'))
    else if (cuts.limited) hints.push(t('plot.intersectionLimit'))
    else if (empty && mode !== 'preview') hints.push(t('plot.noIntersections'))
    if (unavailable) hints.push(t('plot.noSympyIntersections'))
    if (estimated) hints.push(t('plot.meshIntersections'))
    else if (cuts.numerical && mode === 'exact') hints.push(t('plot.mixedIntersections'))
    const message = hints.join(' · ')
    if (status.textContent !== message) status.textContent = message
    status.hidden = !message
    formulas.replaceChildren()
    const seen = new Set<string>()
    const show = (kind: 'point' | 'curve', latex: string): void => {
      if (seen.has(latex)) return
      const row = document.createElement('div')
      row.className = 'cm-plot-solution'
      row.dataset.latex = latex
      const label = document.createElement('span')
      label.textContent = t(kind === 'point' ? 'plot.exactPoint' : 'plot.exactCurve')
      const math = document.createElement('span')
      katex.render(latex, math, { output: 'html', throwOnError: false, strict: 'ignore', trust: false })
      row.append(label, math)
      formulas.append(row)
      seen.add(latex)
    }
    for (const point of cuts.exactPoints?.values() ?? []) show('point', exactCoordinates(point.latex))
    for (const curve of cuts.exactCurves?.values() ?? []) show('curve', curve)
    element.hidden = false
    element.dataset.mode = cuts.numerical && mode === 'exact' ? 'mixed' : mode
  }

  const get = (scene: SolidScene, values: Record<string, number>, draft: boolean): SolidIntersections => {
    const python = getSettings().pythonPath
    if (current === scene && geometry && interpreter === python) return geometry
    clearTimeout(timer)
    const id = ++revision
    current = scene
    interpreter = python
    geometry = solidIntersections(scene)
    const exact = draft ? null : solidExactRequest(spec, values, scene)
    if (!exact) {
      display(geometry, draft ? 'preview' : 'numeric')
      return geometry
    }
    display(geometry, 'pending')
    // The live preview changes on every keystroke. Only solve a settled equation.
    timer = window.setTimeout(async () => {
      const reply = await solve(exact.request, python)
      if (revision !== id || !geometry || !element.isConnected) return
      if (reply.ok && reply.cuts?.length) {
        const groups = reply.cuts.map(cut => ({ ...cut, items: cut.items.map(i => exact.items[i]) }))
        geometry = solidIntersections(scene, groups)
        display(geometry, 'exact')
        repaint()
      } else display(geometry, 'numeric', !reply.ok && !!(reply.noPython || reply.missing))
    }, 160)
    return geometry
  }
  return { get, reset, element }
}

export function exactCoordinates(coords: [string, string, string]): string {
  return `\\left(${coords.join(',\\,')}\\right)`
}
