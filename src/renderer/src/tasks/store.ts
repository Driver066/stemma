import { useSyncExternalStore } from 'react'
import { defaultTaskState } from '../../../shared/tasks'
import type { TaskAction, TaskState } from '../../../shared/tasks'
import { recordEvent } from '../exercises/facts'

/**
 * The to-do list as this window knows it. The main process keeps it and
 * tells every window of each change; this copy is what the panel draws.
 */

let state: TaskState = defaultTaskState()
let started = false
const listeners = new Set<() => void>()

function set(next: TaskState): void {
  state = next
  for (const listener of [...listeners]) listener()
}

/** Starts listening to the main process, once. */
export function begin(): void {
  if (started) return
  started = true
  const api = (window as { stemma?: typeof window.stemma }).stemma?.tasks
  if (!api) return
  const initial = state
  api.onChange((next) => set(next))
  api.onCaptured(() => recordEvent('tasks:capture'))
  void api.get().then((first) => {
    // A change that came meanwhile is newer.
    if (state === initial) set(first)
  })
}

function subscribe(listener: () => void): () => void {
  begin()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getTaskState(): TaskState {
  return state
}

/** The to-do list, drawn again when it changes. */
export function useTaskState(): TaskState {
  return useSyncExternalStore(subscribe, getTaskState)
}

/** Sends a change to the main process; it comes back to every window. */
export function taskAct(action: TaskAction): Promise<TaskState> {
  begin()
  if (action.type === 'add') {
    recordEvent('tasks:add')
    if (action.due) recordEvent('tasks:due')
  } else if (action.type === 'done' && action.done) recordEvent('tasks:done')
  else if (action.type === 'group-add') recordEvent('tasks:group')
  else if (action.type === 'due' && action.due !== null) recordEvent('tasks:due')
  else if (action.type === 'move') recordEvent('tasks:move')
  return window.stemma.tasks.act(action).then((next) => {
    set(next)
    return next
  })
}

/** A new id for a task or group. */
export function newId(): string {
  return crypto.randomUUID()
}
