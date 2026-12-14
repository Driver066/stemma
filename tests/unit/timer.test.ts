import { describe, expect, it } from 'vitest'
import {
  alarmText,
  applyTimerAction,
  asTimerAction,
  countdownLeft,
  dayOf,
  defaultTimerState,
  elapsed,
  formatClock,
  formatDuration,
  nextDeadline,
  normalizeTimerState,
  parseDuration,
  parseRingMinutes,
  pomodoroLeft,
  ringFraction,
  sessionsToday,
  settle,
  stepValue,
  stopwatchClock
} from '../../src/shared/timer'
import type { TimerAction, TimerState } from '../../src/shared/timer'
import { createTranslator } from '../../src/shared/i18n'

const S = 1000
const M = 60 * S

function run(state: TimerState, steps: [number, TimerAction][]): TimerState {
  return steps.reduce((current, [at, action]) => applyTimerAction(current, action, at), state)
}

describe('the stopwatch', () => {
  it('counts while it runs, keeps its time while paused, and takes laps', () => {
    const state = run(defaultTimerState(), [
      [1000, { type: 'start', timer: 'stopwatch' }],
      [6000, { type: 'lap' }],
      [9000, { type: 'pause', timer: 'stopwatch' }],
      [20_000, { type: 'start', timer: 'stopwatch' }]
    ])
    expect(elapsed(state.stopwatch.run, 21_000)).toBe(9000)
    expect(state.stopwatch.laps).toEqual([5000])
    // No laps while paused.
    const paused = applyTimerAction(state, { type: 'pause', timer: 'stopwatch' }, 22_000)
    expect(applyTimerAction(paused, { type: 'lap' }, 23_000).stopwatch.laps).toEqual([5000])
    expect(applyTimerAction(paused, { type: 'reset', timer: 'stopwatch' }, 23_000).stopwatch).toEqual({ run: { since: null, banked: 0 }, laps: [] })
  })

  it('starting twice does not restart it', () => {
    const state = run(defaultTimerState(), [
      [0, { type: 'start', timer: 'stopwatch' }],
      [5000, { type: 'start', timer: 'stopwatch' }]
    ])
    expect(elapsed(state.stopwatch.run, 7000)).toBe(7000)
  })
})

describe('the countdown', () => {
  it('ends at zero once, and says when', () => {
    const state = run(defaultTimerState(), [
      [0, { type: 'set-duration', ms: 10 * S }],
      [1000, { type: 'start', timer: 'countdown' }]
    ])
    expect(countdownLeft(state, 4000)).toBe(7000)
    expect(nextDeadline(state)).toBe(11_000)
    expect(settle(state, 10_999).alarms).toEqual([])
    const { state: after, alarms } = settle(state, 12_000)
    expect(alarms).toEqual([{ kind: 'countdown', at: 11_000, duration: 10 * S }])
    expect(after.countdown.endedAt).toBe(11_000)
    expect(after.countdown.run.since).toBeNull()
    expect(countdownLeft(after, 50_000)).toBe(0)
    expect(nextDeadline(after)).toBeNull()
    expect(settle(after, 60_000).alarms).toEqual([])
  })

  it('pauses, and goes on from where it was', () => {
    const state = run(defaultTimerState(), [
      [0, { type: 'set-duration', ms: M }],
      [0, { type: 'start', timer: 'countdown' }],
      [20 * S, { type: 'pause', timer: 'countdown' }],
      [100 * S, { type: 'start', timer: 'countdown' }]
    ])
    expect(countdownLeft(state, 110 * S)).toBe(30 * S)
  })

  it('starts again from the top once it has ended', () => {
    const ended = settle(run(defaultTimerState(), [
      [0, { type: 'set-duration', ms: 5 * S }],
      [0, { type: 'start', timer: 'countdown' }]
    ]), 6000).state
    const again = applyTimerAction(ended, { type: 'start', timer: 'countdown' }, 7000)
    expect(again.countdown.endedAt).toBeNull()
    expect(countdownLeft(again, 8000)).toBe(4000)
  })

  it('adds a minute while counting, and snoozes for one once ended', () => {
    const counting = run(defaultTimerState(), [
      [0, { type: 'set-duration', ms: M }],
      [0, { type: 'start', timer: 'countdown' }],
      [10 * S, { type: 'add-time', ms: M }]
    ])
    expect(countdownLeft(counting, 10 * S)).toBe(110 * S)
    const ended = settle(counting, 3 * M).state
    const snoozed = applyTimerAction(ended, { type: 'add-time', ms: M }, 3 * M)
    expect(snoozed.countdown.run.since).toBe(3 * M)
    expect(countdownLeft(snoozed, 3 * M + 15 * S)).toBe(45 * S)
  })

  it('takes lengths from a second to a day only', () => {
    const state = defaultTimerState()
    expect(applyTimerAction(state, { type: 'set-duration', ms: 500 }, 0)).toEqual(state)
    expect(applyTimerAction(state, { type: 'set-duration', ms: 48 * 60 * M }, 0).countdown.duration).toBe(24 * 60 * M)
  })
})

