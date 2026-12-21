import type { PlotSpec } from '../../../shared/plot/read'
import { environment } from '../../../shared/plot/scene'
import type { SolidScene } from '../../../shared/plot/solid'
import type { Mark, View3 } from '../../../shared/plot/solidDraw'
import { solidInspector } from '../../../shared/plot/solidInspect'
import type { solidFeatures } from '../../../shared/plot/solidInspect'
import type { SolidIntersections } from '../../../shared/plot/solidIntersections'
import { plainName } from '../../../shared/plot/svg'
import { t } from '../i18n'
import { shortNumber } from './plotPointer'
import { exactCoordinates } from './solidSolutions'

/** All hit positions are in CSS pixels, including when the backing canvas is scaled for HiDPI. */
export function solidPointer(
  root: HTMLElement, overlay: HTMLElement, readout: HTMLElement,
  spec: PlotSpec, values: Record<string, number>, prefs: { digits: number; snap: boolean },
  scene: SolidScene, painted: { marks: Mark[]; view: View3 },
  features: ReturnType<typeof solidFeatures>, cuts?: SolidIntersections
) {
  const inspector = solidInspector(scene, painted.view, painted.marks, features, cuts)
  const dot = document.createElement('div')
  dot.className = 'cm-plot-dot'
  dot.style.setProperty('--plot-color', 'var(--accent)')
  overlay.append(dot)
  const position = (element: HTMLElement, [x, y]: number[]): void => {
    element.style.left = x + 'px'
    element.style.top = y + 'px'
  }
  if (prefs.snap && !cuts) {
    for (const spot of inspector.spots) {
      const mark = document.createElement('div')
      mark.className = 'cm-plot-mark'
      position(mark, spot.pixel)
      overlay.append(mark)
    }
  }
  const legend = root.querySelectorAll<HTMLElement>('.cm-plot-legend-item')
  const solutions = root.querySelectorAll<HTMLElement>('.cm-plot-solution')
  const env = environment(spec, values)
  const number = (value: number): string => shortNumber(value, prefs.digits)
  return (x: number, y: number): void => {
    const hit = inspector.near(x, y, prefs.snap)
    const solid = hit?.item !== undefined ? spec.solids[hit.item] : undefined
    for (const entry of legend) {
      entry.classList.toggle('cm-plot-active', solid !== undefined && Number(entry.dataset.line) === solid.line)
    }
    const exact = hit && 'exact' in hit ? hit.exact : undefined
    const latex = Array.isArray(exact) ? exactCoordinates(exact) : exact
    for (const row of solutions) row.classList.toggle('cm-plot-active', row.dataset.latex === latex)
    dot.hidden = !hit
    if (!hit) {
      readout.textContent = ''
      return
    }
    position(dot, hit.pixel)
    const member = solid?.familyMember
    const label = hit.kind ? t(`plot.mark.${hit.kind}`) + '  ' : ''
    const family = member ? `${plainName(member.name)} = ${number(env[member.symbol])}  ` : ''
    readout.textContent = `${label}${family}x = ${number(hit.at[0])}, y = ${number(hit.at[1])}, z = ${number(hit.at[2])}`
  }
}
