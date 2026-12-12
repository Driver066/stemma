import { pathAfterMove } from '../../../shared/paths'
import type { EditorPlace } from '../editor/registry'

/**
 * The places each tab has been, for going back and forward as Obsidian
 * does: each tab has a history of its own. Kept only while the app runs.
 */

/** A place a tab showed: a file and, in an editor of text, where in it. */
export interface Place {
  path: string
  at?: EditorPlace
}

interface TabHistory {
  back: Place[]
  forward: Place[]
}

/** The most places kept each way, per tab. */
export const HISTORY_LIMIT = 100

export class NavigationHistory {
  private readonly tabs = new Map<string, TabHistory>()
  private readonly listeners = new Set<() => void>()
  private revision = 0

  private of(tabId: string): TabHistory {
    let history = this.tabs.get(tabId)
    if (!history) {
      history = { back: [], forward: [] }
      this.tabs.set(tabId, history)
    }
    return history
  }

  private changed(): void {
    this.revision++
    for (const listener of [...this.listeners]) listener()
  }

  /** A number that changes with every change, for React. */
  version(): number {
    return this.revision
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  canGoBack(tabId: string): boolean {
    return (this.tabs.get(tabId)?.back.length ?? 0) > 0
  }

  canGoForward(tabId: string): boolean {
    return (this.tabs.get(tabId)?.forward.length ?? 0) > 0
  }

  /** Remembers that tab `tabId` came from `from`. What was ahead of it is dropped, as in a browser. */
  visit(tabId: string, from: Place): void {
    const history = this.of(tabId)
    push(history.back, from)
    history.forward = []
    this.changed()
  }

  /**
   * Takes the last place to go back to, or forward to, from tab `tabId`;
   * places for which `usable` says no are dropped on the way.
   */
  take(tabId: string, direction: 'back' | 'forward', usable: (place: Place) => boolean = () => true): Place | null {
    const history = this.tabs.get(tabId)
    if (!history) return null
    const list = history[direction]
    let found: Place | null = null
    while (list.length > 0) {
      const place = list.pop()!
      if (usable(place)) {
        found = place
        break
      }
    }
    this.changed()
    return found
  }

  /** Remembers `place` on the other side of tab `tabId` after a step `direction`: back's place goes ahead, and the other way round. */
  stepped(tabId: string, direction: 'back' | 'forward', place: Place): void {
    const history = this.of(tabId)
    push(direction === 'back' ? history.forward : history.back, place)
    this.changed()
  }

  /** Gives tab `to` the history of tab `from`, as when one tab takes the place of another. */
  moveTab(from: string, to: string): void {
    const history = this.tabs.get(from)
    if (!history) return
    this.tabs.delete(from)
    this.tabs.set(to, history)
    this.changed()
  }

  forgetTab(tabId: string): void {
    if (this.tabs.delete(tabId)) this.changed()
  }

  /** Follows a file or folder that was renamed or moved. */
  movePath(from: string, to: string): void {
    let any = false
    for (const history of this.tabs.values()) {
      for (const place of [...history.back, ...history.forward]) {
        const moved = pathAfterMove(place.path, from, to)
        if (moved !== null && moved !== place.path) {
          place.path = moved
          any = true
        }
      }
    }
    if (any) this.changed()
  }

  clear(): void {
    this.tabs.clear()
    this.changed()
  }
}

function push(list: Place[], place: Place): void {
  list.push(place)
  if (list.length > HISTORY_LIMIT) list.splice(0, list.length - HISTORY_LIMIT)
}
