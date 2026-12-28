import { describe, expect, it } from 'vitest'
import { applyTimerAction, asTimerAction, defaultTimerState, normalizeTimerState, settle } from '../../src/shared/timer'
import type { TimerAction } from '../../src/shared/timer'
import { taskElapsed } from '../../src/shared/taskTime'

describe('time spent on to-do tasks', () => {
  function clock() {
    let state = defaultTimerState()
    return {
      act(at: number, action: TimerAction) {
        state = applyTimerAction(state, action, at)
      },
      read(at: number, id = 'a') {
        return taskElapsed(settle(state, at).state, id, at)
      },
      state: () => state
    }
  }

  it('counts just the linked part, across pauses, task switches and resets', () => {
    const { act, read, state } = clock()
    act(0, { type: 'start', timer: 'stopwatch' })
    act(100, { type: 'link-task', timer: 'stopwatch', id: 'a' })
    expect(taskElapsed(state(), 'a', 350)).toBe(250)
    act(400, { type: 'pause', timer: 'stopwatch' })
    act(500, { type: 'start', timer: 'stopwatch' })
    act(700, { type: 'link-task', timer: 'stopwatch', id: 'b' })
    act(1500, { type: 'reset', timer: 'stopwatch' })
    expect(read(2000)).toBe(500)
    expect(read(2000, 'b')).toBe(800)
    act(3000, { type: 'start', timer: 'stopwatch' })
    act(3500, { type: 'link-task', timer: 'stopwatch', id: null })
    expect(read(8000, 'b')).toBe(1300)
    expect(state().stopwatch.run.since).toBe(3000)
  })

  it('adds incomplete runs of all kinds, keeping skipped focus out of the forest and excluding breaks', () => {
    const { act, read, state } = clock()
    for (const timer of ['pomodoro', 'countdown', 'stopwatch'] as const) act(0, { type: 'link-task', timer, id: 'a' })
    act(0, { type: 'start', timer: 'pomodoro' })
    act(12000, { type: 'skip' })
    expect(state().pomodoro.today.sessions).toBe(0)
    act(12000, { type: 'start', timer: 'pomodoro' })
    act(19000, { type: 'set-phase', phase: 'focus' })
    act(20000, { type: 'start', timer: 'countdown' })
    act(24000, { type: 'set-duration', ms: 1200 })
    act(24500, { type: 'start', timer: 'countdown' })
    act(30000, { type: 'start', timer: 'stopwatch' })
    act(31000, { type: 'reset', timer: 'stopwatch' })
    expect(read(40000)).toBe(12000 + 4000 + 1200 + 1000)
  })

  it('counts overlapping intervals once per task, including through sleep with automatic breaks', () => {
    const { act, read, state } = clock()
    act(0, { type: 'prefs', prefs: { focusMinutes: 1, shortMinutes: 1, longMinutes: 2, longEvery: 2, autoStart: true } })
    act(0, { type: 'set-duration', ms: 90000 })
    for (const timer of ['pomodoro', 'countdown', 'stopwatch'] as const) {
      act(0, { type: 'link-task', timer, id: timer === 'stopwatch' ? 'b' : 'a' })
      act(0, { type: 'start', timer })
    }
    // Countdown covers focus 0-60 and half of the first break, then focus 120-180 and 300-315.
    expect(read(315000)).toBe(165000)
    expect(read(315000, 'b')).toBe(315000)
    act(315000, { type: 'link-task', timer: 'stopwatch', id: 'a' })
    act(325000, { type: 'pause', timer: 'stopwatch' })
    act(328000, { type: 'reset', timer: 'pomodoro' })
    expect(read(500000)).toBe(178000)
    expect(read(500000, 'b')).toBe(315000)
    expect(state().pomodoro.today.sessions).toBe(2)
  })

  it('keeps the time already spent when the focus length is shortened', () => {
    const { act, read } = clock()
    act(0, { type: 'link-task', timer: 'pomodoro', id: 'a' })
    act(0, { type: 'start', timer: 'pomodoro' })
    act(90000, { type: 'prefs', prefs: { focusMinutes: 1 } })
    expect(read(120000)).toBe(90000)
  })

  it('validates links and saved totals, including older timer files', () => {
    expect(normalizeTimerState({}).taskTime).toEqual(defaultTimerState().taskTime)
    const bad = normalizeTimerState({ taskTime: { links: { stopwatch: 'a' }, totals: { a: 1000, b: -1, c: true } } })
    expect(bad.taskTime).toEqual({ links: {}, through: 0, totals: { a: 1000 } })
    expect(() => asTimerAction({ type: 'link-task', timer: 'stopwatch', id: '' })).toThrow()
    expect(() => asTimerAction({ type: 'link-task', timer: 'countdown', id: 1 })).toThrow()
  })
})
