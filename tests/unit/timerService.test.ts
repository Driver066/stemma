import { mkdtempSync, promises as fs, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TimerService } from '../../src/main/timer'
import { TaskService } from '../../src/main/tasks'
import type { TimerAlarm, TimerState } from '../../src/shared/timer'

describe('the timers of the main process', () => {
  let folder: string
  let now: number

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'stemma-timer-'))
    now = 1_000_000
    vi.useFakeTimers()
    vi.setSystemTime(now)
  })

  afterEach(() => {
    vi.useRealTimers()
    rmSync(folder, { recursive: true, force: true })
  })

  const make = (alarms: TimerAlarm[] = [], changes: TimerState[] = []) =>
    new TimerService(path.join(folder, 'timer.json'), {
      changed: (state) => changes.push(state),
      alarm: (alarm) => alarms.push(alarm),
      now: () => now
    })

  it('rings when a countdown ends, and keeps the state in a file', async () => {
    const alarms: TimerAlarm[] = []
    const changes: TimerState[] = []
    const service = make(alarms, changes)
    await service.load()
    service.act({ type: 'set-duration', ms: 3000 })
    service.act({ type: 'start', timer: 'countdown' })
    expect(changes).toHaveLength(2)
    now += 3000
    vi.advanceTimersByTime(3000)
    expect(alarms).toEqual([{ kind: 'countdown', at: now, duration: 3000 }])
    expect(service.get().countdown.endedAt).toBe(now)
    expect(changes).toHaveLength(3)
    await vi.waitFor(async () => {
      await service.flush()
      expect(JSON.parse(readFileSync(path.join(folder, 'timer.json'), 'utf8')).countdown.endedAt).toBe(now)
    })
    service.dispose()
  })

  it('ends quietly what came due while it was not running', async () => {
    writeFileSync(
      path.join(folder, 'timer.json'),
      JSON.stringify({ countdown: { duration: 5000, run: { since: now - 60_000, banked: 0 } }, stopwatch: { run: { since: now - 10_000, banked: 0 } } })
    )
    const alarms: TimerAlarm[] = []
    const service = make(alarms)
    await service.load()
    expect(alarms).toEqual([])
    expect(service.get().countdown.endedAt).toBe(now - 55_000)
    // A stopwatch started before the quit still counts.
    expect(service.get().stopwatch.run.since).toBe(now - 10_000)
    service.dispose()
  })

  it('rings for a phase that a shorter length ends at once', async () => {
    const alarms: TimerAlarm[] = []
    const service = make(alarms)
    await service.load()
    service.act({ type: 'start', timer: 'pomodoro' })
    now += 90_000
    service.act({ type: 'prefs', prefs: { focusMinutes: 1 } })
    expect(alarms).toEqual([{ kind: 'pomodoro', at: now - 30_000, finished: 'focus', next: 'short', started: false }])
    expect(service.get().pomodoro.phase).toBe('short')
    service.dispose()
  })

  it('restores the same active link once and detaches on completion in any window', async () => {
    const tasks = [{ id: 'a', done: false, doneAt: null as number | null }]
    const changes: TimerState[] = []
    const open = () => new TimerService(path.join(folder, 'timer.json'), {
      tasks: () => tasks,
      changed: (state) => changes.push(state),
      alarm: vi.fn(),
      now: () => now
    })
    const first = open()
    await first.load()
    first.act({ type: 'link-task', timer: 'stopwatch', id: 'a' })
    first.act({ type: 'start', timer: 'stopwatch' })
    now += 1100
    first.act({ type: 'lap' })
    await first.flush()
    first.dispose()
    now += 2100
    const second = open()
    await second.load()
    expect(second.get().taskTime.totals.a).toBe(3200)
    now += 1600
    tasks[0].done = true
    tasks[0].doneAt = now
    second.syncTasks()
    expect(changes.at(-1)?.taskTime).toEqual({ links: {}, through: now, totals: { a: 4800 } })
    now += 1000
    second.act({ type: 'link-task', timer: 'stopwatch', id: 'a' })
    expect(second.get().taskTime.links).toEqual({})
    second.act({ type: 'pause', timer: 'stopwatch' })
    expect(second.get().taskTime.totals.a).toBe(4800)
    tasks.pop()
    second.syncTasks()
    expect(second.get().taskTime.totals).toEqual({})
    await second.flush()
    second.dispose()
  })

  it('recovers a completion saved before the timer write, without counting the time away', async () => {
    const file = path.join(folder, 'timer.json')
    writeFileSync(file, JSON.stringify({
      stopwatch: { run: { since: now - 10000, banked: 0 } },
      taskTime: { links: { stopwatch: 'a' }, through: now - 10000, totals: { a: 500 } }
    }))
    const service = new TimerService(file, {
      tasks: () => [{ id: 'a', done: true, doneAt: now - 7000 }],
      changed: vi.fn(),
      alarm: vi.fn(),
      now: () => now
    })
    await service.load()
    expect(service.get().taskTime.totals).toEqual({ a: 3500 })
    expect(service.get().taskTime.links).toEqual({})
    await service.flush()
    expect(JSON.parse(readFileSync(file, 'utf8')).taskTime.totals).toEqual({ a: 3500 })
    service.dispose()
  })

  it('does not erase saved time if the task file could not be read', async () => {
    const file = path.join(folder, 'timer.json')
    const taskFile = path.join(folder, 'tasks.json')
    writeFileSync(taskFile, '{')
    writeFileSync(file, JSON.stringify({ taskTime: { links: { stopwatch: 'a' }, through: now, totals: { a: 500 } } }))
    const tasks = new TaskService(taskFile, vi.fn())
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      await tasks.load()
    } finally {
      log.mockRestore()
    }
    const service = new TimerService(file, {
      tasks: () => tasks.forTimers(),
      changed: vi.fn(),
      alarm: vi.fn(),
      now: () => now
    })
    await service.load()
    await service.flush()
    expect(JSON.parse(readFileSync(file, 'utf8')).taskTime.totals).toEqual({ a: 500 })
    expect(service.get().taskTime.links).toEqual({ stopwatch: 'a' })
    service.dispose()
  })

  it('restores task tracking only after a valid replacement has reached disk', async () => {
    const file = path.join(folder, 'timer.json')
    const taskFile = path.join(folder, 'tasks.json')
    writeFileSync(taskFile, '{}')
    writeFileSync(file, JSON.stringify({ taskTime: { links: { stopwatch: 'old' }, through: now, totals: { old: 500 } } }))
    const tasks = new TaskService(taskFile, () => service.syncTasks())
    const service = new TimerService(file, {
      tasks: () => tasks.forTimers(),
      changed: vi.fn(),
      alarm: vi.fn(),
      now: () => now
    })
    await tasks.load()
    await service.load()

    const rename = vi.spyOn(fs, 'rename').mockRejectedValueOnce(new Error('write failed'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      tasks.act({ type: 'add', id: 'a', text: 'Check units' })
      await tasks.flush()
    } finally {
      rename.mockRestore()
      log.mockRestore()
    }
    expect(tasks.forTimers()).toBeNull()
    expect(service.get().taskTime.totals).toEqual({ old: 500 })

    tasks.act({ type: 'add', id: 'b', text: 'Check results' })
    await tasks.flush()
    expect(JSON.parse(readFileSync(taskFile, 'utf8')).tasks).toHaveLength(2)
    expect(service.get().taskTime.links).toEqual({})
    expect(service.get().taskTime.totals).toEqual({})
    service.act({ type: 'link-task', timer: 'stopwatch', id: 'b' })
    expect(service.get().taskTime.links).toEqual({ stopwatch: 'b' })
    await service.flush()
    service.dispose()
  })

  it('refuses an action it does not know', async () => {
    const service = make()
    await service.load()
    expect(() => service.act({ type: 'boom' })).toThrow()
    service.dispose()
  })
})
