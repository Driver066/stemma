import { useSyncExternalStore } from 'react'
import { setEquationNumbering } from '../../shared/equations'
import { setMathMacros } from '../../shared/mathMacros'
import type { Settings } from '../../shared/settings'
import { setQuotePairing } from './editor/quotePairing'

/** The user's settings, kept in step with the main process, which stores them. */
let current: Settings = window.stemma.settings.initial
const listeners = new Set<() => void>()
// The user's own math commands are read with the settings, before any math is.
setMathMacros(current.mathMacros)
setEquationNumbering(current.equationNumbers)
setQuotePairing(current.pairQuotes)

function replace(next: Settings): void {
  current = next
  setMathMacros(next.mathMacros)
  setEquationNumbering(next.equationNumbers)
  setQuotePairing(next.pairQuotes)
  for (const listener of [...listeners]) listener()
}

window.stemma.settings.onChange(replace)

export function getSettings(): Settings {
  return current
}

export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export async function updateSettings(change: Partial<Settings>): Promise<void> {
  // Shown at once. The main process then announces what it actually accepted
  // through onChange, in the order the changes were made; its reply to this
  // call can arrive after a newer change and is therefore not applied.
  replace({ ...current, ...change })
  await window.stemma.settings.update(change)
}

/** The current settings. Updates live. */
export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings)
}
