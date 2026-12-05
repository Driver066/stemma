import { useSyncExternalStore } from 'react'

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

function subscribeToColorScheme(onChange: () => void): () => void {
  darkQuery.addEventListener('change', onChange)
  return () => darkQuery.removeEventListener('change', onChange)
}

/** Whether the system is in dark mode. Updates live when the setting changes. */
export function usePrefersDark(): boolean {
  return useSyncExternalStore(subscribeToColorScheme, () => darkQuery.matches)
}
