import { browserCommands, browserMenu } from '../pageCommands'
import { recordEvent, recordKey } from '../exercises/facts'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Contrast, Ellipsis, RotateCw, Scissors, Shield, X } from 'lucide-react'
import type { IDockviewPanelProps } from 'dockview-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { ContextMenuItem } from '../../../shared/api'
import { BROWSER_PARTITION, googleSignInRejected, homePage, toAddress } from '../../../shared/browser'
import type { AdBlockStatus, BrowserAction, BrowserEdit, BrowserKey } from '../../../shared/browser'
import { t, useLocale } from '../i18n'
import { useSettings } from '../settings'
import { hostOf } from '../../../shared/webPanel'
import { keepWebSite, removeWebSite, webSites } from '../web/sideWeb'
import { openSettingsPage } from '../browser/tabs'
import './browser.css'
import { browserSteps } from '../navigation/navigate'
import { clipPage, registerClipTab, usedClipTab } from '../browser/clip'
import type { ClipTab } from '../browser/clip'
import { recognizeFormula } from '../formulaOcr/request'

/**
 * The built-in browser: an address bar with back, forward and reload, the
 * ad blocker's count, the extensions' buttons, and the page in a
 * `<webview>`, which keeps the page in a process of its own. It is a tab of
 * the tab area (BrowserPanel) or the web panel of a side bar (WebPanel).
 */


/** The browser's keys, by the shortcut of `shared/shortcuts.ts` they are, for the exercises. */
const KEY_SHORTCUTS: Partial<Record<BrowserKey, string>> = {
  location: 'browser-address',
  reload: 'browser-reload',
  find: 'browser-find',
  back: 'browser-back',
  forward: 'browser-forward'
}

function countKey(key: BrowserKey): void {
  const id = KEY_SHORTCUTS[key]
  if (id) recordKey(id)
}

export interface BrowserParams {
  url: string
  /** Set when an extension opened the tab and waits for its page. */
  request?: string
}

/** What a browser needs from the place that holds it. */
export interface BrowserViewProps {
  /** The address the page starts at. */
  url: string
  /** Set when an extension opened the page and waits for it. */
  request?: string
  /** The side bar opens kept pages in a fresh view and has its own start page. */
  webPanel?: { open(url: string): void; goStart(): void }
  /** Whether the page is the one in front, for the menu's Clip Page and for extensions. */
  isActive(): boolean
  /** Calls back when the page comes to the front; returns a function that stops. */
  onActiveChange(listener: (active: boolean) => void): () => void
  /** The page went to an address. */
  onUrl(url: string): void
  /** The page's title, or its host while it has none. */
  onTitle(title: string): void
  /** The page asked to be closed. */
  onClose(): void
  /** An extension asked for the page to come to the front. */
  onFocusRequest(): void
  /** The page started or stopped playing sound. */
  onPlaying?(playing: boolean): void
  /** The tab whose back and forward of the app go to this page, if any. */
  tabId?: string
}

/** The parts of Electron's `<webview>` element that the tab uses. */
interface WebviewElement extends HTMLElement, Record<BrowserEdit, () => void> {
  src: string
  getURL(): string
  getTitle(): string
  getWebContentsId(): number
  loadURL(url: string): Promise<void>
  reload(): void
  stop(): void
  isLoading(): boolean
  getZoomLevel(): number
  setZoomLevel(level: number): void
  findInPage(text: string, options?: { forward?: boolean; findNext?: boolean }): number
  stopFindInPage(action: 'clearSelection' | 'keepSelection' | 'activateSelection'): void
  openDevTools(): void
  executeJavaScript(code: string): Promise<unknown>
  isAudioMuted(): boolean
  setAudioMuted(muted: boolean): void
}

interface LoadFailure {
  url: string
  description: string
}

/** The name shown in the tab while a page has no title. */
function shortName(url: string): string {
  try {
    const parsed = new URL(url)
    return parsed.hostname || url
  } catch {
    return url
  }
}

