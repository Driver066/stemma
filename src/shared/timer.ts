/**
 * The timer panel's three timers: a stopwatch that counts up, a countdown,
 * and a pomodoro timer that takes turns between focus and breaks. The main
 * process keeps their state, so that they go on whichever window is open,
 * and tells every window; this module is the state and the rules, without
 * any clock of its own: every function is given the time it is.
 *
 * A timer's time is kept as a run: the milliseconds counted before it was
 * last started, and when it was started if it is running. Nothing has to
 * tick: what a timer shows is worked out from the run whenever it is drawn.
 */

import type { Translate } from './i18n'
import { creditTaskTime, emptyTaskTime, readTaskTime } from './taskTime'
import type { TaskTime } from './taskTime'

export type TimerKind = 'stopwatch' | 'countdown' | 'pomodoro'

export const TIMER_KINDS: readonly TimerKind[] = ['stopwatch', 'countdown', 'pomodoro']

export type PomodoroPhase = 'focus' | 'short' | 'long'

export const POMODORO_PHASES: readonly PomodoroPhase[] = ['focus', 'short', 'long']

export interface Run {
  /** When it was last started, while it runs; null while it is stopped. */
  since: number | null
  /** The milliseconds counted before `since`, or in all while stopped. */
  banked: number
}

export interface PomodoroPrefs {
  focusMinutes: number
  shortMinutes: number
  longMinutes: number
  /** A long break comes after this many focus sessions. */
  longEvery: number
  /** The next phase starts by itself when one ends. */
  autoStart: boolean
}

export interface TimerPrefs extends PomodoroPrefs {
  /** A chime plays when a countdown or a phase ends. */
  sound: boolean
  /** The system shows a notification when one ends while Stemma is not in front. */
  notify: boolean
  /** The stopwatch's ring goes round once in this many minutes. */
  ringMinutes: number
  /** The stopwatch shows tenths of a second. */
  tenths: boolean
}

export interface TimerState {
  taskTime: TaskTime
  stopwatch: {
    run: Run
    /** The time on the stopwatch at each lap, in order. */
    laps: number[]
  }
  countdown: {
    /** The length it counts down from, in milliseconds. */
    duration: number
    run: Run
    /** When it reached zero, until it is started again or reset. */
    endedAt: number | null
  }
  pomodoro: {
    phase: PomodoroPhase
    /** Focus sessions finished since the last long break. */
    round: number
    run: Run
    /** The focus sessions finished on a day, by the local date they ended on. */
    today: { day: string; sessions: number; minutes: number }
    /**
     * The focus sessions finished, by the local date they ended on: the
     * minutes of each, in order. Kept for LOG_DAYS days, for the trees and
     * the squares that show them.
     */
    log: Record<string, number[]>
  }
  prefs: TimerPrefs
}

export type TimerAction =
  | { type: 'link-task'; timer: TimerKind; id: string | null }
  | { type: 'start'; timer: TimerKind }
  | { type: 'pause'; timer: TimerKind }
  | { type: 'reset'; timer: TimerKind }
  | { type: 'lap' }
  | { type: 'set-duration'; ms: number }
  /** Adds time to the countdown; one that has ended starts again with this much left. */
  | { type: 'add-time'; ms: number }
  /** Ends the pomodoro's phase now, without counting it, and goes on to the next. */
  | { type: 'skip' }
  | { type: 'set-phase'; phase: PomodoroPhase }
  | { type: 'prefs'; prefs: Partial<TimerPrefs> }

/** Something that ended, for a chime and a notification. */
export type TimerAlarm =
  | { kind: 'countdown'; at: number; duration: number }
  | { kind: 'pomodoro'; at: number; finished: PomodoroPhase; next: PomodoroPhase; started: boolean }

const MINUTE = 60_000
const HOUR = 60 * MINUTE
/** The longest countdown: a day. */
export const MAX_DURATION = 24 * HOUR
/** The lengths offered for a countdown, in minutes. */
export const COUNTDOWN_PRESETS: readonly number[] = [1, 3, 5, 10, 15, 25, 30, 45, 60, 90]
/** The most laps kept; older ones are dropped. */
const MAX_LAPS = 999

