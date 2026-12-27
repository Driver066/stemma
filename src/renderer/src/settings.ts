import { useSyncExternalStore } from 'react'
import { setEquationNumbering } from '../../shared/equations'
import { setMathMacros } from '../../shared/mathMacros'
import type { Settings } from '../../shared/settings'
import { setQuotePairing } from './editor/quotePairing'

/** The user's settings, kept in step with the main process, which stores them. */
let personal: Settings = window.stemma.settings.initial
let current = personal

// Only these controls are rehearsed in exercises 21 and 23. Never send an
// intermediate layout to disk or to another window, even during a reset.
export type PracticeLayout = 'panels' | 'format'
type LayoutChanges = Partial<Pick<Settings, 'panelLayout' | 'formatBarLayout' | 'formatBar'>>
let practice: LayoutChanges | null = null
const listeners = new Set<() => void>()
// The user's own math commands are read with the settings, before any math is.
setMathMacros(current.mathMacros)
setEquationNumbering(current.equationNumbers)
setQuotePairing(current.pairQuotes)

function replace(next: Settings): void {
  personal = next
  current = practice ? { ...personal, ...practice } : personal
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

/** Called when switching folders, including starting a fresh sandbox. */
export function startLayoutPractice(sandbox: boolean): void {
  if (!sandbox && !practice) return
  practice = sandbox ? {} : null
  replace(personal)
}

export function practisingLayout(): boolean {
  return practice !== null
}

export function layoutChanged(kind: PracticeLayout): boolean {
  return !!practice && (kind === 'panels'
    ? practice.panelLayout !== undefined
    : practice.formatBarLayout !== undefined || practice.formatBar !== undefined)
}

export function restoreLayout(kind: PracticeLayout): void {
  if (!practice) return
  if (kind === 'panels') delete practice.panelLayout
  else {
    delete practice.formatBarLayout
    delete practice.formatBar
  }
  // Another window may have changed the personal layout in the meantime.
  replace(personal)
}

export async function applyLayout(kind: PracticeLayout): Promise<void> {
  if (!practice) return
  const session = practice
  const changes: LayoutChanges = {}
  if (kind === 'panels') changes.panelLayout = session.panelLayout
  else {
    if (session.formatBarLayout !== undefined) changes.formatBarLayout = session.formatBarLayout
    if (session.formatBar !== undefined) changes.formatBar = session.formatBar
  }
  await window.stemma.settings.update(changes)
  if (practice === session && changes.panelLayout === session.panelLayout && kind === 'panels') restoreLayout(kind)
  if (practice === session && kind === 'format' && changes.formatBarLayout === session.formatBarLayout &&
      changes.formatBar === session.formatBar) restoreLayout(kind)
}

export async function updateSettings(change: Partial<Settings>): Promise<void> {
  if (practice) {
    const { panelLayout, formatBarLayout, formatBar, ...shared } = change
    if (panelLayout !== undefined) practice.panelLayout = panelLayout
    if (formatBarLayout !== undefined) practice.formatBarLayout = formatBarLayout
    if (formatBar !== undefined) practice.formatBar = formatBar
    change = shared
  }
  // Shown at once. The main process then announces what it actually accepted
  // through onChange, in the order the changes were made; its reply to this
  // call can arrive after a newer change and is therefore not applied.
  replace({ ...personal, ...change })
  if (Object.keys(change).length) await window.stemma.settings.update(change)
}

/** The current settings. Updates live. */
export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings)
}
