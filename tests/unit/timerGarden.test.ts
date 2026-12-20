import { describe, expect, it } from 'vitest'
import { applyTimerAction, dayBefore, dayOf, defaultTimerState, LOG_DAYS, normalizeTimerState, sessionsOn, settle } from '../../src/shared/timer'
import { forestPlaces, forestTrees, squareLevel, squareWeeks, treeScale, weekDays, weekdayOf } from '../../src/shared/timerGarden'

const M = 60_000

describe('the log of focus sessions', () => {
  it('keeps the minutes of each session by the day it ended', () => {
    let state = defaultTimerState()
    state = { ...state, prefs: { ...state.prefs, focusMinutes: 2 } }
    state = applyTimerAction(state, { type: 'start', timer: 'pomodoro' }, 0)
    state = settle(state, 3 * M).state
    expect(sessionsOn(state, dayOf(2 * M))).toEqual([2])
    // A session skipped is not logged.
    state = applyTimerAction(state, { type: 'skip' }, 3 * M)
    state = applyTimerAction(state, { type: 'start', timer: 'pomodoro' }, 4 * M)
    state = applyTimerAction(state, { type: 'skip' }, 5 * M)
    expect(sessionsOn(state, dayOf(2 * M))).toEqual([2])
  })

  it('forgets days older than it keeps', () => {
    const day = '2026-12-14'
    const old = dayBefore(day, LOG_DAYS + 5)
    let state = normalizeTimerState({ pomodoro: { log: { [old]: [25], [dayBefore(day, 3)]: [25, 50] } } })
    expect(Object.keys(state.pomodoro.log).sort()).toEqual([old, dayBefore(day, 3)].sort())
    state = { ...state, prefs: { ...state.prefs, focusMinutes: 1 } }
    const noon = new Date(2026, 11, 14, 12).getTime()
    state = settle(applyTimerAction(state, { type: 'start', timer: 'pomodoro' }, noon), noon + 2 * M).state
    expect(Object.keys(state.pomodoro.log).sort()).toEqual([dayBefore(day, 3), day])
  })

  it('reads a log written by hand, and makes one from the count of an older state', () => {
    const state = normalizeTimerState({
      pomodoro: { today: { day: '2026-12-13', sessions: 3, minutes: 75 }, log: { '2026-12-01': [25, 'x', -4, 50.4], nonsense: [1], '2026-12-02': 'no' } }
    })
    expect(state.pomodoro.log).toEqual({ '2026-12-01': [25, 50], '2026-12-13': [25, 25, 25] })
  })
})

describe('laying out the garden', () => {
  it('counts days back across months and years', () => {
    expect(dayBefore('2026-03-01', 1)).toBe('2026-02-28')
    expect(dayBefore('2027-01-01', 1)).toBe('2026-12-31')
    expect(dayBefore('2026-12-14', -3)).toBe('2026-12-17')
    expect(weekDays('2026-12-14')).toEqual(['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'])
  })

  it('lays the squares out by week, Sunday first, up to today', () => {
    // 2026-12-14 is a Monday.
    expect(weekdayOf('2026-12-14')).toBe(1)
    const weeks = squareWeeks('2026-12-14', 3)
    expect(weeks).toHaveLength(3)
    expect(weeks[2]).toEqual(['2026-12-13', '2026-12-14', null, null, null, null, null])
    expect(weeks[0][0]).toBe('2026-11-29')
  })

  it('darkens squares with the minutes', () => {
    expect([0, 25, 50, 100, 300].map(squareLevel)).toEqual([0, 1, 2, 3, 4])
  })

  it('grows trees with their minutes, within bounds', () => {
    expect(treeScale(25)).toBeCloseTo(1)
    expect(treeScale(600)).toBeCloseTo(1.75)
    expect(treeScale(-5)).toBeCloseTo(0.75)
  })

  it('keeps the canopies and the newest session within the picture even on a full day', () => {
    expect(forestTrees([], 300)).toEqual([])
    for (const count of [1, 4, 5, 8, 9, 200, 201]) {
      const trees = forestTrees(Array(count).fill(100), 300)
      expect(trees).toHaveLength(count)
      expect(trees.at(-1)?.lift).toBe(0)
      for (const { x, lift, height } of trees) {
        expect(x - height * 0.515).toBeGreaterThanOrEqual(0)
        expect(x + height * 0.515).toBeLessThanOrEqual(300)
        expect(lift + height).toBeLessThan(96)
      }
    }
  })

  it('puts trees in one row while they fit, then rows behind with the newest in front', () => {
    expect(forestPlaces(0, 100, 20)).toEqual([])
    const few = forestPlaces(3, 100, 20)
    expect(few.map((place) => place.row)).toEqual([0, 0, 0])
    expect(few[1].x).toBeCloseTo(50)
    const many = forestPlaces(12, 100, 20)
    expect(many).toHaveLength(12)
    expect(many.filter((place) => place.row === 1)).toHaveLength(5)
    expect(many.slice(-2).every((place) => place.row === 0)).toBe(true)
    for (const place of many) expect(place.x).toBeGreaterThanOrEqual(0)
    for (const place of many) expect(place.x).toBeLessThanOrEqual(100)
  })
})
