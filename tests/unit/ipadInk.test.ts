import { describe, expect, it, vi } from 'vitest'
import { applyInk, emptyInk, isInkAction, isInkStroke } from '../../src/shared/ipad'
import type { InkStroke, IpadStatus } from '../../src/shared/ipad'
import { parseScene, serializeScene } from '../../src/shared/drawing'
import { inkDrawing, mergeUpdate } from '../../src/renderer/src/ipad/board'

vi.mock('../../src/renderer/src/i18n', () => ({ t: (key: string) => key }))

const line = (id: string): InkStroke => ({
  id, color: '#125895', width: 3, points: [[30, 45, 0.2], [16, 36, 0.7], [37, 32, 0.4]]
})

describe('iPad ink', () => {
  it('preserves stacking order across grouped erasure, undo, reload and redo', () => {
    const strokes = ['a', 'b', 'c', 'd'].map(line)
    const before = strokes.reduce((history, stroke) => applyInk(history, { type: 'draw', stroke }), emptyInk())
    const after = applyInk(before, { type: 'erase', ids: ['c', 'a', 'a'] })
    expect(after.strokes.map(s => s.id)).toEqual(['b', 'd'])
    const undone = applyInk(JSON.parse(JSON.stringify(after)), { type: 'undo' })
    expect(undone.strokes).toEqual(strokes)
    expect(applyInk(undone, { type: 'redo' })).toEqual(after)
    expect(applyInk(undone, { type: 'draw', stroke: line('e') }).redo).toEqual([])
    expect(before.strokes).toEqual(strokes)
  })

  it('rejects coordinates outside the paper, invalid pressure and unrelated element data', () => {
    expect(isInkStroke(line('valid'))).toBe(true)
    for (const extra of [
      { color: 'url(x)' }, { id: '../escape' }, { width: Infinity }, { points: [] },
      { points: [[1201, 30, 0]] }, { points: [[30, 0, -1]] }, { points: [[0, 0, NaN]] },
      { points: [[0, 0, 1, 0]] }, { link: 'example' }
    ]) expect(isInkAction({ type: 'draw', stroke: { ...line('a'), ...extra } })).toBe(false)
    expect(isInkAction({ type: 'erase', ids: [] })).toBe(false)
    expect(isInkAction({ type: 'undo', id: 1 })).toBe(false)
  })

  it('keeps dots, pressure and relative positions in a standalone editable drawing', () => {
    const dot: InkStroke = { ...line('b'), points: [[8, 12, 0.3]] }
    const sheet = inkDrawing([line('a'), dot])
    const { elements, files } = parseScene(serializeScene(sheet))
    expect(files).toEqual({})
    expect(elements[0]).toMatchObject({
      type: 'freedraw', x: 30, y: 45, width: 21, height: 13, strokeColor: '#125895',
      points: [[0, 0], [-14, -9], [7, -13]], simulatePressure: false, pressures: [0.2, 0.7, 0.4]
    })
    // Excalidraw uses a pressure-dependent radius, whereas the tablet stores a diameter.
    expect(Number(elements[0].strokeWidth) * 2 * 4.25 * Math.sin(Math.PI / 4)).toBeCloseTo(3)
    expect(elements[1]).toMatchObject({ type: 'freedraw', x: 8, y: 12, pressures: [0.3, 0.3] })
    expect(elements[1].width).toBeGreaterThan(0)
  })

  it('does not clone or lose committed strokes when updating the transient preview', () => {
    const first: IpadStatus = { phase: 'online', address: '10.1.2.3', url: '', preview: null, strokes: [line('a')], pending: 0 }
    const { strokes, ...change } = first
    const preview = mergeUpdate(first, { ...change, preview: line('b') })
    expect(preview.strokes).toBe(strokes)
    const both = mergeUpdate(preview, { ...change, order: ['a', 'b'], strokes: [line('b')] })
    expect(both.strokes).toEqual([line('a'), line('b')])
    expect(both.strokes[0]).toBe(strokes[0])
    expect(mergeUpdate(both, { ...change, order: [], strokes: [] }).strokes).toEqual([])
  })
})
