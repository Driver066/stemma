import { describe, expect, it } from 'vitest'
import { newCell } from '../../src/shared/notebook'
import type { CellRun } from '../../src/renderer/src/notebook/outputStatus'
import { duration, NotebookTiming } from '../../src/renderer/src/notebook/timing'

function notebook() {
  const clock = new NotebookTiming()
  const cells = [newCell('code', 'a'), newCell('code', 'b')]
  const runs = new Map<string, CellRun>()
  const request = (exec: string, cell: number) => {
    const run: CellRun = { source: cells[cell].source, sequence: 1 }
    const start = (at: number) => {
      clock.observe({ type: 'count', count: 1, id: exec }, at)
      runs.set(cells[cell].id, run)
    }
    const end = (at: number, status: 'ok' | 'error' | 'aborted' = 'ok') =>
      clock.observe({ type: 'done', status, id: exec }, at)
    return { exec, run, start, end }
  }
  const first = request('one', 0)
  const second = request('two', 1)
  const summary = () => clock.summary(cells, runs)
  return { clock, cells, runs, request, first, second, summary }
}

describe('notebook timing', () => {
  it('separates startup and waiting from cell times and counts reruns only in the session', () => {
    const { clock, cells, runs, request, first, second, summary } = notebook()
    expect(summary()).toBeUndefined()
    clock.queue([first, second], 'all', 10)
    expect(summary()?.active).toEqual({ scope: 'all', start: 10 })
    first.start(1010)
    first.end(1810)
    expect(second.run.timing).toBeUndefined()
    second.start(1810)
    second.end(5010)
    expect(summary()).toMatchObject({ full: 5000, latest: 4000, session: 4000, active: undefined })
    const rerun = request('again', 1)
    clock.queue([rerun], undefined, 9000)
    rerun.start(9200)
    rerun.end(10400)
    expect(summary()).toMatchObject({ full: 5000, latest: 2000, session: 5200 })
    expect(clock.summary(cells.slice(0, 1), runs)?.latest).toBe(800)
    delete first.run.timing
    expect(summary()).toMatchObject({ full: 5000, latest: 1200, session: 5200 })
  })

  it('takes the first execution event once, including input, and ignores duplicate counts and late output', () => {
    const { clock, first, summary } = notebook()
    clock.queue([first], 'to-here', 5)
    clock.observe({ type: 'input', id: first.exec, prompt: '', password: false }, 15)
    first.start(16)
    first.start(80)
    first.end(100)
    first.end(110)
    clock.observe({ type: 'output', id: first.exec, output: { output_type: 'stream' } }, 120)
    expect(first.run.timing).toEqual({ start: 15, end: 100, outcome: 'ok' })
    expect(summary()).toMatchObject({ full: undefined, session: 85, latest: 85 })
  })

  it('uses the kernel duration when buffered output delays the renderer', () => {
    const { clock, first, summary } = notebook()
    clock.queue([first], 'all', 0)
    first.start(1400)
    clock.observe({ type: 'done', id: first.exec, status: 'ok', durationMs: 1200 }, 1410)
    expect(first.run.timing).toMatchObject({ start: 210, end: 1410 })
    expect(summary()).toMatchObject({ full: 1410, latest: 1200, session: 1200 })
  })

  it('preserves the full run after partial commands, an error and a skipped cell', () => {
    const { clock, request, first, second, summary } = notebook()
    clock.queue([first, second], 'all', 0)
    first.start(20)
    first.end(60)
    second.start(70)
    second.end(100)
    const part = request('part', 1)
    clock.queue([part], 'below', 200)
    part.start(210)
    part.end(260)
    const bad = request('bad', 0)
    const skipped = request('skipped', 1)
    clock.queue([bad, skipped], 'all', 300)
    bad.start(310)
    bad.end(325, 'error')
    skipped.end(330, 'aborted')
    expect(skipped.run.timing).toBeUndefined()
    expect(summary()).toMatchObject({
      full: 100, failed: { outcome: 'error', duration: 25 }, latest: 65, session: 135, active: undefined
    })
  })

  it('waits for the interrupted cell even when the native kernel cancels pending cells first', () => {
    const { clock, first, second, summary } = notebook()
    clock.queue([first, second], 'all', 0)
    first.start(50)
    clock.interrupt()
    second.end(80, 'aborted')
    first.end(120, 'error')
    expect(first.run.timing).toMatchObject({ outcome: 'interrupted' })
    expect(second.run.timing).toBeUndefined()
    expect(summary()).toMatchObject({ full: undefined, session: 70, failed: { outcome: 'interrupted', duration: 120 } })
  })

  it('stops pending clocks on restart or a lost kernel and ignores late replies', () => {
    const { clock, first, second, summary } = notebook()
    clock.queue([first, second], 'all', 0)
    first.start(5)
    clock.stop('interrupted', 30)
    first.end(500)
    second.end(600)
    expect(first.run.timing).toEqual({ start: 5, end: 30, outcome: 'interrupted' })
    expect(second.run.timing).toBeUndefined()
    expect(summary()).toMatchObject({ full: undefined, session: 25, latest: 25, active: undefined })
  })

  it('keeps separate clocks for repeated submissions of the same cell', () => {
    const { clock, first, request, summary } = notebook()
    const next = request('later', 0)
    clock.queue([first], 'all', 10)
    first.start(20)
    clock.queue([next], undefined, 25)
    first.end(70)
    next.start(90)
    next.end(120)
    expect(summary()).toMatchObject({ full: 60, latest: 30, session: 80 })
  })

  it('uses compact units for short and long runs', () => {
    expect(duration(0.1)).toBe('<1 ms')
    expect(duration(25.2)).toBe('25 ms')
    expect(duration(1235, true)).toBe('1.2 s')
    expect(duration(3200)).toBe('3.20 s')
    expect(duration(59999)).toBe('1 min 0 s')
    expect(duration(3723000)).toBe('1 h 2 min 3 s')
  })
})