describe('the pomodoro', () => {
  const quick = (autoStart: boolean): TimerState =>
    applyTimerAction(defaultTimerState(), { type: 'prefs', prefs: { focusMinutes: 2, shortMinutes: 1, longMinutes: 3, longEvery: 2, autoStart } }, 0)

  it('goes from focus to a short break, and waits there unless it starts by itself', () => {
    const state = applyTimerAction(quick(false), { type: 'start', timer: 'pomodoro' }, 0)
    expect(pomodoroLeft(state, 30 * S)).toBe(90 * S)
    const { state: after, alarms } = settle(state, 2 * M)
    expect(alarms).toEqual([{ kind: 'pomodoro', at: 2 * M, finished: 'focus', next: 'short', started: false }])
    expect(after.pomodoro.phase).toBe('short')
    expect(after.pomodoro.round).toBe(1)
    expect(after.pomodoro.run).toEqual({ since: null, banked: 0 })
    expect(sessionsToday(after, 2 * M)).toEqual({ sessions: 1, minutes: 2 })
  })

  it('takes a long break after the set number of focus sessions, then starts the round over', () => {
    // Focus 2, short 1, focus 2, long 3, focus…: everything starts by itself.
    const state = applyTimerAction(quick(true), { type: 'start', timer: 'pomodoro' }, 0)
    const { state: after, alarms } = settle(state, 8 * M + 30 * S)
    expect(alarms.map((alarm) => alarm.kind === 'pomodoro' && `${alarm.finished}>${alarm.next}`)).toEqual([
      'focus>short',
      'short>focus',
      'focus>long',
      'long>focus'
    ])
    expect(after.pomodoro.phase).toBe('focus')
    expect(after.pomodoro.round).toBe(0)
    // The phase under way started when the last one ended, not when it was looked at.
    expect(after.pomodoro.run.since).toBe(8 * M)
    expect(sessionsToday(after, 8 * M + 30 * S)).toEqual({ sessions: 2, minutes: 4 })
  })

  it('skips without counting, and resets the phase, then the round', () => {
    let state = applyTimerAction(quick(false), { type: 'start', timer: 'pomodoro' }, 0)
    state = applyTimerAction(state, { type: 'skip' }, 30 * S)
    expect(state.pomodoro.phase).toBe('short')
    expect(state.pomodoro.round).toBe(0)
    expect(sessionsToday(state, 30 * S).sessions).toBe(0)
    state = run(state, [
      [40 * S, { type: 'start', timer: 'pomodoro' }],
      [50 * S, { type: 'reset', timer: 'pomodoro' }]
    ])
    expect(state.pomodoro.phase).toBe('short')
    expect(state.pomodoro.run).toEqual({ since: null, banked: 0 })
    state = applyTimerAction(state, { type: 'reset', timer: 'pomodoro' }, 60 * S)
    expect(state.pomodoro.phase).toBe('focus')
  })

  it('lists what ended in the order it ended, whichever timer it was', () => {
    const state = run(quick(false), [
      [0, { type: 'set-duration', ms: 5 * M }],
      [0, { type: 'start', timer: 'countdown' }],
      [0, { type: 'start', timer: 'pomodoro' }]
    ])
    expect(settle(state, 10 * M).alarms.map((alarm) => alarm.kind)).toEqual(['pomodoro', 'countdown'])
  })

  it('counts the sessions of today only', () => {
    const state = settle(applyTimerAction(quick(false), { type: 'start', timer: 'pomodoro' }, 0), 2 * M).state
    const tomorrow = 2 * M + 36 * 60 * M
    expect(dayOf(tomorrow)).not.toBe(dayOf(2 * M))
    expect(sessionsToday(state, tomorrow)).toEqual({ sessions: 0, minutes: 0 })
  })

  it('ends a phase at once when a shorter length is chosen than has passed', () => {
    const state = run(quick(false), [
      [0, { type: 'start', timer: 'pomodoro' }],
      [90 * S, { type: 'prefs', prefs: { focusMinutes: 1 } }]
    ])
    expect(state.pomodoro.phase).toBe('short')
  })

  it('keeps the lengths in range', () => {
    const state = applyTimerAction(defaultTimerState(), { type: 'prefs', prefs: { focusMinutes: 0, longEvery: 99, shortMinutes: 7.6, autoStart: 'yes' as unknown as boolean } }, 0)
    expect(state.prefs).toMatchObject({ focusMinutes: 1, longEvery: 12, shortMinutes: 8, autoStart: false })
  })
})

