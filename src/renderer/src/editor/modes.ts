import { useSyncExternalStore } from 'react'
import { Facet } from '@codemirror/state'
import type { EditingMode, EditingStyle } from '../../../shared/settings'
import { getSettings, subscribeSettings } from '../settings'
import { recordEvent } from '../exercises/facts'

/** The style of a Markdown cell can be changed just for this edit, independently of the document's tabs. */
export const cellStyle = Facet.define<{ style: EditingStyle; setStyle(style: EditingStyle): void }>()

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

export function modeOf(tabId: string, notebook = false): EditingMode {
  return switched.get(tabId) ?? (notebook ? getSettings().notebookMode : getSettings().editingMode)
}

export function setMode(tabId: string, mode: EditingMode): void {
  switched.set(tabId, mode)
  emit()
  // An exercise may ask for a mode.
  recordEvent(`mode:${mode}`)
}

/** Gives the tab `to` the mode that tab `from` was switched to, as when a tab is replaced by another. */
export function moveMode(from: string, to: string): void {
  const mode = switched.get(from)
  if (mode === undefined) return
  switched.delete(from)
  switched.set(to, mode)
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
export function useMode(tabId: string, notebook = false): EditingMode {
  return useSyncExternalStore(subscribe, () => modeOf(tabId, notebook))
}
