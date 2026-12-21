import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { part, preset, solve, terminal } from '../../src/shared/lab/circuit'
import { pendulum, period, swing } from '../../src/shared/lab/pendulum'
import { aligned, dose, equivalent, pH, titration, transition } from '../../src/shared/lab/titration'
import { initial, labFence, readLab, writeLab } from '../../src/shared/lab/session'
import { labMarkdown } from '../../src/shared/lab/report'
import { labKinds } from '../../src/shared/lab/catalog'
import { LAB_ENTRIES } from '../../src/shared/formatting'

describe('finite-amplitude simple pendulums', () => {
  it('uses the nonlinear period, including for negative angles', () => {
    expect(period(0, 1, 9.81)).toBeNull()
    expect(period(5, 1, 9.81)).toBeCloseTo(2.007021914, 8)
    expect(period(-60, 1, 9.81)).toBeCloseTo(2.152874667, 8)
    expect(period(60, 2, 9.81)).toBeCloseTo(period(60, 1, 9.81)! * Math.SQRT2, 10)
  })
  it('integrates the motion consistently with the measured time at both extremes', () => {
    for (const angle of [-85, -1, 60, 85]) {
      const { T, at } = swing(angle, 0.1, 30)
      expect(at(0)).toBe(angle)
      expect(at(T! / 4)).toBeCloseTo(0, 6)
      expect(at(T! / 2)).toBeCloseTo(-angle, 6)
      expect(at(10 * T!)).toBeCloseTo(angle, 6)
    }
    expect(swing(0, 1, 9.81).at(10)).toBe(0)
  })
})

describe('ideal DC measurements', () => {
  it.each([['simple', 60], ['series', 30], ['parallel', 120]] as const)('solves %s and conserves power', (name, mA) => {
    const { readings, issue } = solve(preset(name))
    expect(issue).toBeNull()
    expect(readings.get(3)!.current * 1000).toBeCloseTo(mA)
    expect(readings.get(1)!.current * 1000).toBeCloseTo(-mA)
    expect([...readings.values()].reduce((sum, r) => sum + r.power, 0)).toBeCloseTo(0, 10)
  })
  it('does not load the circuit through an ideal voltmeter or an open switch', () => {
    const s = preset('simple')
    expect(solve(s).readings.get(5)).toEqual({ voltage: 6, current: 0, power: 0 })
    s.wires.pop()
    expect(solve(s).readings.get(5)?.voltage).toBeNull()
    s.parts[1].value = 0
    expect(solve(s).readings.get(3)?.current).toBe(0)
    expect(solve(s).readings.get(2)?.voltage).toBeCloseTo(6)
  })
  it('recognizes shorts, redundant ideal loops and reversed source polarity', () => {
    const s = preset('simple')
    s.wires.push([2, 3])
    expect(solve(s).issue).toBe('short')
    s.wires.pop()
    s.parts.push(part(6, 'battery', 250, 65))
    s.wires.push([12, 2], [13, 3])
    expect(solve(s).issue).toBe('ambiguous')
    s.wires.splice(-2, 2, [12, 3], [13, 2])
    expect(solve(s).issue).toBe('short')
    expect(terminal(s.parts[1], 4)).toEqual({ x: 100, y: 214 })
  })
})

describe('acid-base titration', () => {
  it('balances strong acid and excess strong base through equivalence', () => {
    expect(pH(titration)).toBeCloseTo(1, 9)
    expect(pH(titration, equivalent(titration))).toBeCloseTo(7, 8)
    expect(pH(titration, 50)).toBeCloseTo(14 + Math.log10(0.0025 / 0.075), 9)
    expect(transition({ ...titration, added: 25 })).toBe(0)
    expect(transition({ ...titration, added: 25.05 })).toBeGreaterThan(0.9)
  })
  it('includes weak acid dissociation, the buffer region and hydrolysis', () => {
    const s = { ...titration, acid: 'CH3COOH' as const }
    expect(pH(s)).toBeCloseTo(2.875, 2)
    expect(pH(s, 12.5)).toBeCloseTo(-Math.log10(1.8e-5), 2)
    expect(pH(s, 25)).toBeCloseTo(8.72, 2)
    expect(equivalent({ ...s, base: 0.05 })).toBe(50)
    expect(aligned({ ...s, flask: 62 })).toBe(false)
    expect(dose({ ...s, added: 49.95 }, 0.05)).toBe(50)
    expect(dose({ ...s, added: 25.05 }, -0.05)).toBe(25)
    expect(dose(s, -0.05)).toBe(0)
  })
})