export const DEFAULT_TIMER_PREFS: TimerPrefs = {
  focusMinutes: 25,
  shortMinutes: 5,
  longMinutes: 15,
  longEvery: 4,
  autoStart: false,
  sound: true,
  notify: true,
  // Once an hour, like a clock's minute hand: once a minute went round too fast to be restful.
  ringMinutes: 60,
  tenths: true
}

/** The ranges the numbers of the preferences are kept in. */
export const PREF_LIMITS: Record<'focusMinutes' | 'shortMinutes' | 'longMinutes' | 'longEvery' | 'ringMinutes', { min: number; max: number }> = {
  focusMinutes: { min: 1, max: 180 },
  shortMinutes: { min: 1, max: 60 },
  longMinutes: { min: 1, max: 120 },
  longEvery: { min: 1, max: 12 },
  ringMinutes: { min: 1, max: 24 * 60 }
}

/** The times offered for one turn of the stopwatch's ring, in minutes. */
export const RING_PRESETS: readonly number[] = [1, 5, 15, 30, 60, 120]

const STOPPED: Run = { since: null, banked: 0 }

/** How many days of focus sessions are kept: a year, and a little more for the squares' first week. */
export const LOG_DAYS = 380
/** The most sessions kept for a day. */
const MAX_SESSIONS_A_DAY = 200

export function defaultTimerState(): TimerState {
  return {
    taskTime: emptyTaskTime(),
    stopwatch: { run: { ...STOPPED }, laps: [] },
    countdown: { duration: 5 * MINUTE, run: { ...STOPPED }, endedAt: null },
    pomodoro: { phase: 'focus', round: 0, run: { ...STOPPED }, today: { day: '', sessions: 0, minutes: 0 }, log: {} },
    prefs: { ...DEFAULT_TIMER_PREFS }
  }
}

/** The local date of a time, as YYYY-MM-DD: the day a focus session counts for. */
export function dayOf(time: number): string {
  const date = new Date(time)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The milliseconds a run has counted at `now`. */
export function elapsed(run: Run, now: number): number {
  return run.since === null ? run.banked : run.banked + Math.max(0, now - run.since)
}

export function isRunning(run: Run): boolean {
  return run.since !== null
}

function start(run: Run, now: number): Run {
  return run.since === null ? { since: now, banked: run.banked } : run
}

function pause(run: Run, now: number): Run {
  return run.since === null ? run : { since: null, banked: elapsed(run, now) }
}

/** How long a phase of the pomodoro lasts with these preferences. */
export function phaseLength(prefs: PomodoroPrefs, phase: PomodoroPhase): number {
  const minutes = phase === 'focus' ? prefs.focusMinutes : phase === 'short' ? prefs.shortMinutes : prefs.longMinutes
  return minutes * MINUTE
}

/** The countdown's time left at `now`. */
export function countdownLeft(state: TimerState, now: number): number {
  return Math.max(0, state.countdown.duration - elapsed(state.countdown.run, now))
}

/** The pomodoro's time left in its phase at `now`. */
export function pomodoroLeft(state: TimerState, now: number): number {
  const { pomodoro, prefs } = state
  return Math.max(0, phaseLength(prefs, pomodoro.phase) - elapsed(pomodoro.run, now))
}

/** The focus sessions finished today, as of `now`. */
export function sessionsToday(state: TimerState, now: number): { sessions: number; minutes: number } {
  const { today } = state.pomodoro
  return today.day === dayOf(now) ? { sessions: today.sessions, minutes: today.minutes } : { sessions: 0, minutes: 0 }
}

/** The local date `days` days before the one `day` names, as YYYY-MM-DD. */
export function dayBefore(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number)
  return dayOf(new Date(year, month - 1, date - days, 12).getTime())
}

/** The minutes of each focus session finished on a day. */
export function sessionsOn(state: TimerState, day: string): readonly number[] {
  return state.pomodoro.log[day] ?? []
}

