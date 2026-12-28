import { promises as fs } from 'node:fs'
import path from 'node:path'
import { TIMER_KINDS, actAndSettle, asTimerAction, nextDeadline, normalizeTimerState, settle } from '../shared/timer'
import type { TimerAlarm, TimerState } from '../shared/timer'
import type { Task } from '../shared/tasks'

/**
 * The timers, kept here rather than in a window, so that every window shows
 * the same ones and they go on with no window open. The state is written to
 * a file in the app's folder after each change, so that a stopwatch started
 * before a quit still counts after it.
 */

export interface TimerHooks {
  /** The state changed: tell the windows. */
  changed(state: TimerState): void
  /** Something ended while Stemma was running. */
  alarm(alarm: TimerAlarm, state: TimerState): void
  /** The current tasks, when the timers belong to a to-do list. */
  tasks?(): readonly Pick<Task, 'id' | 'done' | 'doneAt'>[] | null
  /** The time now; tests give their own. */
  now?(): number
}

/** setTimeout takes at most this many milliseconds; a later deadline is looked at again then. */
const LONGEST_WAIT = 2 ** 31 - 1

export class TimerService {
  private state: TimerState
  private timeout: ReturnType<typeof setTimeout> | null = null
  private writing: Promise<void> = Promise.resolve()
  private readonly now: () => number

  constructor(
    private readonly file: string,
    private readonly hooks: TimerHooks
  ) {
    this.now = hooks.now ?? Date.now
    this.state = normalizeTimerState(null)
  }

  /**
   * Reads the state kept at the last quit. What ended while Stemma was not
   * running ends quietly: there is no one to ring for.
   */
  async load(): Promise<void> {
    try {
      const text = await fs.readFile(this.file, 'utf8')
      this.state = normalizeTimerState(JSON.parse(text))
      this.syncTasks(true)
      this.state = settle(this.state, this.now()).state
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Could not read the timers:', error)
    }
    this.schedule()
  }

  get(): TimerState {
    return this.state
  }

  /** Carries out an action sent from a page, and returns the state after it. */
  act(raw: unknown): TimerState {
    const action = asTimerAction(raw)
    // The task chosen in one window may already have been finished in another.
    if (action.type === 'link-task' && action.id !== null && this.hooks.tasks) {
      if (!this.hooks.tasks()?.some((task) => task.id === action.id && !task.done)) return this.state
    }
    const { state, alarms } = actAndSettle(this.state, action, this.now())
    this.state = state
    this.changed()
    // What ended on the way rings too, as a phase made shorter than it has run, or one due before its timeout came.
    if (alarms.length > 0) this.hooks.alarm(alarms[alarms.length - 1], this.state)
    return this.state
  }

  /** Finish crediting a task before unlinking it. Keep its total until the task itself is removed. */
  syncTasks(restoring = false): void {
    const { links, totals, through } = this.state.taskTime
    const tasks = this.hooks.tasks?.()
    if (!tasks || (!Object.keys(links).length && !Object.keys(totals).length)) return
    const known = new Map(tasks.map((task) => [task.id, task]))
    const removed = Object.keys(totals).some((id) => !known.has(id))
    const now = this.now()
    // A crash can leave the completed task on disk before its timer has been
    // unlinked. Replay each completion at its own time, before catching up to now.
    const unlink = TIMER_KINDS.flatMap((timer) => {
      const id = links[timer]
      if (!id) return []
      const task = known.get(id)
      if (task && !task.done) return []
      return [{ timer, at: Math.max(through, Math.min(task?.doneAt ?? now, now)) }]
    }).sort((a, b) => a.at - b.at)
    if (!removed && !unlink.length) return
    let alarm: TimerAlarm | undefined
    for (const { timer, at } of unlink) {
      const result = actAndSettle(this.state, { type: 'link-task', timer, id: null }, at)
      this.state = result.state
      alarm = result.alarms.at(-1) ?? alarm
    }
    const saved = Object.fromEntries(Object.entries(this.state.taskTime.totals).filter(([id]) => known.has(id)))
    this.state = { ...this.state, taskTime: { ...this.state.taskTime, totals: saved } }
    if (restoring) this.store()
    else {
      this.changed()
      if (alarm) this.hooks.alarm(alarm, this.state)
    }
  }

  dispose(): void {
    if (this.timeout !== null) clearTimeout(this.timeout)
    this.timeout = null
  }

  /** Waits until the writes asked for so far are done. */
  flush(): Promise<void> {
    return this.writing
  }

  private changed(): void {
    this.hooks.changed(this.state)
    this.store()
    this.schedule()
  }

  /** Looks at what is due, and rings for it. */
  private tick(): void {
    this.timeout = null
    const { state, alarms } = settle(this.state, this.now())
    if (alarms.length === 0) {
      this.schedule()
      return
    }
    this.state = state
    this.changed()
    // When several came due at once, as after the computer slept, one ring is enough.
    this.hooks.alarm(alarms[alarms.length - 1], this.state)
  }

  private schedule(): void {
    if (this.timeout !== null) clearTimeout(this.timeout)
    this.timeout = null
    const deadline = nextDeadline(this.state)
    if (deadline === null) return
    const wait = Math.min(LONGEST_WAIT, Math.max(0, deadline - this.now()))
    this.timeout = setTimeout(() => this.tick(), wait)
  }

  private store(): void {
    const text = JSON.stringify(this.state)
    const file = this.file
    this.writing = this.writing
      .then(async () => {
        await fs.mkdir(path.dirname(file), { recursive: true })
        const temporary = `${file}.${process.pid}.tmp`
        await fs.writeFile(temporary, text, 'utf8')
        await fs.rename(temporary, file)
      })
      .catch((error: unknown) => console.error('Could not keep the timers:', error))
  }
}
