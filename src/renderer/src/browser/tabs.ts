import { createChannel } from '../events'

/**
 * Opens browser tabs and settings pages from anywhere in the page, through
 * the tab area, which binds itself here while a folder is open.
 */

export interface BrowserTabsHost {
  /** Opens an address in a new browser tab; with `request`, for an extension waiting for it. */
  openBrowser(url?: string, request?: string | null): void
  openSettings(): void
}

let host: BrowserTabsHost | null = null

export function bindBrowserTabs(next: BrowserTabsHost | null): void {
  host = next
}

export function openBrowserTab(url?: string, request?: string | null): boolean {
  if (!host) return false
  host.openBrowser(url, request)
  return true
}

/** Asks the settings to show one of their pages. */
export const settingsPageRequests = createChannel<string>()

/** The key under which the settings remember the page they show. */
export const SETTINGS_CATEGORY_KEY = 'stemma.settingsCategory'

/** Opens the settings at one of their pages. */
export function openSettingsPage(category: string): void {
  localStorage.setItem(SETTINGS_CATEGORY_KEY, category)
  settingsPageRequests.publish(category)
  host?.openSettings()
}