describe('local lab notes', () => {
  it('restores pins on a larger circuit and rejects out-of-bounds parts or waypoints', () => {
    const original = preset('series')
    const setup = { ...original, width: 910, height: 450, vias: [null, [{ x: 865, y: 420 }]] }
    const data = { setup, records: [original, setup] }
    expect(readLab('circuit', writeLab(data))).toEqual(data)
    for (const patch of [{ width: 600 }, { height: 240 }, { vias: [[{ x: 42, y: -1 }]] },
      { vias: [null, []] }, { vias: Array(66).fill(null) }, { width: 1801 }]) {
      expect(readLab('circuit', writeLab({ ...data, setup: { ...setup, ...patch } }))).toBeNull()
    }
  })

  it('round-trips each empty fence and its snapshots in both interface languages', () => {
    expect(LAB_ENTRIES.filter(Boolean)).toEqual(labKinds.map(kind => 'md.lab.' + kind))
    for (const kind of labKinds) {
      const setup = initial(kind)
      expect(setup.kind).toBe(kind)
      expect(labFence('lab ' + kind)).toBe(kind)
      expect(readLab(kind, '')).toEqual({ setup, records: [] })
      const data = { setup, records: [setup] }
      expect(readLab(kind, writeLab(data))).toEqual(data)
      for (const locale of ['en', 'zh-CN'] as const) {
        const t = createTranslator(locale)
        const table = labMarkdown(data.records, t)
        expect(table).toContain(t('lab.simulation'))
        expect(table).not.toMatch(/undefined|NaN|Infinity/)
        const [header, divider, row] = table.split('\n').slice(-3)
        expect(row.split('|')).toHaveLength(header.split('|').length)
        expect(divider.split('|')).toHaveLength(header.split('|').length)
        expect(t(`lab.${kind}Hint`)).toBeTruthy()
        expect(t(`lab.${kind}Guide`)).toBeTruthy()
      }
    }
  })
  it('rejects bad versions, mixed types, dangling wires and bad inputs without replacing the source', () => {
    expect(labFence('lab constructor')).toBeNull()
    expect(labFence('lab __proto__')).toBeNull()
    for (const kind of labKinds) {
      const setup = initial(kind)
      for (const [key, value] of Object.entries(setup)) {
        const wrong = { ...setup, [key]: typeof value === 'string' ? true : '0' }
        expect(readLab(kind, JSON.stringify({ version: 1, setup, records: [wrong] }))).toBeNull()
      }
      expect(readLab(kind, JSON.stringify({ version: 1, setup: { ...setup, unknown: 1 }, records: [] }))).toBeNull()
    }
    expect(labFence('lab pendulum extra')).toBeNull()
    const circuit = preset('simple')
    circuit.wires.push([4, 88])
    for (const setup of [circuit, { ...pendulum, gravity: -1 }, { ...titration, indicator: 'constructor' },
      { ...titration, base: 0 }, { ...pendulum, angleB: 400 }]) {
      expect(readLab(setup.kind, JSON.stringify({ version: 1, setup, records: [] }))).toBeNull()
    }
    expect(readLab('pendulum', writeLab({ setup: pendulum, records: [titration] }))).toBeNull()
    expect(readLab('pendulum', JSON.stringify({ version: 2, setup: pendulum, records: [] }))).toBeNull()
    expect(readLab('pendulum', '{')).toBeNull()
  })
})
