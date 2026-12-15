import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Globe, Star, Volume2, X } from 'lucide-react'
import type { ContextMenuItem } from '../../../shared/api'
import { toAddress } from '../../../shared/browser'
import { recordEvent } from '../exercises/facts'
import { t, useLocale } from '../i18n'
import { useSettings } from '../settings'
import { SUGGESTED_SITES, hostOf } from '../../../shared/webPanel'
import type { WebSite } from '../../../shared/webPanel'
import {
  removeWebSite,
  saveWebUrl,
  savedWebUrl,
  setWebPlaying,
  setWebSlot,
  toggleWebSite,
  useWebPlaying,
  useWebSites,
  useWebSlot,
  webSites
} from '../web/sideWeb'
import { BrowserView } from './BrowserPanel'

/**
 * The web panel of a side bar. The bar holds only an empty place for it
 * (WebPanelSlot); the browser itself is in WebLayer, laid over that place,
 * so that a page that plays music goes on with the panel out of sight.
 */

/** The place a bar keeps for the web panel. */
export function WebPanelSlot({ active }: { active: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = ref.current
    setWebSlot(element, active, element)
  }, [active])
  useLayoutEffect(() => {
    const element = ref.current
    return () => setWebSlot(null, false, element)
  }, [])
  return <div ref={ref} className="web-slot" />
}

/** The tab's mark while the page plays sound. */
export function WebBadge() {
  const playing = useWebPlaying()
  return playing ? <Volume2 className="side-tab-sound" size={9} strokeWidth={2.5} aria-hidden="true" /> : null
}

/** Where the layer goes: over the slot, or out of the window, keeping its size so the page does not lay itself out again. */
function useSlotBox(): { box: DOMRect | null; shown: boolean } {
  const { element, active } = useWebSlot()
  const [box, setBox] = useState<DOMRect | null>(null)
  useLayoutEffect(() => {
    if (!element) return
    let frame = 0
    const measure = (): void => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const next = element.getBoundingClientRect()
        // A slot that does not show measures nothing: the layer keeps the last size.
        if (next.width === 0 || next.height === 0) return
        setBox((before) =>
          before && before.x === next.x && before.y === next.y && before.width === next.width && before.height === next.height ? before : next
        )
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    observer.observe(document.documentElement)
    window.addEventListener('resize', measure)
    // A bar that moves without changing its size, such as when the other bar changes, is caught here.
    const timer = setInterval(measure, 500)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('resize', measure)
      clearInterval(timer)
    }
  }, [element, active])
  return { box, shown: element !== null && active && box !== null }
}

interface WebLayerProps {
  /** Whether a bar has the panel: hidden from the bars, the page closes. */
  present: boolean
  /** Brings the panel to the front, as an extension may ask. */
  onShow(): void
}

/**
 * The browser of the web panel, made the first time the panel shows and
 * kept until the panel is taken off the bars. It stays in the page all the
 * while, out of the window when the panel is not in front.
 */
export function WebLayer({ present, onShow }: WebLayerProps) {
  const { box, shown } = useSlotBox()
  const [made, setMade] = useState(false)
  useEffect(() => {
    if (shown) setMade(true)
  }, [shown])
  useEffect(() => {
    if (!present) setMade(false)
  }, [present])
  useEffect(() => {
    if (!made) setWebPlaying(false)
  }, [made])
  if (!made || !present || !box) return null
  const style: CSSProperties = shown
    ? { left: box.left, top: box.top, width: box.width, height: box.height }
    : { left: -10000 - box.width, top: 0, width: box.width, height: box.height }
  return createPortal(
    // Out of sight, it is inert: neither Tab nor a click reaches its controls.
    <div className="web-layer" data-shown={shown || undefined} aria-hidden={!shown || undefined} inert={!shown} style={style}>
      <WebPage shown={shown} onShow={onShow} />
    </div>,
    document.body
  )
}

