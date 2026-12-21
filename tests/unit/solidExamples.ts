import { execFileSync } from 'node:child_process'
import { afterAll, expect } from 'vitest'
import { stopSymbolic, symbolic } from '../../src/main/symbolic'
import { DEFAULT_SETTINGS } from '../../src/shared/settings'
import type { SymbolicCut } from '../../src/shared/symbolic'
import { readPlot } from '../../src/shared/plot/read'
import { buildSolidScene } from '../../src/shared/plot/solid'
import { solidExactRequest } from '../../src/shared/plot/solidExact'

function sympyPython(): string {
  for (const command of process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python']) {
    try {
      return execFileSync(command, ['-c', 'import sympy, sys; print(sys.executable)'], { encoding: 'utf8', timeout: 30000 }).trim()
    } catch {
      // Not this one.
    }
  }
  throw new Error('These tests need a Python with SymPy: python -m pip install sympy')
}

const settings = { ...DEFAULT_SETTINGS, pythonPath: sympyPython() }
afterAll(() => stopSymbolic())

/** Exercise the full bridge on the same equations and display box as the plot. */
export async function askSolid(source: string, bounds?: [number, number, number, number, number, number]): Promise<SymbolicCut[]> {
  const spec = readPlot(source, new Map(), { dimension: 3, local: false })
  expect(spec.problems).toEqual([])
  const scene = buildSolidScene(spec, { draft: true })
  const { request } = solidExactRequest(spec, {}, scene)!
  if (bounds) request.bounds = bounds
  const answer = await symbolic(request, settings)
  if (!answer.ok || !answer.cuts) throw new Error(JSON.stringify(answer))
  return answer.cuts
}
