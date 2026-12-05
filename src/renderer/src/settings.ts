import { useSyncExternalStore } from 'react'
import type { Settings } from '../../shared/settings'

/** The user's settings, kept in step with the main process, which stores them. */
let current: Settings = window.stemma.settings.initial
const listeners = new Set<() => void>()

function replace(next: Settings): void {
  current = next
  for (const listener of [...listeners]) listener()
}

/** Settings changed here whose change the main process has not answered yet, with how many changes. */
const pending = new Map<keyof Settings, number>()

/**
 * Takes the settings the main process announces. A setting changed here
 * since then keeps its newer value: when a slider moves quickly, the
 * announcement of one step would otherwise undo the steps after it.
 */
function announced(next: Settings): void {
  const merged = { ...next }
  for (const key of pending.keys()) (merged as Record<string, unknown>)[key] = current[key]
  replace(merged)
}

window.stemma.settings.onChange(announced)

export function getSettings(): Settings {
  return current
}

export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export async function updateSettings(change: Partial<Settings>): Promise<void> {
  // Shown at once. The main process then announces what it actually accepted
  // through onChange, in the order the changes were made; while a newer
  // change of the same setting is on its way, that setting keeps its value.
  const keys = Object.keys(change) as (keyof Settings)[]
  for (const key of keys) pending.set(key, (pending.get(key) ?? 0) + 1)
  replace({ ...current, ...change })
  let stored: Settings | undefined
  try {
    stored = await window.stemma.settings.update(change)
  } finally {
    const settled: Partial<Record<keyof Settings, unknown>> = {}
    for (const key of keys) {
      const left = (pending.get(key) ?? 1) - 1
      if (left > 0) {
        pending.set(key, left)
      } else {
        pending.delete(key)
        // The last change of this setting is answered: take the value as stored.
        if (stored) settled[key] = stored[key]
      }
    }
    if (Object.keys(settled).length > 0) replace({ ...current, ...settled } as Settings)
  }
}

/** The current settings. Updates live. */
export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings)
}
