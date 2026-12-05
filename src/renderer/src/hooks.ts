import { useSyncExternalStore } from 'react'
import { statusOf, subscribeStatus } from './editor/registry'
import type { DocumentStatus } from './editor/registry'

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

function subscribeToColorScheme(onChange: () => void): () => void {
  darkQuery.addEventListener('change', onChange)
  return () => darkQuery.removeEventListener('change', onChange)
}

/** Whether the system is in dark mode. Updates live when the setting changes. */
export function usePrefersDark(): boolean {
  return useSyncExternalStore(subscribeToColorScheme, () => darkQuery.matches)
}

/** The status of the open document at `path`. Updates live. */
export function useDocumentStatus(path: string | null): DocumentStatus | undefined {
  return useSyncExternalStore(subscribeStatus, () => statusOf(path))
}
