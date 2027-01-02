import { describe, expect, it, vi } from 'vitest'
import { fingerGestures } from '../../src/renderer/src/ipad/gestures'

function setup() {
  const toggle = vi.fn()
  const view = vi.fn()
  const { sample, reset } = fingerGestures(() => ({ scale: 1, fit: 1, left: 0, top: 0 }), view, toggle)
  return { sample, reset, toggle, view }
}

const a = { x: 100, y: 100 }
const b = { x: 200, y: 100 }

describe('tablet two-finger gestures', () => {
  it('toggles once even if each touch has two different event streams and pointer capture is lost', () => {
    const { sample, toggle, view } = setup()
    sample('pointer', 'start', 1, a, true)
    sample('touch', 'start', 21, a, true)
    sample('pointer', 'start', 2, b, true)
    sample('touch', 'start', 22, b, true)
    sample('pointer', 'cancel', 1, a, true)
    sample('touch', 'move', 21, { x: 104, y: 104 }, true)
    sample('touch', 'end', 21, a, true)
    sample('pointer', 'end', 2, b, true)
    expect(toggle).not.toHaveBeenCalled()
    sample('touch', 'end', 22, b, true)
    expect(toggle).toHaveBeenCalledTimes(1)
    expect(view).not.toHaveBeenCalled()
  })

  for (const stream of ['pointer', 'touch'] as const) {
    it('zooms around the pinch center without toggling on release via ' + stream, () => {
      const { sample, view, toggle } = setup()
      sample(stream, 'start', 1, a, true)
      sample(stream, 'start', 2, b, true)
      sample(stream, 'move', 1, { x: 50, y: 100 }, true)
      sample(stream, 'move', 2, { x: 250, y: 100 }, true)
      expect(view).toHaveBeenLastCalledWith(2, -150, -100)
      sample(stream, 'move', 2, { x: 980, y: 100 }, true)
      expect(view.mock.lastCall?.[0]).toBe(8)
      sample(stream, 'move', 2, { x: 90, y: 100 }, true)
      expect(view.mock.lastCall?.[0]).toBe(0.5)
      sample(stream, 'end', 1, a, true)
      sample(stream, 'end', 2, b, true)
      expect(toggle).not.toHaveBeenCalled()
    })

    it('ignores cancelled gestures and a resting hand interrupted by the Pencil via ' + stream, () => {
      const { sample, reset, toggle } = setup()
      sample(stream, 'start', 1, a, true)
      sample(stream, 'start', 2, b, true)
      sample(stream, 'cancel', 2, b, true)
      sample(stream, 'end', 1, a, true)
      sample(stream, 'start', 1, a, true)
      sample(stream, 'start', 2, b, true)
      reset()
      sample(stream, 'end', 2, b, true)
      sample(stream, 'end', 1, a, true)
      expect(toggle).not.toHaveBeenCalled()
      for (const allow of [false, true]) {
        sample(stream, 'start', 1, a, allow)
        sample(stream, 'start', 2, b, allow)
        sample(stream, 'end', 2, b, allow)
        sample(stream, 'end', 1, a, allow)
        expect(toggle).toHaveBeenCalledTimes(allow ? 1 : 0)
      }
    })
  }
})
