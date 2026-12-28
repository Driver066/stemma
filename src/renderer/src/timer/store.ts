import { useEffect, useState, useSyncExternalStore } from 'react'
import { defaultTimerState } from '../../../shared/timer'
import type { TimerAction, TimerKind, TimerState } from '../../../shared/timer'
import { recordEvent } from '../exercises/facts'
import { createChannel } from '../events'

/**
 * The timers as this window knows them. The main process keeps them and
 * tells every window of each change; this copy is what the panel and the
 * status bar draw from.
 */

let state: TimerState = defaultTimerState()
let started = false
const listeners = new Set<() => void>()

function set(next: TimerState, first = false): void {
  const before = state
  state = next
  // An exercise may ask for a countdown to have run out: one that ended before this window opened does not count.
  if (!first && next.countdown.endedAt !== null && next.countdown.endedAt !== before.countdown.endedAt) recordEvent('timer:countdown-end')
  for (const listener of [...listeners]) listener()
}

/** Starts listening to the main process, once; also before anything shows the timers. */
export function begin(): void {
  if (started) return
  started = true
  const api = (window as { stemma?: typeof window.stemma }).stemma?.timer
  if (!api) return
  const initial = state
  api.onChange((next) => set(next))
  void api.get().then((first) => {
    // A change that came meanwhile is newer.
    if (state === initial) set(first, true)
  })
}

function subscribe(listener: () => void): () => void {
  begin()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getTimerState(): TimerState {
  return state
}

/** Takes the timers as the main process sent them with an alarm, which are the newest. */
export function takeTimerState(next: TimerState): void {
  begin()
  set(next)
}

/** The timers, drawn again when they change. */
export function useTimerState(): TimerState {
  return useSyncExternalStore(subscribe, getTimerState)
}

/** Sends an action to the main process; the change comes back to every window. */
export function timerAct(action: TimerAction): void {
  begin()
  void window.stemma.timer.act(action).then((next) => {
    set(next)
    if (action.type === 'link-task' && action.id && next.taskTime.links[action.timer] === action.id) recordEvent('timer:task')
  })
}

/**
 * The time now, again every `interval` milliseconds while `running`: what
 * a running timer shows is worked out from it.
 */
export function useNow(running: boolean, interval: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    setNow(Date.now())
    if (!running) return
    const timer = setInterval(() => setNow(Date.now()), interval)
    return () => clearInterval(timer)
  }, [running, interval])
  return running ? now : Date.now()
}

/** A focus session has just ended in this window: the status bar marks it for a moment. */
export const focusEnded = createChannel<undefined>()

/** A task's timer was chosen from the to-do list. */
export const showLinkedTimer = createChannel<TimerKind>()