describe('reading what is kept and sent', () => {
  it('turns anything into a valid state', () => {
    expect(normalizeTimerState(null)).toEqual(defaultTimerState())
    expect(normalizeTimerState('x')).toEqual(defaultTimerState())
    const state = normalizeTimerState({
      stopwatch: { run: { since: 5, banked: -3 }, laps: [1, 'a', -2, 3] },
      countdown: { duration: 1e12, run: {}, endedAt: 'no' },
      pomodoro: { phase: 'nap', round: 2.4, today: { day: '2026-12-13', sessions: 3, minutes: 75 } },
      prefs: { focusMinutes: 50, sound: false }
    })
    expect(state.stopwatch).toEqual({ run: { since: 5, banked: 0 }, laps: [1, 3] })
    expect(state.countdown.duration).toBe(24 * 60 * M)
    expect(state.countdown.endedAt).toBeNull()
    expect(state.pomodoro).toMatchObject({ phase: 'focus', round: 2, today: { day: '2026-12-13', sessions: 3, minutes: 75 } })
    expect(state.prefs).toMatchObject({ focusMinutes: 50, sound: false, notify: true, ringMinutes: 60, tenths: true })
  })

  it('refuses actions it does not know', () => {
    expect(asTimerAction({ type: 'start', timer: 'countdown' })).toEqual({ type: 'start', timer: 'countdown' })
    expect(asTimerAction({ type: 'set-duration', ms: 3000, extra: 1 })).toEqual({ type: 'set-duration', ms: 3000 })
    expect(() => asTimerAction({ type: 'start', timer: 'egg' })).toThrow()
    expect(() => asTimerAction({ type: 'explode' })).toThrow()
    expect(() => asTimerAction(null)).toThrow()
  })
})

describe('clocks and lengths', () => {
  it('shows a clock as m:ss or h:mm:ss', () => {
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(59_001)).toBe('1:00')
    expect(formatClock(25 * M)).toBe('25:00')
    expect(formatClock(3 * 60 * M + 5 * S)).toBe('3:00:05')
    expect(formatClock(83_456, { tenths: true })).toBe('1:23.4')
    expect(formatClock(3_600_000 + 999, { tenths: true })).toBe('1:00:00.9')
  })

  it('reads the lengths people type', () => {
    expect(parseDuration('25')).toBe(25 * M)
    expect(parseDuration('2.5')).toBe(150 * S)
    expect(parseDuration('1:30')).toBe(90 * S)
    expect(parseDuration('1：00：00')).toBe(60 * M)
    expect(parseDuration('1h 20m')).toBe(80 * M)
    expect(parseDuration('90s')).toBe(90 * S)
    expect(parseDuration('2 min 30 sec')).toBe(150 * S)
    expect(parseDuration('1小时20分')).toBe(80 * M)
    expect(parseDuration('45秒')).toBe(45 * S)
    expect(parseDuration('1 hour and 5 minutes')).toBe(65 * M)
    for (const bad of ['', 'soon', '1:75', '0', '0.001', '25 apples', '25 days', '48h', '1ms']) expect(parseDuration(bad)).toBeNull()
  })

  it('writes a length back the short way', () => {
    expect(formatDuration(25 * M)).toBe('25')
    expect(formatDuration(90 * S)).toBe('1:30')
    expect(formatDuration(60 * M)).toBe('1:00:00')
  })
})