/** Adds a session to the log, and leaves out the days older than LOG_DAYS before it. */
function logged(log: Record<string, number[]>, day: string, minutes: number): Record<string, number[]> {
  const oldest = dayBefore(day, LOG_DAYS - 1)
  const next: Record<string, number[]> = {}
  for (const [each, sessions] of Object.entries(log)) if (each >= oldest) next[each] = sessions
  next[day] = [...(next[day] ?? []), minutes].slice(-MAX_SESSIONS_A_DAY)
  return next
}

/** Whether a timer shows anything but its start: running, paused partway, or with laps. */
export function isActive(state: TimerState, timer: TimerKind): boolean {
  switch (timer) {
    case 'stopwatch':
      return isRunning(state.stopwatch.run) || state.stopwatch.run.banked > 0 || state.stopwatch.laps.length > 0
    case 'countdown':
      return isRunning(state.countdown.run) || state.countdown.run.banked > 0 || state.countdown.endedAt !== null
    case 'pomodoro':
      return isRunning(state.pomodoro.run) || state.pomodoro.run.banked > 0
  }
}

/** The next time something ends, if anything runs that can end: when the main process must look again. */
export function nextDeadline(state: TimerState): number | null {
  const times: number[] = []
  const { countdown, pomodoro, prefs } = state
  if (countdown.run.since !== null) times.push(countdown.run.since + countdown.duration - countdown.run.banked)
  if (pomodoro.run.since !== null) times.push(pomodoro.run.since + phaseLength(prefs, pomodoro.phase) - pomodoro.run.banked)
  return times.length === 0 ? null : Math.min(...times)
}

/** The phase after one that ended, and the round it leaves. */
function following(state: TimerState, finished: PomodoroPhase, counted: boolean): { phase: PomodoroPhase; round: number } {
  const { round } = state.pomodoro
  if (finished !== 'focus') return { phase: 'focus', round: finished === 'long' ? 0 : round }
  const next = counted ? round + 1 : round
  return { phase: next > 0 && next % state.prefs.longEvery === 0 ? 'long' : 'short', round: next }
}

/**
 * Ends whatever was due to end by `now`: a countdown stops at zero, and the
 * pomodoro goes on to its next phase, and through more than one if they
 * start by themselves and Stemma was away, as when the computer slept.
 * Returns the state after, and what ended, in order.
 */
