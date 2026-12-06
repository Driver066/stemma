import { useSyncExternalStore } from 'react'

/** A choice of symbols asked for: the variable to differentiate by, or the unknowns to solve for. */
export interface SymbolChoice {
  title: string
  /** The symbols, as the parser names them. */
  symbols: string[]
  chosen: string[]
  /** Whether more than one can be chosen. */
  multiple: boolean
  /** Called once, with the symbols chosen, or null when the choice is cancelled. */
  done(chosen: string[] | null): void
}

let current: SymbolChoice | null = null
const listeners = new Set<() => void>()

function set(choice: SymbolChoice | null): void {
  current = choice
  for (const listener of listeners) listener()
}

/** Asks for symbols; resolves with those chosen, or null when cancelled. */
export function pickSymbols(choice: Omit<SymbolChoice, 'done'>): Promise<string[] | null> {
  current?.done(null)
  return new Promise((resolve) => {
    let settled = false
    set({
      ...choice,
      done: (chosen) => {
        if (settled) return
        settled = true
        set(null)
        resolve(chosen)
      }
    })
  })
}

/** The choice being asked for, if any. */
export function useSymbolChoice(): SymbolChoice | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current
  )
}
