import type { Translate } from '../i18n'
import type { PlotProblem } from './read'
import { plainName } from './svg'

/** Whether a fence's info is that of a plot: ```plot. */
export function isPlotFence(info: string): boolean {
  return info.trim().split(/[\s{]/)[0].toLowerCase() === 'plot'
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
      return t('plot.problem.unsupported', { line: number })
    case 'range':
      return t('plot.problem.range', { line: number })
    case 'parameters':
      return t('plot.problem.parameters', { line: number })
    case 'unsolvable':
      return t('plot.problem.unsolvable', { line: number })
  }
}
