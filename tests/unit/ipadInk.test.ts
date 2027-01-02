import { describe, expect, it, vi } from 'vitest'
import { INK_HEIGHT, applyInk, emptyInk, isInkAction, isInkStroke } from '../../src/shared/ipad'
import type { InkPoint, InkStroke, IpadStatus } from '../../src/shared/ipad'
import { parseScene, serializeScene } from '../../src/shared/drawing'
import { DEFAULT_STRENGTH, drawInk, steadyPoint } from '../../src/renderer/src/ipad/ink'
import { inkDrawing, inkPages, mergeUpdate } from '../../src/renderer/src/ipad/board'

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
    expect(isInkStroke({ ...line('valid'), dashed: true })).toBe(true)
    for (const extra of [
      { dashed: 1 }, { color: 'url(x)' }, { id: '../escape' }, { width: Infinity }, { points: [] },
      { points: [[1201, 30, 0]] }, { points: [[30, 0, -1]] }, { points: [[0, 0, NaN]] },
      { points: [[0, 0, 1, 0]] }, { link: 'example' }
    ]) expect(isInkAction({ type: 'draw', stroke: { ...line('a'), ...extra } })).toBe(false)
    expect(isInkAction({ type: 'erase', ids: [] })).toBe(false)
    expect(isInkAction({ type: 'undo', id: 1 })).toBe(false)
  })

  it('maps the previous maximum to 55 and keeps the lighter settings', () => {
    const first: InkPoint = [100, 200, 0.3]
    const next: InkPoint = [101, 200, 0.8]
    expect(steadyPoint(first, next, 1, 0)).toBe(next)
    expect(steadyPoint(first, next, 1, 27.5)).toEqual([100.5, 200, 0.8])
    expect(steadyPoint(first, next, 1)).toEqual(steadyPoint(first, next, 1, DEFAULT_STRENGTH))
    for (const scale of [0.5, 1, 2, 4, 8]) {
      for (let i = 1; i <= 100; i++) {
        const sample: InkPoint = [100 + i / 9, 200 + i / 11, 0.8]
        const distance = Math.hypot(sample[0] - first[0], sample[1] - first[1]) * scale
        const point = steadyPoint(first, sample, scale, 55)
        if (distance >= 18) expect(point).toBe(sample)
        else {
          const weight = (0.56 + 0.28) * (1 - distance / 18)
          const x = sample[0] + (first[0] - sample[0]) * weight
          const y = sample[1] + (first[1] - sample[1]) * weight
          expect(point).toEqual([Math.round(x * 100) / 100, Math.round(y * 100) / 100, 0.8])
        }
      }
    }
  })

  it('increases correction monotonically and leaves pressure and fast strokes untouched', () => {
    const first: InkPoint = [100, 200, 0.3]
    const next: InkPoint = [105, 200, 0.8]
    let x = next[0]
    for (let strength = 1; strength <= 100; strength++) {
      const sample = steadyPoint(first, next, 1, strength)
      expect(sample[0]).toBeLessThanOrEqual(x)
      expect(sample[0]).toBeGreaterThan(first[0])
      expect(sample.slice(1)).toEqual([200, 0.8])
      x = sample[0]
    }
    const medium: InkPoint = [118, 200, 0.8]
    expect(steadyPoint(first, medium, 1, 55)).toBe(medium)
    expect(steadyPoint(first, medium, 1, DEFAULT_STRENGTH)[0]).toBeLessThan(118)
    expect(steadyPoint(first, medium, 1, 100)[0]).toBeLessThan(111)
    const fast: InkPoint = [132, 200, 0.8]
    expect(steadyPoint(first, fast, 1, 100)).toBe(fast)
  })

  it('reduces jitter on consecutive samples beyond the previous maximum', () => {
    // Simulate handwriting with a small ripple perpendicular to the stroke.
    function jitter(strength: number) {
      let tip: InkPoint = [0, 300, 0.5]
      let squared = 0
      for (let i = 1; i <= 400; i++) {
        const y = 300 + 1.2 * Math.sin(2.26 * i) + 0.38 * Math.sin(1.4 * i)
        tip = steadyPoint(tip, [1.4 * i, y, 0.5], 1, strength)
        squared += (tip[1] - 300) ** 2
      }
      return Math.sqrt(squared / 400)
    }
    const previous = jitter(55)
    expect(jitter(DEFAULT_STRENGTH)).toBeLessThan(previous)
    expect(jitter(100)).toBeLessThan(0.7 * previous)
  })

  it('bounds maximum stabilization in screen pixels across zoom levels', () => {
    const first: InkPoint = [100, 200, 0.3]
    for (const scale of [0.25, 0.5, 1, 2, 4, 8, 12]) {
      let max = 0
      for (let i = 1; i <= 320; i++) {
        const sample: InkPoint = [100 + 0.06 * i / scale, 200 + 0.08 * i / scale, 0.8]
        const point = steadyPoint(first, sample, scale, 100)
        max = Math.max(max, Math.hypot(point[0] - sample[0], point[1] - sample[1]) * scale)
      }
      expect(max).toBeGreaterThan(7.5)
      expect(max).toBeLessThan(7.8)
    }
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

  it('keeps dash phase across incremental samples, corners and repainting', () => {
    const phases: number[] = []
    const ctx = {
      save() {}, restore() {}, setLineDash() {}, beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {},
      lineDashOffset: 0, stroke() { phases.push(this.lineDashOffset) }
    }
    const stroke: InkStroke = { ...line('a'), dashed: true, points: [[0, 0, 0.5]] }
    const context = ctx as unknown as CanvasRenderingContext2D
    drawInk(context, stroke)
    for (const [x, y] of [[2, 0], [2, 10], [2, 18], [4, 18], [5, 18]]) {
      stroke.points.push([x, y, 0.5])
      drawInk(context, stroke, stroke.points.length - 1)
    }
    expect(phases).toEqual([0, 2, 12, 20, 1])
    phases.length = 0
    drawInk(context, stroke)
    expect(phases).toEqual([0, 2, 12, 20, 1])
  })

  it('exports grouped pressure-sensitive dashes and stacks only nonempty pages', () => {
    const dashed: InkStroke = { ...line('a'), dashed: true, points: [[0, 0, 0], [42, 0, 1]] }
    const { elements } = parseScene(serializeScene(inkPages([[], [dashed], [], [line('b')]])))
    expect(elements).toHaveLength(3)
    expect(elements[0]).toMatchObject({ type: 'freedraw', id: 'a', x: 0, y: 0, width: 12, pressures: [0, 12 / 42] })
    expect(elements[1]).toMatchObject({ type: 'freedraw', x: 21, y: 0, width: 12, pressures: [0.5, 33 / 42] })
    expect(elements[0].groupIds).toHaveLength(1)
    expect(elements[1].groupIds).toEqual(elements[0].groupIds)
    expect(elements[2]).toMatchObject({ id: 'b', x: 30, y: 45 + INK_HEIGHT + 80, groupIds: [] })
    expect(new Set(elements.map(e => e.id)).size).toBe(3)
  })

  it('avoids phantom dots at an exact dash boundary after many small samples', () => {
    const stroke: InkStroke = {
      ...line('a'), dashed: true, points: Array.from({ length: 1000 }, (_, i) => [4 + i * 168 / 999, 6, 0.5])
    }
    const { elements } = inkDrawing([stroke])
    expect(elements).toHaveLength(8)
    for (const element of elements) expect(element.width).toBeCloseTo(12)
  })

  it('bounds dashed element expansion on long alternating sweeps', () => {
    const stroke: InkStroke = {
      ...line('a'), dashed: true, points: Array.from({ length: 150 }, (_, i) => [i % 2 * 1200, 0, 0.5])
    }
    const { elements } = inkDrawing([stroke])
    expect(elements).toHaveLength(1)
    expect(elements[0]).toMatchObject({ type: 'line', strokeStyle: 'dashed', id: 'a' })
    expect(elements[0].points).toHaveLength(stroke.points.length)
  })

  it('does not clone or lose committed strokes when previewing, turning or clearing pages', () => {
    const strokes = [line('a')]
    const first: IpadStatus = {
      phase: 'online', address: '10.1.2.3', url: '', preview: null, page: 0, pages: [strokes], strokes, pending: 0
    }
    const { strokes: _, pages: __, ...change } = first
    const preview = mergeUpdate(first, { ...change, preview: line('b') })
    expect(preview.strokes).toBe(strokes)
    expect(preview.pages).toBe(first.pages)
    const both = mergeUpdate(preview, { ...change, changes: [
      { page: 0, order: ['a', 'b'], strokes: [line('b')] }, { page: 1, order: ['c'], strokes: [line('c')] }
    ] })
    expect(both.strokes).toEqual([line('a'), line('b')])
    expect(both.strokes[0]).toBe(strokes[0])
    const flipped = mergeUpdate(both, { ...change, page: 1 })
    expect(flipped.strokes).toBe(both.pages[1])
    const empty = mergeUpdate(flipped, { ...change, changes: [{ page: 0, order: [], strokes: [] }] })
    expect(empty.strokes).toEqual([])
    expect(empty.pages[1]).toBe(flipped.strokes)
    expect(both.pages[0]).toHaveLength(2)
  })
})
