import { useSyncExternalStore } from 'react'
import { statusOf, subscribeStatus } from './editor/registry'
import type { DocumentStatus } from './editor/registry'

/** The status of the open document at `path`. Updates live. */
export function useDocumentStatus(path: string | null): DocumentStatus | undefined {
  return useSyncExternalStore(subscribeStatus, () => statusOf(path))
}