export function settle(state: TimerState, now: number): { state: TimerState; alarms: TimerAlarm[] } {
  const alarms: TimerAlarm[] = []
  let next = state
  const { countdown } = next
  if (countdown.run.since !== null) {
    const end = countdown.run.since + countdown.duration - countdown.run.banked
    if (end <= now) {
      next = { ...next, countdown: { ...countdown, run: { since: null, banked: countdown.duration }, endedAt: end } }
      alarms.push({ kind: 'countdown', at: end, duration: countdown.duration })
    }
  }
  // Each phase lasts a minute at least, so this ends; the bound is only a guard.
  for (let guard = 0; guard < 10_000; guard++) {
    const { pomodoro, prefs } = next
    if (pomodoro.run.since === null) break
    const end = pomodoro.run.since + phaseLength(prefs, pomodoro.phase) - pomodoro.run.banked
    if (end > now) break
    const finished = pomodoro.phase
    let { today, log } = pomodoro
    if (finished === 'focus') {
      const day = dayOf(end)
      const before = today.day === day ? today : { day, sessions: 0, minutes: 0 }
      today = { day, sessions: before.sessions + 1, minutes: before.minutes + prefs.focusMinutes }
      log = logged(log, day, prefs.focusMinutes)
    }
    const { phase, round } = following(next, finished, true)
    const run: Run = prefs.autoStart ? { since: end, banked: 0 } : { ...STOPPED }
    next = { ...next, pomodoro: { phase, round, run, today, log } }
    alarms.push({ kind: 'pomodoro', at: end, finished, next: phase, started: prefs.autoStart })
  }
  // In the order they ended, so that the last is the newest, whichever timer it was.
  alarms.sort((a, b) => a.at - b.at)
  const taskTime = creditTaskTime(state, alarms, Math.min(now, nextDeadline(next) ?? now))
  if (taskTime !== state.taskTime) next = { ...next, taskTime }
  return { state: next, alarms }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function cleanPrefs(prefs: Partial<TimerPrefs>, base: TimerPrefs): TimerPrefs {
  const result = { ...base }
  for (const key of Object.keys(PREF_LIMITS) as (keyof typeof PREF_LIMITS)[]) {
    const value = prefs[key]
    if (typeof value === 'number' && Number.isFinite(value)) {
      result[key] = clamp(Math.round(value), PREF_LIMITS[key].min, PREF_LIMITS[key].max)
    }
  }
  for (const key of ['autoStart', 'sound', 'notify', 'tenths'] as const) {
    if (typeof prefs[key] === 'boolean') result[key] = prefs[key]
  }
  return result
}

/** The state after an action at `now`. What came due before it is settled first, and what it brings due after. */
export function applyTimerAction(before: TimerState, action: TimerAction, now: number): TimerState {
  return actAndSettle(before, action, now).state
}

/**
 * The state after an action at `now`, and what ended on the way: what was
 * due before the action, which the main process may not have looked at yet,
 * and what the action itself ends, as a phase made shorter than it has run.
 */
export function actAndSettle(before: TimerState, action: TimerAction, now: number): { state: TimerState; alarms: TimerAlarm[] } {
  const first = settle(before, now)
  const after = settle(act(first.state, action, now), now)
  return { state: after.state, alarms: [...first.alarms, ...after.alarms].sort((a, b) => a.at - b.at) }
}

function act(state: TimerState, action: TimerAction, now: number): TimerState {
  switch (action.type) {
    case 'link-task': {
      const links = { ...state.taskTime.links }
      if (action.id === null) delete links[action.timer]
      else links[action.timer] = action.id
      return { ...state, taskTime: { ...state.taskTime, links, through: now } }
    }
    case 'start': {
      if (action.timer === 'stopwatch') return { ...state, stopwatch: { ...state.stopwatch, run: start(state.stopwatch.run, now) } }
      if (action.timer === 'countdown') {
        const { countdown } = state
        // One that has ended starts again from the top.
        const run = countdown.endedAt !== null || countdown.run.banked >= countdown.duration ? { ...STOPPED } : countdown.run
        return { ...state, countdown: { ...countdown, run: start(run, now), endedAt: null } }
      }
      return { ...state, pomodoro: { ...state.pomodoro, run: start(state.pomodoro.run, now) } }
    }
    case 'pause': {
      if (action.timer === 'stopwatch') return { ...state, stopwatch: { ...state.stopwatch, run: pause(state.stopwatch.run, now) } }
      if (action.timer === 'countdown') return { ...state, countdown: { ...state.countdown, run: pause(state.countdown.run, now) } }
      return { ...state, pomodoro: { ...state.pomodoro, run: pause(state.pomodoro.run, now) } }
    }
    case 'reset': {
      if (action.timer === 'stopwatch') return { ...state, stopwatch: { run: { ...STOPPED }, laps: [] } }
      if (action.timer === 'countdown') return { ...state, countdown: { ...state.countdown, run: { ...STOPPED }, endedAt: null } }
      // The phase starts over; resetting a phase that has not started goes back to the first focus session.
      const { pomodoro } = state
      const fresh = !isRunning(pomodoro.run) && pomodoro.run.banked === 0
      return {
        ...state,
        pomodoro: fresh ? { ...pomodoro, phase: 'focus', round: 0, run: { ...STOPPED } } : { ...pomodoro, run: { ...STOPPED } }
      }
    }
    case 'lap': {
      const { stopwatch } = state
      const time = elapsed(stopwatch.run, now)
      if (!isRunning(stopwatch.run) || time <= 0) return state
      return { ...state, stopwatch: { ...stopwatch, laps: [...stopwatch.laps, time].slice(-MAX_LAPS) } }
    }
    case 'set-duration': {
      if (!Number.isFinite(action.ms) || action.ms < 1000) return state
      const duration = Math.min(MAX_DURATION, Math.round(action.ms))
      return { ...state, countdown: { duration, run: { ...STOPPED }, endedAt: null } }
    }
    case 'add-time': {
      if (!Number.isFinite(action.ms) || action.ms <= 0) return state
      const { countdown } = state
      if (countdown.endedAt !== null) {
        // Snoozes: as much again as was added, counting at once.
        const duration = Math.min(MAX_DURATION, Math.round(action.ms))
        return { ...state, countdown: { duration, run: { since: now, banked: 0 }, endedAt: null } }
      }
      const duration = Math.min(MAX_DURATION, countdown.duration + Math.round(action.ms))
      return { ...state, countdown: { ...countdown, duration } }
    }
    case 'skip': {
      const { pomodoro, prefs } = state
      const { phase, round } = following(state, pomodoro.phase, false)
      const run: Run = prefs.autoStart && isRunning(pomodoro.run) ? { since: now, banked: 0 } : { ...STOPPED }
      return { ...state, pomodoro: { ...pomodoro, phase, round, run } }
    }
    case 'set-phase': {
      if (!(POMODORO_PHASES as readonly string[]).includes(action.phase)) return state
      return { ...state, pomodoro: { ...state.pomodoro, phase: action.phase, run: { ...STOPPED } } }
    }
    case 'prefs': {
      // A phase that the new length has already passed ends now, as it would have: see actAndSettle.
      return { ...state, prefs: cleanPrefs(action.prefs ?? {}, state.prefs) }
    }
  }
}

/** Reads an action sent from a page; anything else is refused. */
export function asTimerAction(value: unknown): TimerAction {
  const input = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  const timer = TIMER_KINDS.find((kind) => kind === input.timer)
  switch (input.type) {
    case 'link-task':
      if (timer && (input.id === null || (typeof input.id === 'string' && input.id))) return { type: 'link-task', timer, id: input.id }
      break
    case 'start':
    case 'pause':
    case 'reset':
      if (timer) return { type: input.type, timer }
      break
    case 'lap':
    case 'skip':
      return { type: input.type }
    case 'set-duration':
    case 'add-time':
      if (typeof input.ms === 'number' && Number.isFinite(input.ms)) return { type: input.type, ms: input.ms }
      break
    case 'set-phase': {
      const phase = POMODORO_PHASES.find((each) => each === input.phase)
      if (phase) return { type: 'set-phase', phase }
      break
    }
    case 'prefs':
      if (typeof input.prefs === 'object' && input.prefs !== null) return { type: 'prefs', prefs: input.prefs as Partial<TimerPrefs> }
      break
  }
  throw new TypeError('Unknown timer action')
}

function asNumber(value: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  return typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : fallback
}

function asRun(value: unknown): Run {
  const input = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  const since = typeof input.since === 'number' && Number.isFinite(input.since) ? input.since : null
  return { since, banked: asNumber(input.banked, 0) }
}

/** Turns anything, such as a file written by another version or by hand, into a valid state. */
export function normalizeTimerState(raw: unknown): TimerState {
  const base = defaultTimerState()
  const input = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, Record<string, unknown> | undefined>
  const stopwatch = input.stopwatch ?? {}
  const countdown = input.countdown ?? {}
  const pomodoro = input.pomodoro ?? {}
  const today = (typeof pomodoro.today === 'object' && pomodoro.today !== null ? pomodoro.today : {}) as Record<string, unknown>
  const prefs = cleanPrefs((input.prefs ?? {}) as Partial<TimerPrefs>, base.prefs)
  const duration = Math.round(asNumber(countdown.duration, base.countdown.duration, 1000, MAX_DURATION))
  const todayDay = typeof today.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today.day) ? today.day : ''
  const todaySessions = Math.round(asNumber(today.sessions, 0, 0, 10_000))
  const todayMinutes = Math.round(asNumber(today.minutes, 0, 0, 1_000_000))
  return {
    taskTime: readTaskTime(input.taskTime, TIMER_KINDS),
    stopwatch: {
      run: asRun(stopwatch.run),
      laps: Array.isArray(stopwatch.laps)
        ? stopwatch.laps.filter((lap): lap is number => typeof lap === 'number' && Number.isFinite(lap) && lap > 0).slice(-MAX_LAPS)
        : []
    },
    countdown: {
      duration,
      run: asRun(countdown.run),
      endedAt: typeof countdown.endedAt === 'number' && Number.isFinite(countdown.endedAt) ? countdown.endedAt : null
    },
    pomodoro: {
      phase: POMODORO_PHASES.find((phase) => phase === pomodoro.phase) ?? 'focus',
      round: Math.round(asNumber(pomodoro.round, 0, 0, 1000)),
      run: asRun(pomodoro.run),
      today: { day: todayDay, sessions: todaySessions, minutes: todayMinutes },
      log: normalizeLog(pomodoro.log, todayDay, todaySessions, todayMinutes)
    },
    prefs
  }
}

