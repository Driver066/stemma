import type { Draft, DraftFile } from './types'

/**
 * A draft that is one piece of text, such as the source of a plot, kept in
 * the window's local storage under `stemma.draft.<id>`: it outlives a quit
 * or a crash, and is written as it changes.
 */
export interface TextDraft extends Draft {
  text(): string
  setText(text: string): void
}

const PREFIX = 'stemma.draft.'

export function textDraft(id: string, toFile: (text: string) => DraftFile | Promise<DraftFile>): TextDraft {
  const key = PREFIX + id
  let text = localStorage.getItem(key) ?? ''
  const listeners = new Set<() => void>()
  const set = (next: string): void => {
    if (next === text) return
    text = next
    if (text) localStorage.setItem(key, text)
    else localStorage.removeItem(key)
    for (const listener of [...listeners]) listener()
  }
  // The scratchpad is the same in every window: a change made in another shows here too.
  window.addEventListener('storage', (event) => {
    if (event.key !== key && event.key !== null) return
    const next = localStorage.getItem(key) ?? ''
    if (next === text) return
    text = next
    for (const listener of [...listeners]) listener()
  })
  return {
    text: () => text,
    setText: set,
    isEmpty: () => text.trim() === '',
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    reset: () => set(''),
    toFile: () => toFile(text)
  }
}