/** The page of the web panel, or its start page while it has none. */
function WebPage({ shown, onShow }: { shown: boolean; onShow(): void }) {
  useLocale()
  const [url, setUrl] = useState<string | null>(() => savedWebUrl())
  // A new browser for each page chosen on the start page.
  const [generation, setGeneration] = useState(0)
  const shownRef = useRef(shown)
  shownRef.current = shown
  const listeners = useRef(new Set<(active: boolean) => void>())
  /** The title of the page the menu was opened for, for Keep Here. */
  const titleRef = useRef('')
  useEffect(() => {
    for (const listener of listeners.current) listener(shown)
  }, [shown])

  const open = (address: string): void => {
    saveWebUrl(address)
    setUrl(address)
    setGeneration((value) => value + 1)
    recordEvent('web:open')
  }
  const goStart = (): void => {
    saveWebUrl(null)
    setUrl(null)
    setWebPlaying(false)
  }
  // The page closed itself, or the browser closed it as the window goes: the
  // start page shows, and the page is still the one to come back to.
  const closed = (): void => {
    setUrl(null)
    setWebPlaying(false)
  }

  if (url === null) return <WebStart onOpen={open} />

  const menu = {
    items(current: string, title: string): ContextMenuItem[] {
      const kept = webSites()
      const isKept = kept.some((site) => site.url === current)
      const items: ContextMenuItem[] = [
        { id: 'web:keep', label: t(isKept ? 'web.unkeep' : 'web.keep') },
        { id: 'web:start', label: t('web.startPage') }
      ]
      if (kept.length > 0) {
        items.push({
          label: t('web.kept'),
          items: kept.map((site, index) => ({ id: `web:site:${index}`, label: site.title }))
        })
      }
      titleRef.current = title
      return items
    },
    run(id: string, current: string): void {
      if (id === 'web:keep') {
        toggleWebSite({ title: titleRef.current || hostOf(current), url: current })
        recordEvent('web:keep')
      } else if (id === 'web:start') goStart()
      else if (id.startsWith('web:site:')) {
        const site = webSites()[Number(id.slice('web:site:'.length))]
        if (site) open(site.url)
      }
    }
  }

  return (
    <BrowserView
      key={generation}
      url={url}
      compact
      isActive={() => shownRef.current}
      onActiveChange={(listener) => {
        listeners.current.add(listener)
        return () => listeners.current.delete(listener)
      }}
      onUrl={(next) => saveWebUrl(next)}
      onTitle={() => undefined}
      onClose={closed}
      onFocusRequest={onShow}
      onPlaying={setWebPlaying}
      menu={menu}
    />
  )
}

/** The start page: an address field, the pages kept at hand, and a few suggestions. */
function WebStart({ onOpen }: { onOpen(url: string): void }) {
  useLocale()
  const settings = useSettings()
  const kept = useWebSites()
  const [address, setAddress] = useState('')
  const site = (each: WebSite, removable: boolean) => (
    <li key={each.url} className="web-site">
      <button type="button" className="web-site-open" title={each.url} onClick={() => onOpen(each.url)}>
        <Globe size={14} />
        <span className="web-site-name">{each.title}</span>
      </button>
      {removable && (
        <button
          type="button"
          className="icon-button web-site-remove"
          aria-label={t('web.remove', { name: each.title })}
          title={t('web.remove', { name: each.title })}
          onClick={() => removeWebSite(each.url)}
        >
          <X size={13} />
        </button>
      )}
    </li>
  )
  return (
    <div className="web-start">
      <form
        className="web-start-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (address.trim()) onOpen(toAddress(address, settings.browserSearchEngine))
        }}
      >
        <input
          className="browser-address"
          aria-label={t('browser.address')}
          placeholder={t('browser.addressPlaceholder')}
          value={address}
          spellCheck={false}
          onChange={(event) => setAddress(event.target.value)}
        />
      </form>
      <p className="muted web-start-hint">{t('web.hint')}</p>
      {kept.length > 0 && (
        <section className="web-start-section">
          <h3 className="web-start-heading">
            <Star size={13} /> {t('web.kept')}
          </h3>
          <ul className="web-sites">{kept.map((each) => site(each, true))}</ul>
        </section>
      )}
      <section className="web-start-section">
        <h3 className="web-start-heading">{t('web.suggested')}</h3>
        <ul className="web-sites">{SUGGESTED_SITES.map((each) => site(each, false))}</ul>
      </section>
    </div>
  )
}
