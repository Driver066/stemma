import { useSyncExternalStore } from 'react'
import type { EditingMode } from '../../../shared/settings'
import { getSettings, subscribeSettings } from '../settings'

/**
 * The editing mode of each tab. A tab uses the default from the settings
 * until its mode is switched; a switch lasts until the tab is closed or the
 * app quits, and is not stored anywhere.
 */
const switched = new Map<string, EditingMode>()
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of [...listeners]) listener()
}

export function modeOf(tabId: string): EditingMode {
  return switched.get(tabId) ?? getSettings().editingMode
}

export function setMode(tabId: string, mode: EditingMode): void {
  switched.set(tabId, mode)
  emit()
}

export function forgetMode(tabId: string): void {
  if (switched.delete(tabId)) emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  const unsubscribeSettings = subscribeSettings(listener)
  return () => {
    listeners.delete(listener)
    unsubscribeSettings()
  }
}

/** The editing mode of a tab. Updates live. */
export function useMode(tabId: string): EditingMode {
  return useSyncExternalStore(subscribe, () => modeOf(tabId))
}