/** The address of an extension's toolbar icon, served by the main process. */
function actionIcon(action: BrowserAction, tabId: number): string {
  const query = new URLSearchParams({ tabId: String(tabId), partition: BROWSER_PARTITION })
  if (action.iconModified !== null) query.set('t', String(action.iconModified))
  return `crx://extension-icon/${action.id}/32/2?${query.toString()}`
}

function useAdBlock(): AdBlockStatus {
  const [status, setStatus] = useState<AdBlockStatus>({ state: 'off' })
  useEffect(() => {
    // A change that arrives first is newer than the answer to the question.
    let changed = false
    void window.stemma.browser.adBlock().then((status) => {
      if (!changed) setStatus(status)
    })
    return window.stemma.browser.onAdBlockChange((status) => {
      changed = true
      setStatus(status)
    })
  }, [])
  return status
}

/** A tab of the tab area that holds the browser. */
export function BrowserPanel({ api, params }: IDockviewPanelProps<BrowserParams>) {
  const props: BrowserViewProps = {
    url: params.url,
    request: params.request,
    tabId: api.id,
    isActive: () => api.isActive,
    onActiveChange: (listener) => {
      const subscription = api.onDidActiveChange(({ isActive }) => listener(isActive))
      return () => subscription.dispose()
    },
    onUrl: (url) => {
      api.updateParameters({ url })
      if (!api.title || api.title === 'browser') api.setTitle(shortName(url))
    },
    onTitle: (title) => api.setTitle(title),
    onClose: () => api.close(),
    onFocusRequest: () => api.setActive()
  }
  useEffect(() => {
    if (params.url && (!api.title || api.title === 'browser')) api.setTitle(shortName(params.url))
    // Only the first address names the tab: later ones name it by their titles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return <BrowserView {...props} />
}

export function BrowserView(props: BrowserViewProps) {
  useLocale()
  const settings = useSettings()
  // The callbacks of the latest render, for listeners that are set once.
  const host = useRef(props)
  host.current = props
  const { webPanel, request } = props
  const compact = !!webPanel
  const webviewRef = useRef<WebviewElement | null>(null)
  const addressRef = useRef<HTMLInputElement | null>(null)
  const findRef = useRef<HTMLInputElement | null>(null)
  // The page loads its first address once; later ones go through loadURL.
  const [initialUrl, setInitialUrl] = useState(
    () => props.url || homePage(settings.browserHomePage, settings.browserSearchEngine)
  )
  const [url, setUrl] = useState(initialUrl)
  const [address, setAddress] = useState(initialUrl)
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [canGoBack, setCanGoBack] = useState(false)
  const [canGoForward, setCanGoForward] = useState(false)
  const [contentsId, setContentsId] = useState<number | null>(null)
  const [blocked, setBlocked] = useState(0)
  const [actions, setActions] = useState<BrowserAction[]>([])
  const [failure, setFailure] = useState<LoadFailure | null>(null)
  const [inverted, setInverted] = useState(false)
  const [finding, setFinding] = useState(false)
  const [findText, setFindText] = useState('')
  const [matches, setMatches] = useState<{ active: number; total: number } | null>(null)
  /** While the page is being clipped into a note. */
  const [clipping, setClipping] = useState(false)
  const [title, setTitle] = useState('')
  const adBlock = useAdBlock()
  // The page waits until the ad blocker is ready, so that its first load is blocked too.
  const [prepared, setPrepared] = useState(false)
  useEffect(() => {
    let current = true
    void window.stemma.browser.prepare().finally(() => {
      if (current) setPrepared(true)
    })
    return () => {
      current = false
    }
  }, [])

  const engine = settings.browserSearchEngine
  const navigate = useCallback(
    (text: string): void => {
      const target = toAddress(text, engine)
      setFailure(null)
      setUrl(target)
      setAddress(target)
      const view = webviewRef.current
      // Before the page is there, it starts at the new address instead.
      if (view) void view.loadURL(target).catch(() => undefined)
      else setInitialUrl(target)
    },
    [engine]
  )

  // The page's events: where it is, its title, and whether it is loading.
  useEffect(() => {
    const view = webviewRef.current
    if (!view || !prepared) return
    const onNavigate = (event: Event): void => {
      const { url: next, isMainFrame } = event as Event & { url: string; isMainFrame?: boolean }
      if (isMainFrame === false) return
      if (/^https?:/.test(next)) recordEvent('browser-page')
      setUrl(next)
      host.current.onUrl(next)
    }
    const onTitle = (event: Event): void => {
      const { title } = event as Event & { title: string }
      setTitle(title)
      host.current.onTitle(title || shortName(view.getURL()))
    }
    const onStart = (): void => {
      setLoading(true)
      setFailure(null)
    }
    const onStop = (): void => {
      setLoading(false)
      if (!view.getTitle()) host.current.onTitle(shortName(view.getURL()))
    }
    const onFail = (event: Event): void => {
      const failed = event as Event & {
        errorCode: number
        errorDescription: string
        validatedURL: string
        isMainFrame: boolean
      }
      // -3 is a load that was replaced by another, which is not a failure.
      if (!failed.isMainFrame || failed.errorCode === -3) return
      setFailure({ url: failed.validatedURL, description: failed.errorDescription })
    }
    let attached = false
    const onAttach = (): void => {
      if (attached) return
      let id: number
      try {
        id = view.getWebContentsId()
      } catch (error) {
        console.error('The page of the tab is not there yet:', error)
        return
      }
      attached = true
      setContentsId(id)
      void window.stemma.browser.attach(id, request ?? null).finally(() => {
        if (request) host.current.onUrl(view.getURL() || initialUrl)
      })
    }
    const onSound = (playing: boolean) => (): void => host.current.onPlaying?.(playing)
    const onPlay = onSound(true)
    const onPause = onSound(false)
    const onFound = (event: Event): void => {
      const { result } = event as Event & { result: { activeMatchOrdinal: number; matches: number; finalUpdate: boolean } }
      setMatches({ active: result.activeMatchOrdinal, total: result.matches })
    }
    view.addEventListener('did-navigate', onNavigate)
    view.addEventListener('did-navigate-in-page', onNavigate)
    view.addEventListener('page-title-updated', onTitle)
    view.addEventListener('did-start-loading', onStart)
    view.addEventListener('did-stop-loading', onStop)
    view.addEventListener('did-fail-load', onFail)
    view.addEventListener('did-attach', onAttach)
    view.addEventListener('dom-ready', onAttach)
    view.addEventListener('found-in-page', onFound)
    view.addEventListener('media-started-playing', onPlay)
    view.addEventListener('media-paused', onPause)
    view.addEventListener('destroyed', onPause)
    return () => {
      view.removeEventListener('did-navigate', onNavigate)
      view.removeEventListener('did-navigate-in-page', onNavigate)
      view.removeEventListener('page-title-updated', onTitle)
      view.removeEventListener('did-start-loading', onStart)
      view.removeEventListener('did-stop-loading', onStop)
      view.removeEventListener('did-fail-load', onFail)
      view.removeEventListener('did-attach', onAttach)
      view.removeEventListener('dom-ready', onAttach)
      view.removeEventListener('found-in-page', onFound)
      view.removeEventListener('media-started-playing', onPlay)
      view.removeEventListener('media-paused', onPause)
      view.removeEventListener('destroyed', onPause)
    }
    // The listeners are set once, for the life of the element.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prepared])

  // The address bar shows where the page is, unless it is being typed in.
  useEffect(() => {
    if (!editing) setAddress(url)
  }, [url, editing])

  useEffect(() => {
    if (!props.url) host.current.onUrl(initialUrl)
  }, [props.url, initialUrl])

  // Extensions learn which tab is in front.
  useEffect(() => {
    if (contentsId === null) return
    if (host.current.isActive()) window.stemma.browser.select(contentsId)
    return host.current.onActiveChange((active) => {
      if (active) window.stemma.browser.select(contentsId)
    })
  }, [contentsId])

  // The ad blocker's count, the extensions' buttons, and what extensions ask of the tab.
  useEffect(() => {
    if (contentsId === null) return
    const refresh = (): void => {
      void window.stemma.browser.extensions.actions(contentsId).then(setActions, () => setActions([]))
    }
    refresh()
    const stops = [
      window.stemma.browser.onBlocked((id, count) => {
        if (id === contentsId) setBlocked(count)
      }),
      window.stemma.browser.extensions.onActionsChange(refresh),
      window.stemma.browser.extensions.onChange(refresh),
      window.stemma.browser.onClose((id) => {
        if (id === contentsId) host.current.onClose()
      }),
      window.stemma.browser.onFocus((id) => {
        if (id === contentsId) host.current.onFocusRequest()
      }),
      window.stemma.browser.onHistory((id, back, forward) => {
        if (id !== contentsId) return
        setCanGoBack(back)
        setCanGoForward(forward)
      })
    ]
    return () => {
      for (const stop of stops) stop()
    }
  }, [contentsId])

  const clip = useCallback((): void => {
    const view = webviewRef.current
    if (!view || clipping) return
    setClipping(true)
    void clipPage(view).finally(() => setClipping(false))
  }, [clipping])
  const clipRef = useRef(clip)
  clipRef.current = clip

  useEffect(() => browserCommands.subscribe(({ tabId, action }) => {
    const view = webviewRef.current
    if (!view || tabId !== host.current.tabId || contentsId === null) return
    if (action === 'reload') view.reload()
    else if (action === 'mute') view.setAudioMuted(!view.isAudioMuted())
    else clipRef.current()
  }), [contentsId])

  // The menu's Clip Page, while this tab is in front.
  const clipTab = useRef<ClipTab>({ inFront: () => host.current.isActive(), clip: () => clipRef.current() }).current
  useEffect(() => registerClipTab(clipTab), [clipTab])
  const used = (): void => usedClipTab(clipTab)

  // The page's own menu asks to clip it, or to read the math in one of its pictures.
  useEffect(() => {
    if (contentsId === null) return
    const stops = [
      window.stemma.browser.onClip((id) => {
        if (id === contentsId) clipRef.current()
      }),
      window.stemma.browser.onRecognizePicture((id, data, type) => {
        if (id === contentsId) recognizeFormula({ kind: 'picture', data, type })
      })
    ]
    return () => {
      for (const stop of stops) stop()
    }
  }, [contentsId])

  const runKey = useCallback(
    (key: BrowserKey): void => {
      const view = webviewRef.current
      if (!view) return
      switch (key) {
        case 'title-menu':
          browserMenu.publish(view)
          break
        case 'undo':
        case 'redo':
        case 'cut':
        case 'copy':
        case 'paste':
        case 'selectAll':
          // A click in the host can blur the guest frame even while its
          // WebContents still reports focus. Restore it before editing.
          view.focus()
          view[key]()
          break
        case 'location':
          addressRef.current?.focus()
          addressRef.current?.select()
          break
        case 'reload':
          view.reload()
          break
        case 'back':
        case 'forward':
          window.stemma.browser.navigate(view.getWebContentsId(), key)
          break
        case 'find':
          setFinding(true)
          requestAnimationFrame(() => {
            findRef.current?.focus()
            findRef.current?.select()
          })
          break
        case 'zoom-in':
          view.setZoomLevel(Math.min(5, view.getZoomLevel() + 0.5))
          break
        case 'zoom-out':
          view.setZoomLevel(Math.max(-5, view.getZoomLevel() - 0.5))
          break
        case 'zoom-reset':
          view.setZoomLevel(0)
          break
      }
    },
    []
  )

  // Keys pressed while the page has the keyboard arrive from the main process.
  useEffect(() => {
    if (contentsId === null) return
    return window.stemma.browser.onKey((id, key) => {
      if (id !== contentsId) return
      countKey(key)
      runKey(key)
    })
  }, [contentsId, runKey])

  // The app's back and forward, while this tab is in front.
  useEffect(
    () =>
      browserSteps.subscribe(({ tabId, direction }) => {
        if (tabId === host.current.tabId) runKey(direction)
      }),
    [runKey]
  )

  /** The same keys while the tab's own bar has the keyboard. */
  const onKeyDown = (event: ReactKeyboardEvent): void => {
    const mod = window.stemma.platform === 'darwin' ? event.metaKey : event.ctrlKey
    if (!mod || event.altKey) return
    const keys: Record<string, BrowserKey> = { l: 'location', r: 'reload', f: 'find', '[': 'back', ']': 'forward' }
    const key = keys[event.key.toLowerCase()]
    if (!key) return
    event.preventDefault()
    countKey(key)
    runKey(key)
  }

  const find = (forward: boolean, next: boolean): void => {
    const view = webviewRef.current
    if (!view) return
    if (findText === '') {
      view.stopFindInPage('clearSelection')
      setMatches(null)
      return
    }
    view.findInPage(findText, { forward, findNext: next })
  }

  const closeFind = (): void => {
    webviewRef.current?.stopFindInPage('keepSelection')
    setFinding(false)
    setMatches(null)
  }

  const toggleInversion = (): void => {
    if (!inverted) recordEvent('browser-invert')
    setInverted(!inverted)
  }

  const showMenu = async (): Promise<void> => {
    const view = webviewRef.current
    if (!view) return
    // Keep the page and the submenu entries as they were when the menu opened.
    const kept = webSites()
    const isKept = kept.some((site) => site.url === url)
    const pageTitle = view.getTitle() || title || hostOf(url)
    const items: ContextMenuItem[] = []
    if (/^https?:\/\//i.test(url)) {
      items.push({ id: 'web:keep', label: t(isKept ? 'web.unkeep' : 'web.keep') })
    }
    if (webPanel) items.push({ id: 'web:start', label: t('web.startPage') })
    if (kept.length > 0) {
      items.push({
        label: t('web.kept'),
        items: kept.map((site, index) => ({ id: `web:site:${index}`, label: site.title }))
      })
    }
    if (items.length > 0) items.push({ type: 'separator' })
    const choice = await window.stemma.showContextMenu([
      ...items,
      { id: 'external', label: t('browser.openInSystemBrowser') },
      { id: 'copy', label: t('browser.copyAddress') },
      { id: 'clip', label: t('browser.clipPage') },
      { id: 'mute', label: t('browser.mute'), checked: view.isAudioMuted() },
      { type: 'separator' },
      { id: 'invert', label: t('browser.darkMode'), checked: inverted },
      { id: 'find', label: t('browser.find') },
      { id: 'zoom-in', label: t('menu.zoomIn') },
      { id: 'zoom-out', label: t('menu.zoomOut') },
      { id: 'zoom-reset', label: t('menu.actualSize') },
      { type: 'separator' },
      { id: 'devtools', label: t('browser.devTools') },
      { id: 'settings', label: t('browser.settings') }
    ])
    if (choice?.startsWith('web:site:')) {
      const site = kept[Number(choice.slice('web:site:'.length))]
      if (site) {
        if (webPanel) webPanel.open(site.url)
        else navigate(site.url)
      }
      return
    }
    switch (choice) {
      case 'web:keep':
        if (isKept) removeWebSite(url)
        else {
          keepWebSite({ title: pageTitle, url })
          recordEvent('web:keep')
        }
        break
      case 'web:start':
        webPanel?.goStart()
        break
      case 'external':
        void window.stemma.browser.openExternal(url)
        break
      case 'copy':
        void navigator.clipboard.writeText(url)
        break
      case 'clip':
        clip()
        break
      case 'mute':
        view.setAudioMuted(!view.isAudioMuted())
        break
      case 'invert':
        toggleInversion()
        break
      case 'find':
      case 'zoom-in':
      case 'zoom-out':
      case 'zoom-reset':
        runKey(choice)
        break
      case 'devtools':
        view.openDevTools()
        break
      case 'settings':
        openSettingsPage('browser')
        break
    }
  }

  // Google sometimes turns the built-in browser away from its sign-in page.
  const googleRejected = googleSignInRejected(url)

  const blockedTitle =
    adBlock.state === 'on'
      ? t('browser.adBlock.on', { count: String(blocked) })
      : adBlock.state === 'loading'
        ? t('browser.adBlock.loading')
        : adBlock.state === 'failed'
          ? t('browser.adBlock.failed', { message: adBlock.message })
          : t('browser.adBlock.off')

  return (
    <div className="browser-panel" data-url={url} data-loading={loading || undefined} data-compact={compact || undefined} onKeyDown={onKeyDown} onFocusCapture={used} onPointerDownCapture={used}>
      <div className="browser-toolbar">
        <button
          type="button"
          className="browser-button"
          aria-label={t('browser.back')}
          title={t('browser.back')}
          disabled={!canGoBack}
          onClick={() => runKey('back')}
        >
          <ChevronLeft />
        </button>
        <button
          type="button"
          className="browser-button"
          aria-label={t('browser.forward')}
          title={t('browser.forward')}
          disabled={!canGoForward}
          onClick={() => runKey('forward')}
        >
          <ChevronRight />
        </button>
        {loading ? (
          <button
            type="button"
            className="browser-button"
            aria-label={t('browser.stop')}
            title={t('browser.stop')}
            onClick={() => webviewRef.current?.stop()}
          >
            <X />
          </button>
        ) : (
          <button
            type="button"
            className="browser-button"
            aria-label={t('browser.reload')}
            title={t('browser.reload')}
            onClick={() => webviewRef.current?.reload()}
          >
            <RotateCw />
          </button>
        )}
        <form
          className="browser-address-form"
          onSubmit={(event) => {
            event.preventDefault()
            setEditing(false)
            if (address.trim()) recordEvent('browser-address')
            navigate(address)
            addressRef.current?.blur()
          }}
        >
          <input
            ref={addressRef}
            className="browser-address"
            aria-label={t('browser.address')}
            placeholder={t('browser.addressPlaceholder')}
            value={address}
            spellCheck={false}
            onChange={(event) => {
              setEditing(true)
              setAddress(event.target.value)
            }}
            onFocus={(event) => event.target.select()}
            onBlur={() => setEditing(false)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setEditing(false)
                setAddress(url)
                event.currentTarget.blur()
              }
            }}
          />
        </form>
        <button
          type="button"
          className="browser-button browser-clip"
          aria-label={t('browser.clip')}
          title={clipping ? t('browser.clipping') : t('browser.clip.hint')}
          disabled={clipping || !prepared}
          onClick={clip}
        >
          <Scissors />
        </button>
        {!compact && (
          <button
            type="button"
            className="browser-button"
            aria-pressed={inverted}
            aria-label={t('browser.darkMode')}
            title={t('browser.darkMode.hint')}
            onClick={toggleInversion}
          >
            <Contrast />
          </button>
        )}
        {!compact && <button
          type="button"
          className="browser-shield"
          data-state={adBlock.state}
          title={blockedTitle}
          aria-label={blockedTitle}
          onClick={() => openSettingsPage('browser')}
        >
          <Shield />
          {adBlock.state === 'on' && blocked > 0 && <span className="browser-shield-count">{blocked}</span>}
        </button>}
        {contentsId !== null &&
          actions.map((action) => (
            <button
              key={action.id}
              type="button"
              className="browser-action"
              title={action.title}
              aria-label={action.title}
              data-extension={action.id}
              onClick={(event) => pressAction(event.currentTarget, action, contentsId, 'click')}
              onContextMenu={(event) => {
                event.preventDefault()
                pressAction(event.currentTarget, action, contentsId, 'contextmenu')
              }}
            >
              <img src={actionIcon(action, contentsId)} alt="" width="16" height="16" draggable={false} />
              {action.text && (
                <span className="browser-action-badge" style={{ background: action.color }}>
                  {action.text}
                </span>
              )}
            </button>
          ))}
        <button
          type="button"
          className="browser-button"
          aria-label={t('browser.more')}
          title={t('browser.more')}
          onClick={() => void showMenu()}
        >
          <Ellipsis />
        </button>
      </div>
      {googleRejected && (
        <div className="browser-notice" role="status">
          <span className="browser-notice-text">{t('browser.googleRejected')}</span>
          <button type="button" className="settings-button" onClick={() => void window.stemma.browser.openExternal(googleRejected)}>
            {t('browser.googleRejectedAction')}
          </button>
        </div>
      )}
      {finding && (
        <div className="browser-find">
          <input
            ref={findRef}
            className="browser-find-input"
            aria-label={t('browser.find')}
            placeholder={t('browser.find')}
            value={findText}
            onChange={(event) => {
              setFindText(event.target.value)
              const view = webviewRef.current
              if (!view) return
              if (event.target.value === '') {
                view.stopFindInPage('clearSelection')
                setMatches(null)
              } else {
                view.findInPage(event.target.value)
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                find(!event.shiftKey, true)
              } else if (event.key === 'Escape') {
                event.preventDefault()
                closeFind()
              }
            }}
          />
          <span className="browser-find-count">
            {matches && findText ? t('browser.findCount', { active: String(matches.active), total: String(matches.total) }) : ''}
          </span>
          <button type="button" className="browser-button" aria-label={t('browser.findPrevious')} onClick={() => find(false, true)}>
            <ChevronUp />
          </button>
          <button type="button" className="browser-button" aria-label={t('browser.findNext')} onClick={() => find(true, true)}>
            <ChevronDown />
          </button>
          <button type="button" className="browser-button" aria-label={t('browser.findClose')} onClick={closeFind}>
            <X />
          </button>
        </div>
      )}
      <div className="browser-page">
        {prepared && (
          <webview
            ref={(element: HTMLElement | null) => {
              webviewRef.current = element as WebviewElement | null
            }}
            className="browser-webview"
            data-invert={inverted}
            src={initialUrl}
            partition={BROWSER_PARTITION}
            // New windows reach the main process, which opens tabs for them
            // instead. React sets the attribute only from a string.
            {...({ allowpopups: 'true' } as object)}
          />
        )}
        {failure && (
          <div className="browser-failure" role="alert">
            <p className="browser-failure-title">{t('browser.loadFailed')}</p>
            <p className="muted">
              {failure.url}
              <br />
              {failure.description}
            </p>
            <button type="button" className="settings-button" onClick={() => navigate(failure.url || url)}>
              {t('browser.tryAgain')}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/** Opens an extension's popup or menu under its button. */
function pressAction(button: HTMLElement, action: BrowserAction, tabId: number, eventType: 'click' | 'contextmenu'): void {
  const rect = button.getBoundingClientRect()
  void window.stemma.browser.extensions
    .press({
      extensionId: action.id,
      tabId,
      eventType,
      anchorRect: { x: rect.left, y: rect.top, width: rect.width, height: rect.height }
    })
    .catch(() => undefined)
}
