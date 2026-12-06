import { useSyncExternalStore } from 'react'

/** A choice of symbols asked for: the variable to differentiate by, or the unknowns to solve for. */
export interface SymbolChoice {
  title: string
  /** The symbols, as the parser names them. */
  symbols: string[]
  chosen: string[]
  /** Whether more than one can be chosen. */
  multiple: boolean
  /** A point asked for too, as written at first: the one a series is about. */
  point?: string
  /** Called once, with the symbols chosen and the point, or null when the choice is cancelled. */
  done(chosen: string[] | null, point?: string): void
}

/** What was chosen: the symbols, and the point when one was asked for. */
export interface Chosen {
  symbols: string[]
  point?: string
}

let current: SymbolChoice | null = null
const listeners = new Set<() => void>()

function set(choice: SymbolChoice | null): void {
  current = choice
  for (const listener of listeners) listener()
}

/** Asks for symbols; resolves with those chosen, or null when cancelled. */
export function pickSymbols(choice: Omit<SymbolChoice, 'done'>): Promise<Chosen | null> {
  current?.done(null)
  return new Promise((resolve) => {
    let settled = false
    set({
      ...choice,
      done: (chosen, point) => {
        if (settled) return
        settled = true
        set(null)
        resolve(chosen ? { symbols: chosen, ...(point !== undefined ? { point } : {}) } : null)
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
