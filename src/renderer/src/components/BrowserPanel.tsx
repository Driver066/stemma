import type { IDockviewPanelProps } from 'dockview-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { BROWSER_PARTITION, googleSignInRejected, homePage, toAddress } from '../../../shared/browser'
import type { AdBlockStatus, BrowserAction, BrowserKey } from '../../../shared/browser'
import { t, useLocale } from '../i18n'
import { useSettings } from '../settings'
import { openSettingsPage } from '../browser/tabs'
import './browser.css'
import { browserSteps } from '../navigation/navigate'

/**
 * A tab of the built-in browser: an address bar with back, forward and
 * reload, the ad blocker's count, the extensions' buttons, and the page in
 * a `<webview>`, which keeps the page in a process of its own.
 */

export interface BrowserParams {
  url: string
  /** Set when an extension opened the tab and waits for its page. */
  request?: string
}

type BrowserProps = IDockviewPanelProps<BrowserParams>

/** The parts of Electron's `<webview>` element that the tab uses. */
interface WebviewElement extends HTMLElement {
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

export function BrowserPanel({ api, params }: BrowserProps) {
  useLocale()
  const settings = useSettings()
  const webviewRef = useRef<WebviewElement | null>(null)
  const addressRef = useRef<HTMLInputElement | null>(null)
  const findRef = useRef<HTMLInputElement | null>(null)
  // The page loads its first address once; later ones go through loadURL.
  const [initialUrl, setInitialUrl] = useState(
    () => params.url || homePage(settings.browserHomePage, settings.browserSearchEngine)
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
  const [finding, setFinding] = useState(false)
  const [findText, setFindText] = useState('')
  const [matches, setMatches] = useState<{ active: number; total: number } | null>(null)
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
      setUrl(next)
      api.updateParameters({ url: next })
    }
    const onTitle = (event: Event): void => {
      const { title } = event as Event & { title: string }
      api.setTitle(title || shortName(view.getURL()))
    }
    const onStart = (): void => {
      setLoading(true)
      setFailure(null)
    }
    const onStop = (): void => {
      setLoading(false)
      if (!view.getTitle()) api.setTitle(shortName(view.getURL()))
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
      void window.stemma.browser.attach(id, params.request ?? null).finally(() => {
        if (params.request) api.updateParameters({ url: view.getURL() || initialUrl })
      })
    }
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
    }
    // The listeners are set once, for the life of the element.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prepared])

  // The address bar shows where the page is, unless it is being typed in.
  useEffect(() => {
    if (!editing) setAddress(url)
  }, [url, editing])

  useEffect(() => {
    if (!params.url) api.updateParameters({ url: initialUrl })
    if (!api.title || api.title === 'browser') api.setTitle(shortName(initialUrl))
  }, [api, params.url, initialUrl])

  // Extensions learn which tab is in front.
  useEffect(() => {
    if (contentsId === null) return
    if (api.isActive) window.stemma.browser.select(contentsId)
    const subscription = api.onDidActiveChange(({ isActive }) => {
      if (isActive) window.stemma.browser.select(contentsId)
    })
    return () => subscription.dispose()
  }, [api, contentsId])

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
        if (id === contentsId) api.close()
      }),
      window.stemma.browser.onFocus((id) => {
        if (id === contentsId) api.setActive()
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
  }, [api, contentsId])

  const runKey = useCallback(
    (key: BrowserKey): void => {
      const view = webviewRef.current
      if (!view) return
      switch (key) {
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
      if (id === contentsId) runKey(key)
    })
  }, [contentsId, runKey])

  // The app's back and forward, while this tab is in front.
  useEffect(
    () =>
      browserSteps.subscribe(({ tabId, direction }) => {
        if (tabId === api.id) runKey(direction)
      }),
    [api, runKey]
  )

  /** The same keys while the tab's own bar has the keyboard. */
  const onKeyDown = (event: ReactKeyboardEvent): void => {
    const mod = window.stemma.platform === 'darwin' ? event.metaKey : event.ctrlKey
    if (!mod || event.altKey) return
    const keys: Record<string, BrowserKey> = { l: 'location', r: 'reload', f: 'find', '[': 'back', ']': 'forward' }
    const key = keys[event.key.toLowerCase()]
    if (!key) return
    event.preventDefault()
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

  const showMenu = async (): Promise<void> => {
    const view = webviewRef.current
    if (!view) return
    const choice = await window.stemma.showContextMenu([
      { id: 'external', label: t('browser.openInSystemBrowser') },
      { id: 'copy', label: t('browser.copyAddress') },
      { type: 'separator' },
      { id: 'find', label: t('browser.find') },
      { id: 'zoom-in', label: t('menu.zoomIn') },
      { id: 'zoom-out', label: t('menu.zoomOut') },
      { id: 'zoom-reset', label: t('menu.actualSize') },
      { type: 'separator' },
      { id: 'devtools', label: t('browser.devTools') },
      { id: 'settings', label: t('browser.settings') }
    ])
    switch (choice) {
      case 'external':
        void window.stemma.browser.openExternal(url)
        break
      case 'copy':
        void navigator.clipboard.writeText(url)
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
    <div className="browser-panel" data-url={url} data-loading={loading || undefined} onKeyDown={onKeyDown}>
      <div className="browser-toolbar">
        <button
          type="button"
          className="browser-button"
          aria-label={t('browser.back')}
          title={t('browser.back')}
          disabled={!canGoBack}
          onClick={() => runKey('back')}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M10 3.5L5.5 8l4.5 4.5" />
          </svg>
        </button>
        <button
          type="button"
          className="browser-button"
          aria-label={t('browser.forward')}
          title={t('browser.forward')}
          disabled={!canGoForward}
          onClick={() => runKey('forward')}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M6 3.5l4.5 4.5L6 12.5" />
          </svg>
        </button>
        {loading ? (
          <button
            type="button"
            className="browser-button"
            aria-label={t('browser.stop')}
            title={t('browser.stop')}
            onClick={() => webviewRef.current?.stop()}
          >
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
            </svg>
          </button>
        ) : (
          <button
            type="button"
            className="browser-button"
            aria-label={t('browser.reload')}
            title={t('browser.reload')}
            onClick={() => webviewRef.current?.reload()}
          >
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M12.5 8a4.5 4.5 0 1 1-1.3-3.2M12.5 3v2.5H10" />
            </svg>
          </button>
        )}
        <form
          className="browser-address-form"
          onSubmit={(event) => {
            event.preventDefault()
            setEditing(false)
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
          className="browser-shield"
          data-state={adBlock.state}
          title={blockedTitle}
          aria-label={blockedTitle}
          onClick={() => openSettingsPage('browser')}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M8 1.8l5 1.9v3.6c0 3.2-2.1 5.6-5 6.9-2.9-1.3-5-3.7-5-6.9V3.7z" />
          </svg>
          {adBlock.state === 'on' && blocked > 0 && <span className="browser-shield-count">{blocked}</span>}
        </button>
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
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <circle cx="3.5" cy="8" r="1.1" />
            <circle cx="8" cy="8" r="1.1" />
            <circle cx="12.5" cy="8" r="1.1" />
          </svg>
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
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M4 10l4-4 4 4" />
            </svg>
          </button>
          <button type="button" className="browser-button" aria-label={t('browser.findNext')} onClick={() => find(true, true)}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M4 6l4 4 4-4" />
            </svg>
          </button>
          <button type="button" className="browser-button" aria-label={t('browser.findClose')} onClick={closeFind}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
            </svg>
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
