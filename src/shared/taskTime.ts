import type { TimerAlarm, TimerKind, TimerState } from './timer'

/** Kept in the same snapshot as the timers, so a restart never accounts for a span twice. */
export interface TaskTime {
  links: Partial<Record<TimerKind, string>>
  /** Milliseconds credited up to this instant. The timers themselves tell which tasks are still running. */
  through: number
  totals: Record<string, number>
}

export function emptyTaskTime(): TaskTime {
  return { links: {}, through: 0, totals: {} }
}

export function readTaskTime(raw: unknown, kinds: readonly TimerKind[]): TaskTime {
  if (!raw || typeof raw !== 'object') return emptyTaskTime()
  const { links, through, totals } = raw as Partial<TaskTime>
  const result = emptyTaskTime()
  if (totals && typeof totals === 'object') {
    result.totals = Object.fromEntries(Object.entries(totals).filter(([id, ms]) => id && Number.isSafeInteger(ms) && ms > 0))
  }
  // Without a valid checkpoint an old link could otherwise count from the epoch.
  if (typeof through === 'number' && Number.isSafeInteger(through) && through >= 0) {
    result.through = through
    for (const kind of kinds) {
      const id = links?.[kind]
      if (typeof id === 'string' && id) result.links[kind] = id
    }
  }
  return result
}

export function countingTask(state: TimerState, kind: TimerKind): string | undefined {
  if (state[kind].run.since === null || (kind === 'pomodoro' && state.pomodoro.phase !== 'focus')) return undefined
  return state.taskTime.links[kind]
}

/** Includes the live part since the last checkpoint, counted once even for several linked timers. */
export function taskElapsed(state: TimerState, id: string, now: number): number {
  const { totals, through } = state.taskTime
  const saved = Object.hasOwn(totals, id) ? totals[id] : 0
  const running = countingTask(state, 'stopwatch') === id || countingTask(state, 'countdown') === id || countingTask(state, 'pomodoro') === id
  return saved + (running ? Math.max(0, now - through) : 0)
}

/**
 * Credit each slice of wall time once per distinct task. A sleeping computer can
 * wake after several automatic breaks, or after both a countdown and a focus
 * period ended. Replay those boundaries in order before applying a user action.
 */
export function creditTaskTime(before: TimerState, alarms: readonly TimerAlarm[], now: number): TaskTime {
  const original = before.taskTime
  const { links } = original
  let { through, totals } = original
  if (now <= through || !Object.keys(links).length) return original
  const stopwatch = countingTask(before, 'stopwatch')
  let countdown = countingTask(before, 'countdown')
  let pomodoro = countingTask(before, 'pomodoro')
  function credit(until: number): void {
    if (until <= through) return
    for (const id of new Set([stopwatch, countdown, pomodoro])) {
      if (!id) continue
      if (totals === original.totals) totals = Object.assign(Object.create(null), totals)
      totals[id] = (totals[id] ?? 0) + (until - through)
    }
    through = until
  }
  for (const alarm of alarms) {
    credit(alarm.at)
    if (alarm.kind === 'countdown') countdown = undefined
    else pomodoro = alarm.started && alarm.next === 'focus' ? links.pomodoro : undefined
  }
  credit(now)
  return { links, totals, through }
}
