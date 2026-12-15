import { useSyncExternalStore } from 'react'
import { parseSites } from '../../../shared/webPanel'
import type { WebSite } from '../../../shared/webPanel'

/**
 * The web panel of the side bars: a page, such as music, that goes on while
 * other panels are in front, the bar is put away, or the panel moves to the
 * other bar. Its browser therefore lives in a layer of its own at the top of
 * the page (WebLayer), laid over the place the bar keeps for it (the slot):
 * a `<webview>` that is taken out of the page, or moved in it, loads again.
 */

/** Where the panel is in a bar, and whether it shows there. */
export interface WebSlot {
  element: HTMLElement | null
  /** In front of a bar that shows. */
  active: boolean
}

type Listener = () => void

function store<T>(initial: T) {
  let value = initial
  const listeners = new Set<Listener>()
  return {
    get: (): T => value,
    set(next: T): void {
      if (Object.is(next, value)) return
      value = next
      for (const listener of [...listeners]) listener()
    },
    subscribe(listener: Listener): () => void {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
  }
}

const slot = store<WebSlot>({ element: null, active: false })
const playing = store(false)

/** A bar puts its slot here, and takes it away with `element` null. */
export function setWebSlot(element: HTMLElement | null, active: boolean, owner: HTMLElement | null): void {
  const current = slot.get()
  // A bar that lets go of the slot after another took it (a move to the other bar) changes nothing.
  if (element === null && current.element !== owner) return
  if (current.element === element && current.active === active) return
  slot.set({ element, active: element !== null && active })
}

export function useWebSlot(): WebSlot {
  return useSyncExternalStore(slot.subscribe, slot.get)
}

export function setWebPlaying(value: boolean): void {
  playing.set(value)
}

export function useWebPlaying(): boolean {
  return useSyncExternalStore(playing.subscribe, playing.get)
}

// ---------------------------------------------------------------------------
// What the panel keeps: the page it shows and the pages kept at hand
// ---------------------------------------------------------------------------

const URL_KEY = 'stemma.webPanel.url'
const SITES_KEY = 'stemma.webPanel.sites'

/** The page the panel showed last, or null for its start page. */
export function savedWebUrl(): string | null {
  const url = localStorage.getItem(URL_KEY)
  return url && /^https?:\/\//i.test(url) ? url : null
}

export function saveWebUrl(url: string | null): void {
  if (url === null) localStorage.removeItem(URL_KEY)
  // Only web pages: an error page or about:blank is not worth coming back to.
  else if (/^https?:\/\//i.test(url)) localStorage.setItem(URL_KEY, url)
}

const sites = store<WebSite[]>(parseSites(localStorage.getItem(SITES_KEY)))

// Another window changed them.
window.addEventListener('storage', (event) => {
  if (event.key === SITES_KEY) sites.set(parseSites(event.newValue))
})

export function webSites(): WebSite[] {
  return sites.get()
}

export function useWebSites(): WebSite[] {
  return useSyncExternalStore(sites.subscribe, sites.get)
}

function storeSites(next: WebSite[]): void {
  localStorage.setItem(SITES_KEY, JSON.stringify(next))
  sites.set(next)
}

/** Keeps a page at hand, or forgets it if it is kept already. */
export function toggleWebSite(site: WebSite): void {
  const current = sites.get()
  storeSites(current.some(({ url }) => url === site.url) ? current.filter(({ url }) => url !== site.url) : [...current, site])
}

export function removeWebSite(url: string): void {
  storeSites(sites.get().filter((site) => site.url !== url))
}
