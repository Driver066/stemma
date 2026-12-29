import { describe, expect, it } from 'vitest'
import { dragCrop, turned, turnCrop, whole } from '../../src/renderer/src/editor/imageCrop'

describe('selection in rotated image pixels', () => {
  const size = { width: 901, height: 1200 }
  const box = { x: 55, y: 500, width: 560, height: 317 }
  const start = { x: 0, y: 0 }

  it('turns an off-centre selection without moving it relative to the picture', () => {
    const right = turnCrop(box, size, true)
    expect(right).toEqual({ x: 383, y: 55, width: 317, height: 560 })
    expect(turnCrop(right, turned(size, 1), false)).toEqual(box)
    let next = box
    for (let i = 0; i < 4; i++) next = turnCrop(next, turned(size, i), false)
    expect(next).toEqual(box)
  })

  it('draws backwards, clamps to the image and handles a single pixel', () => {
    expect(dragCrop(whole(size), size, 'draw', { x: 410, y: 245 }, { x: -10, y: 30 }))
      .toEqual({ x: 0, y: 30, width: 410, height: 215 })
    expect(dragCrop(box, size, 'draw', { x: 901, y: 1200 }, { x: 999, y: 1250 }))
      .toEqual({ x: 900, y: 1199, width: 1, height: 1 })
  })

  it('moves and resizes within the frame without flipping the dragged edges', () => {
    expect(dragCrop(box, size, 'move', start, { x: -99, y: 800 })).toEqual({ ...box, x: 0, y: 883 })
    expect(dragCrop(box, size, 'nw', start, { x: 999, y: 999 })).toEqual({ x: 614, y: 816, width: 1, height: 1 })
    expect(dragCrop(box, size, 'e', start, { x: 999, y: -99 })).toEqual({ ...box, width: 846 })
    expect(dragCrop(box, size, 's', start, { x: 999, y: -99 })).toEqual({ ...box, height: 218 })
  })
})
