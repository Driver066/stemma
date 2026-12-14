import type { Translate } from '../i18n'
import type { PlotProblem } from './read'
import { plainName } from './svg'

/**
 * What a plot's fence says: ```plot draws in the plane or in space as its
 * lines say; ```plot2d and ```plot3d say which; `local` after it, as in
 * ```plot3d local, takes no values from the note.
 */
export interface PlotFence {
  dimension: 2 | 3 | null
  local: boolean
}

export const AUTO_FENCE: PlotFence = { dimension: null, local: false }

/** What a fence's info says of a plot, or null for another fence. */
export function plotFence(info: string): PlotFence | null {
  const [kind = '', ...words] = info
    .trim()
    .split(/[\s{]+/)
    .map((word) => word.toLowerCase())
  const dimension = kind === 'plot' ? null : kind === 'plot2d' ? 2 : kind === 'plot3d' ? 3 : undefined
  if (dimension === undefined) return null
  return { dimension, local: words.includes('local') }
}

/** Whether a fence's info is that of a plot: ```plot, ```plot2d or ```plot3d. */
export function isPlotFence(info: string): boolean {
  return plotFence(info) !== null
}

/** What is wrong with line `line` (from 0) of a plot, in words. */
export function plotProblemText(t: Translate, line: number, problem: PlotProblem): string {
  const number = String(line + 1)
  switch (problem.kind) {
    case 'unreadable':
      return problem.near ? t('plot.problem.unreadableNear', { line: number, near: problem.near }) : t('plot.problem.unreadable', { line: number })
    case 'unknown':
      return t('plot.problem.unknown', { line: number, symbols: problem.symbols.map(plainName).join(', ') })
    case 'unsupported':
      return t(problem.three ? 'plot.problem.unsupported3d' : 'plot.problem.unsupported', { line: number })
    case 'range':
      return t('plot.problem.range', { line: number })
    case 'parameters':
      return t('plot.problem.parameters', { line: number })
    case 'unsolvable':
      return t('plot.problem.unsolvable', { line: number })
  }
}
