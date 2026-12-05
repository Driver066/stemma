import { useSyncExternalStore } from 'react'
import type { UserSnippets } from '../../../../shared/userSnippets'
import { getSettings, subscribeSettings } from '../../settings'
import { DEFAULT_SNIPPETS } from './defaults'
import { compileSnippets, SNIPPET_VARIABLES } from './snippet'
import type { Snippet, SnippetDefinition } from './snippet'
import { builtInsBeside, toDefinitions } from './userDefinitions'

/**
 * The snippets in use: the user's own, and those that come with the app
 * unless the settings leave them out. Kept in step with the stored
 * snippets and the settings.
 */

let user: UserSnippets = window.stemma.snippets.initial
const listeners = new Set<() => void>()

export interface ActiveSnippets {
  user: SnippetDefinition[]
  builtIn: SnippetDefinition[]
  /** Numbers in the user's list of snippets whose pattern does not compile. */
  broken: number[]
  compiled: Snippet[]
}

let cache: { user: UserSnippets; builtIns: boolean; active: ActiveSnippets } | null = null

export function getActiveSnippets(): ActiveSnippets {
  const builtIns = getSettings().builtInSnippets
  if (cache && cache.user === user && cache.builtIns === builtIns) return cache.active
  const variables = { ...SNIPPET_VARIABLES, ...user.variableMap }
  const { definitions, broken } = toDefinitions(user.snippets, window.stemma.snippets.call, DEFAULT_SNIPPETS, variables)
  const builtIn = builtIns ? builtInsBeside(definitions, DEFAULT_SNIPPETS) : []
  const active: ActiveSnippets = {
    user: definitions,
    builtIn,
    broken,
    compiled: compileSnippets([...definitions, ...builtIn], variables)
  }
  cache = { user, builtIns, active }
  return active
}

export function getUserSnippets(): UserSnippets {
  return user
}

function notify(): void {
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  const stopSettings = subscribeSettings(listener)
  return () => {
    listeners.delete(listener)
    stopSettings()
  }
}

window.stemma.snippets.onChange((next) => {
  user = next
  notify()
})

/** Stores the user's snippets. Resolves to them as the main process read them. */
export async function saveUserSnippets(source: string, variables: string): Promise<UserSnippets> {
  const saved = await window.stemma.snippets.save(source, variables)
  user = saved
  notify()
  return saved
}

export function useActiveSnippets(): ActiveSnippets {
  return useSyncExternalStore(subscribe, getActiveSnippets)
}

export function useUserSnippets(): UserSnippets {
  return useSyncExternalStore(subscribe, getUserSnippets)
}