/**
 * Reads the log of focus sessions. A state written before there was one
 * has only the count of the day it was kept on: its sessions are taken to
 * have been as long as each other.
 */
function normalizeLog(raw: unknown, todayDay: string, todaySessions: number, todayMinutes: number): Record<string, number[]> {
  const log: Record<string, number[]> = {}
  if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
    const days = Object.keys(raw)
      .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day))
      .sort()
      .slice(-LOG_DAYS)
    for (const day of days) {
      const sessions = (raw as Record<string, unknown>)[day]
      if (!Array.isArray(sessions)) continue
      const minutes = sessions
        .filter((each): each is number => typeof each === 'number' && Number.isFinite(each) && each > 0)
        .map((each) => Math.min(PREF_LIMITS.focusMinutes.max, Math.round(each)))
        .slice(-MAX_SESSIONS_A_DAY)
      if (minutes.length > 0) log[day] = minutes
    }
  }
  if (todayDay !== '' && todaySessions > 0 && log[todayDay] === undefined) {
    const sessions = Math.min(todaySessions, MAX_SESSIONS_A_DAY)
    const each = Math.max(1, Math.round(todayMinutes / todaySessions))
    log[todayDay] = Array.from({ length: sessions }, () => each)
  }
  return log
}

/**
 * A time as a clock shows it: m:ss, or h:mm:ss from an hour, with tenths of
 * a second if asked. Without tenths the seconds are rounded up, as a
 * countdown shows them, so that it reads 0:00 only at the end; with them,
 * they are rounded down, as a stopwatch shows them.
 */
