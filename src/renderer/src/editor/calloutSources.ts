import { calloutsFromCalloutManager } from '../../../shared/calloutTypes'
import type { CustomCallout } from '../../../shared/calloutTypes'
import { getSettings, subscribeSettings } from '../settings'
import { setCustomCallouts } from './callouts'

/** Where Obsidian's Callout Manager plugin keeps its settings in a vault. */
export const CALLOUT_MANAGER_DATA = '.obsidian/plugins/callout-manager/data.json'

let fromVault: CustomCallout[] = []

/** The kinds read from the vault's Callout Manager plugin, as last read. */
export function vaultCallouts(): CustomCallout[] {
  return fromVault
}

function apply(): void {
  const settings = getSettings()
  setCustomCallouts(settings.calloutManager ? fromVault : [], settings.calloutTypes)
}

/** Reads the vault's Callout Manager settings again, if the workspace has them, and applies them. */
export async function loadCalloutKinds(): Promise<void> {
  try {
    fromVault = calloutsFromCalloutManager(JSON.parse((await window.stemma.fs.read(CALLOUT_MANAGER_DATA)).content))
  } catch {
    fromVault = []
  }
  apply()
}

let following = false

/** Keeps the kinds of callout in step with the settings. */
export function followCalloutSettings(): void {
  if (following) return
  following = true
  let last = getSettings()
  subscribeSettings(() => {
    const next = getSettings()
    if (next.calloutTypes !== last.calloutTypes || next.calloutManager !== last.calloutManager) apply()
    last = next
  })
}
