import { afterEach, expect, it, vi } from 'vitest'
import { domainRedraw } from '../../src/renderer/src/editor/domainPreview'
import { readPlot } from '../../src/shared/plot/read'
import { buildScene } from '../../src/shared/plot/scene'
import type { Scene, SceneOptions } from '../../src/shared/plot/scene'

afterEach(() => vi.unstubAllGlobals())

it('coalesces domain frames, isolates plots, discards cancelled jobs and falls back on worker failure', () => {
  const spec = readPlot('w = z^2')
  const frames = new Map<number, () => void>()
  let frame = 0
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
    frames.set(++frame, callback)
    return frame
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
  function tick(): void {
    const ready = [...frames.values()]
    frames.clear()
    for (const callback of ready) callback()
  }
  const jobs: { id: number; options: SceneOptions }[] = []
  let answer: (index: number) => void
  let fail: () => void
  vi.stubGlobal('Worker', class {
    onmessage!: (event: { data: { id: number; scene: Scene } }) => void
    onerror!: () => void
    postMessage(job: typeof jobs[number]) {
      jobs.push(job)
      answer = (index) => {
        const { id, options } = jobs[index]
        this.onmessage({ data: { id, scene: buildScene(spec, options) } })
      }
      fail = () => this.onerror()
    }
    terminate() {}
  })
  const values = { a: 1 }
  const options = () => ({ width: 100, domainPreview: true, values })
  const show = vi.fn()
  const another = vi.fn()
  const first = domainRedraw(spec, options, show)
  const second = domainRedraw(spec, options, another)
  first.draw()
  values.a = 2
  first.draw()
  second.draw()
  tick()
  expect(jobs).toHaveLength(2)
  values.a = 3
  expect(jobs[0].options.values).toEqual({ a: 2 })
  first.cancel()
  first.draw()
  tick()
  answer!(2)
  answer!(0)
  expect(show).toHaveBeenCalledExactlyOnceWith(buildScene(spec, options()), { a: 3 })
  expect(another).not.toHaveBeenCalled()
  fail!()
  expect(another).toHaveBeenCalledExactlyOnceWith(buildScene(spec, jobs[1].options), { a: 2 })
  second.draw()
  second.cancel()
  tick()
  expect(another).toHaveBeenCalledTimes(1)
})