export function formatClock(ms: number, options: { tenths?: boolean } = {}): string {
  const tenths = options.tenths === true
  const whole = Math.max(0, tenths ? Math.floor(ms / 100) : Math.ceil(ms / 1000))
  const totalSeconds = tenths ? Math.floor(whole / 10) : whole
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const pad = (n: number): string => String(n).padStart(2, '0')
  const clock = hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`
  return tenths ? `${clock}.${whole % 10}` : clock
}

/**
 * Reads a length typed for the countdown: a number alone is minutes;
 * `m:ss` or `h:mm:ss` as on a clock; or amounts with units, such as
 * `1h 30m`, `90s`, `2.5 min`, `1小时20分`. Null if it is not one, or is
 * shorter than a second or longer than a day.
 */
export function parseDuration(text: string): number | null {
  const input = text.trim().toLowerCase().replace(/：/g, ':').replace(/\s+/g, ' ')
  if (input === '') return null
  let ms: number | null = null
  if (/^\d+(\.\d+)?$/.test(input)) ms = Number(input) * MINUTE
  else if (/^\d+(:\d{1,2}){1,2}$/.test(input)) {
    const parts = input.split(':').map(Number)
    if (parts.slice(1).some((part) => part >= 60)) return null
    ms = parts.reduce((total, part) => total * 60 + part, 0) * 1000
  } else {
    const unit = /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|小时|时|minutes?|mins?|m|分钟|分|seconds?|secs?|s|秒钟|秒)/g
    let total = 0
    let rest = input
    let matched = false
    for (const match of input.matchAll(unit)) {
      matched = true
      const amount = Number(match[1])
      const name = match[2]
      total += amount * (/^(h|hr|hrs|hour|hours|小时|时)$/.test(name) ? HOUR : /^(s|sec|secs|second|seconds|秒钟|秒)$/.test(name) ? 1000 : MINUTE)
      rest = rest.replace(match[0], '')
    }
    if (!matched || rest.replace(/\band\b|[\s,，和]/g, '') !== '') return null
    ms = total
  }
  if (ms === null || !Number.isFinite(ms)) return null
  ms = Math.round(ms)
  return ms >= 1000 && ms <= MAX_DURATION ? ms : null
}

/** The stopwatch's time as its clock shows it: the seconds rounded down, with tenths or not. */
export function stopwatchClock(ms: number, tenths: boolean): string {
  return tenths ? formatClock(ms, { tenths: true }) : formatClock(Math.floor(Math.max(0, ms) / 1000) * 1000)
}

/** How far round the stopwatch's ring is after a time, from 0 up to 1, for a ring that goes round once in `minutes`. */
export function ringFraction(ms: number, minutes: number): number {
  const turn = Math.max(1, minutes) * MINUTE
  return (Math.max(0, ms) % turn) / turn
}

/**
 * Reads a time typed for one turn of the stopwatch's ring, as a length for
 * the countdown is read (`45`, `1h 30m`, `2小时`), in whole minutes: at least
 * one. Null if it is not one.
 */
export function parseRingMinutes(text: string): number | null {
  const ms = parseDuration(text)
  if (ms === null) return null
  return clamp(Math.round(ms / MINUTE), PREF_LIMITS.ringMinutes.min, PREF_LIMITS.ringMinutes.max)
}

/** A length as the countdown's field shows it: the shortest of `25`, `1:30`, `1:00:00`. */
export function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000)
  if (seconds % 60 === 0 && seconds < 3600) return String(seconds / 60)
  return formatClock(seconds * 1000)
}

/** A length in words for a notice, such as "25 min" or "1 h 30 min" or "45 s". */
export function describeDuration(ms: number, t: Translate): string {
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return t('timer.unit.seconds', { count: String(seconds) })
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  const hours = Math.floor(minutes / 60)
  const parts: string[] = []
  if (hours > 0) parts.push(t('timer.unit.hours', { count: String(hours) }))
  if (minutes % 60 > 0) parts.push(t('timer.unit.minutes', { count: String(minutes % 60) }))
  if (rest > 0) parts.push(t('timer.unit.seconds', { count: String(rest) }))
  return parts.join(' ')
}

/** What a notification, or the notice in the window, says when a timer ends. */
export function alarmText(alarm: TimerAlarm, prefs: PomodoroPrefs, t: Translate): { title: string; body: string } {
  if (alarm.kind === 'countdown') {
    return { title: t('timer.alarm.countdownTitle'), body: t('timer.alarm.countdownBody', { duration: describeDuration(alarm.duration, t) }) }
  }
  const next = describeDuration(phaseLength(prefs, alarm.next), t)
  if (alarm.finished === 'focus') {
    const key = alarm.next === 'long' ? 'Long' : 'Short'
    return {
      title: t('timer.alarm.focusTitle'),
      body: t(alarm.started ? `timer.alarm.break${key}Started` : `timer.alarm.break${key}`, { duration: next })
    }
  }
  return {
    title: t('timer.alarm.breakTitle'),
    body: t(alarm.started ? 'timer.alarm.focusStarted' : 'timer.alarm.focusNext', { duration: next })
  }
}

/**
 * The value a step up or down goes to: the next multiple of the step, so
 * that 23 goes to 20 or 25, and the bottom of the range below the first
 * multiple, so that 5 minutes go down to 1.
 */
export function stepValue(value: number, direction: 1 | -1, step: number, min: number, max: number): number {
  const next = direction > 0 ? Math.floor(value / step) * step + step : Math.ceil(value / step) * step - step
  return Math.min(max, Math.max(min, next))
}