describe('what a notification says', () => {
  const prefs = defaultTimerState().prefs
  it('names what ended and what comes next', () => {
    const en = createTranslator('en')
    const zh = createTranslator('zh-CN')
    expect(alarmText({ kind: 'countdown', at: 0, duration: 90 * S }, prefs, en)).toEqual({ title: 'Countdown finished', body: '1 min 30 s is up.' })
    expect(alarmText({ kind: 'pomodoro', at: 0, finished: 'focus', next: 'long', started: false }, prefs, zh)).toEqual({ title: '专注结束', body: '该长休息了（15 分钟）。' })
    expect(alarmText({ kind: 'pomodoro', at: 0, finished: 'short', next: 'focus', started: true }, prefs, en).body).toBe('The next focus session (25 min) has started.')
  })
})

describe('the steppers of the pomodoro lengths', () => {
  it('go by whole steps, and to the bottom below the first', () => {
    expect(stepValue(25, -1, 5, 1, 180)).toBe(20)
    expect(stepValue(23, -1, 5, 1, 180)).toBe(20)
    expect(stepValue(23, 1, 5, 1, 180)).toBe(25)
    expect(stepValue(5, -1, 5, 1, 180)).toBe(1)
    expect(stepValue(1, 1, 5, 1, 180)).toBe(5)
    expect(stepValue(180, 1, 5, 1, 180)).toBe(180)
    expect(stepValue(4, 1, 1, 1, 12)).toBe(5)
  })
})

describe('the stopwatch ring and clock', () => {
  it('goes round once an hour unless set otherwise', () => {
    const prefs = defaultTimerState().prefs
    expect(prefs.ringMinutes).toBe(60)
    expect(ringFraction(15 * M, prefs.ringMinutes)).toBeCloseTo(0.25)
    expect(ringFraction(75 * M, 60)).toBeCloseTo(0.25)
    expect(ringFraction(30 * S, 1)).toBeCloseTo(0.5)
    expect(ringFraction(90 * M, 120)).toBeCloseTo(0.75)
  })

  it('reads a custom time for one turn in whole minutes', () => {
    expect(parseRingMinutes('45')).toBe(45)
    expect(parseRingMinutes('1h 30m')).toBe(90)
    expect(parseRingMinutes('1小时20分')).toBe(80)
    expect(parseRingMinutes('2 h')).toBe(120)
    expect(parseRingMinutes('20s')).toBe(1)
    expect(parseRingMinutes('soon')).toBeNull()
    expect(parseRingMinutes('25h')).toBeNull()
  })

  it('keeps the time for one turn in range, and tenths a yes or no', () => {
    const state = applyTimerAction(defaultTimerState(), { type: 'prefs', prefs: { ringMinutes: 0, tenths: 'no' as unknown as boolean } }, 0)
    expect(state.prefs).toMatchObject({ ringMinutes: 1, tenths: true })
    const off = applyTimerAction(state, { type: 'prefs', prefs: { ringMinutes: 99_999, tenths: false } }, 0)
    expect(off.prefs).toMatchObject({ ringMinutes: 24 * 60, tenths: false })
  })

  it('shows the seconds rounded down, with tenths or not', () => {
    expect(stopwatchClock(63_780, true)).toBe('1:03.7')
    expect(stopwatchClock(63_780, false)).toBe('1:03')
    expect(stopwatchClock(300, false)).toBe('0:00')
    expect(stopwatchClock(3_600_000 + 5_000, false)).toBe('1:00:05')
  })
})
