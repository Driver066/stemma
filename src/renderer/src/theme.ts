import { useSyncExternalStore } from 'react'
import { getSettings, subscribeSettings } from './settings'

/**
 * Whether the app looks light or dark. The main process also hands the choice
 * to Electron, which makes the window's controls, menus and web pages follow;
 * the app's own styles take it from `data-theme` on the page instead of from
 * `prefers-color-scheme`, so they follow the setting on every system.
 */

const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

/** Whether the app is in its dark look now. */
export function isDarkTheme(): boolean {
  const theme = getSettings().theme
  return theme === 'system' ? systemDark.matches : theme === 'dark'
}

/** Calls `listener` whenever the look may have changed. */
export function subscribeTheme(listener: () => void): () => void {
  const unsubscribe = subscribeSettings(listener)
  systemDark.addEventListener('change', listener)
  return () => {
    unsubscribe()
    systemDark.removeEventListener('change', listener)
  }
}

/** Whether the app is in its dark look. Updates live. */
export function useDarkTheme(): boolean {
  return useSyncExternalStore(subscribeTheme, isDarkTheme)
}

function mark(): void {
  const look = isDarkTheme() ? 'dark' : 'light'
  if (document.documentElement.dataset.theme !== look) document.documentElement.dataset.theme = look
}

mark()
subscribeTheme(mark)
