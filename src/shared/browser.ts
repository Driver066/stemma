/**
 * The built-in browser: web pages in tabs beside the notes, with an ad
 * blocker and Chrome extensions. Shared by the main process, which owns the
 * browser's session, and the page, which draws the tabs.
 */

/**
 * The session that the browser's pages use: their cookies, cache and
 * extensions, kept apart from the app's own page.
 */
export const BROWSER_PARTITION = 'persist:stemma-browser'

/** The search engines that the address bar can search with. */
export const SEARCH_ENGINES = ['google', 'bing', 'duckduckgo', 'baidu'] as const
export type SearchEngine = (typeof SEARCH_ENGINES)[number]

export const SEARCH_ENGINE_NAMES: Record<SearchEngine, string> = {
  google: 'Google',
  bing: 'Bing',
  duckduckgo: 'DuckDuckGo',
  baidu: '百度'
}

const SEARCH_URLS: Record<SearchEngine, string> = {
  google: 'https://www.google.com/search?q=',
  bing: 'https://www.bing.com/search?q=',
  duckduckgo: 'https://duckduckgo.com/?q=',
  baidu: 'https://www.baidu.com/s?wd='
}

const HOME_PAGES: Record<SearchEngine, string> = {
  google: 'https://www.google.com/',
  bing: 'https://www.bing.com/',
  duckduckgo: 'https://duckduckgo.com/',
  baidu: 'https://www.baidu.com/'
}

/** The page a new tab opens: the home page from the settings, or the search engine's. */
export function homePage(home: string, engine: SearchEngine): string {
  return home.trim() === '' ? HOME_PAGES[engine] : toAddress(home, engine)
}

/** The schemes that the browser's pages may be loaded from. */
const WEB_SCHEMES = /^(https?|file|chrome-extension):/i

/** Whether a tab may show this address. */
export function isBrowsable(url: string): boolean {
  return WEB_SCHEMES.test(url) || url === 'about:blank'
}

/**
 * The address that the text typed in the address bar leads to: the address
 * itself when it is one, such as `example.com/a` or `localhost:8888`, and a
 * search for the text otherwise.
 */
export function toAddress(input: string, engine: SearchEngine): string {
  const text = input.trim()
  if (text === '') return 'about:blank'
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) || /^about:/i.test(text)) return text
  if (!/\s/.test(text)) {
    // A host, with a port or a path, but no scheme: localhost, an IP address,
    // or a name with a dot in it.
    const host = text.split(/[/?#]/)[0]
    const hostName = host.replace(/:\d+$/, '')
    const local = /^localhost$/i.test(hostName) || /^\d{1,3}(\.\d{1,3}){3}$/.test(hostName) || /^\[[0-9a-f:]+\]$/i.test(hostName)
    if (local) return `http://${text}`
    if (/^[^\s.]+(\.[^\s.]+)+$/.test(hostName) && /^[a-z]{2,}$/i.test(hostName.split('.').pop() ?? '')) {
      return `https://${text}`
    }
  }
  return SEARCH_URLS[engine] + encodeURIComponent(text)
}

/**
 * Where to sign in to Google in the system browser, when Google has turned
 * the built-in browser away at `url`: its sign-in page, going on to the page
 * that asked for it. Null when `url` is not Google turning a browser away.
 */
export function googleSignInRejected(url: string): string | null {
  let page: URL
  try {
    page = new URL(url)
  } catch {
    return null
  }
  if (page.hostname !== 'accounts.google.com' || !/\/signin\/rejected\b/.test(page.pathname)) return null
  const next = page.searchParams.get('continue')
  const target = new URL('https://accounts.google.com/ServiceLogin')
  if (next && /^https:\/\//i.test(next)) target.searchParams.set('continue', next)
  return target.toString()
}

/**
 * The Chrome Web Store id of an extension, from the id itself or from the
 * address of its page in the store, or null if there is none.
 */
export function storeExtensionId(input: string): string | null {
  const ids = input.trim().match(/(?:^|[/=])([a-p]{32})(?=$|[/?#&])/)
  return ids ? ids[1] : null
}

/** An extension in the browser. */
export interface BrowserExtension {
  id: string
  name: string
  version: string
  description: string
  /** From the Chrome Web Store, which updates it, or loaded from a folder or file. */
  source: 'store' | 'unpacked'
  /** The address of its options page, if it has one. */
  optionsUrl: string | null
}

/** The button that an extension shows in the browser's toolbar. */
export interface BrowserAction {
  /** The extension's id. */
  id: string
  title: string
  /** The badge on the button, such as a count. */
  text: string
  color: string
  /** Changes when the icon changes, so that its picture is loaded again. */
  iconModified: number | null
}

/** What a press on an extension's toolbar button does. */
export interface BrowserActionPress {
  extensionId: string
  /** The id of the page's web contents in the tab the button is in. */
  tabId: number
  /** `click` opens the extension's popup; `contextmenu` its menu. */
  eventType: 'click' | 'contextmenu'
  /** Where the button is in the window, which the popup opens under. */
  anchorRect: { x: number; y: number; width: number; height: number }
}

/** How the ad blocker is doing. */
export type AdBlockStatus =
  | { state: 'off' }
  | { state: 'loading' }
  | { state: 'on' }
  | { state: 'failed'; message: string }

export interface BrowserApi {
  /** Gets the browser ready for a tab, such as by loading the ad blocker. Resolves when a tab may load its page. */
  prepare(): Promise<void>
  /**
   * Tells the main process that a tab's page lives in this web contents,
   * answering `request` when the tab was opened for an extension.
   */
  attach(webContentsId: number, request: string | null): Promise<void>
  /** The tab whose page is in this web contents came to the front. */
  select(webContentsId: number): void
  /**
   * Subscribes to requests to open an address in a new tab: a link in a
   * page that opens a new window, or a tab that an extension opens.
   */
  onOpen(listener: (url: string, request: string | null) => void): () => void
  /** Opens an address in the system's browser. */
  openExternal(url: string): Promise<void>
  /** Subscribes to an extension closing or bringing to the front the tab whose page is in this web contents. */
  onClose(listener: (webContentsId: number) => void): () => void
  onFocus(listener: (webContentsId: number) => void): () => void
  /** Subscribes to whether each tab can go back and forward. */
  onHistory(listener: (webContentsId: number, canGoBack: boolean, canGoForward: boolean) => void): () => void
  /** Goes back or forward in a tab's history. */
  navigate(webContentsId: number, direction: 'back' | 'forward'): void
  /** Subscribes to browser keys, such as Cmd+L, pressed while a page has the keyboard. */
  onKey(listener: (webContentsId: number, key: BrowserKey) => void): () => void
  /** How many requests the ad blocker stopped in each tab, by web contents id. */
  onBlocked(listener: (webContentsId: number, count: number) => void): () => void
  adBlock(): Promise<AdBlockStatus>
  onAdBlockChange(listener: (status: AdBlockStatus) => void): () => void
  /** Deletes the browser's cookies, cache and site data. */
  clearData(): Promise<void>
  /**
   * Downloads what a page links to, such as its pictures, in the browser's
   * session, so that a picture behind a sign-in comes too. An entry is null
   * for what could not be had.
   */
  fetchResources(urls: string[], referrer: string): Promise<(FetchedResource | null)[]>
  /** Subscribes to asks, from a page's menu, to clip the page of a tab into a note. */
  onClip(listener: (webContentsId: number) => void): () => void
  /** Subscribes to asks, from a page's menu, to recognize the math in a picture of the page. */
  onRecognizePicture(listener: (webContentsId: number, data: Uint8Array, type: string) => void): () => void
  extensions: {
    list(): Promise<BrowserExtension[]>
    /** Installs an extension from the Chrome Web Store by its id or the address of its page there. */
    installFromStore(idOrUrl: string): Promise<BrowserExtension>
    /**
     * Asks for an unpacked extension's folder, or a .zip or .crx file, and
     * loads it. Null if none was chosen.
     */
    installFromDisk(kind: 'folder' | 'file'): Promise<BrowserExtension | null>
    remove(id: string): Promise<void>
    onChange(listener: (extensions: BrowserExtension[]) => void): () => void
    /** The toolbar buttons of the extensions, for the tab whose page is in this web contents. */
    actions(webContentsId: number): Promise<BrowserAction[]>
    press(press: BrowserActionPress): Promise<void>
    onActionsChange(listener: () => void): () => void
  }
}

export const BROWSER_IPC = {
  prepare: 'browser:prepare',
  attach: 'browser:attach',
  select: 'browser:select',
  open: 'browser:open',
  openExternal: 'browser:open-external',
  blocked: 'browser:blocked',
  adBlock: 'browser:ad-block',
  adBlockChanged: 'browser:ad-block-changed',
  clearData: 'browser:clear-data',
  extensionsList: 'browser:extensions-list',
  extensionsInstallStore: 'browser:extensions-install-store',
  extensionsInstallDisk: 'browser:extensions-install-disk',
  extensionsRemove: 'browser:extensions-remove',
  extensionsChanged: 'browser:extensions-changed',
  history: 'browser:history',
  navigate: 'browser:navigate',
  close: 'browser:close',
  focus: 'browser:focus',
  key: 'browser:key',
  fetchResources: 'browser:fetch-resources',
  clip: 'browser:clip',
  recognizePicture: 'browser:recognize-picture'
} as const

/** Something a page links to, as downloaded. */
export interface FetchedResource {
  url: string
  /** Its MIME type. */
  type: string
  data: Uint8Array
}

/** Navigation keys and editing commands sent to the tab that owns a browser page. */
export type BrowserEdit = 'cut' | 'copy' | 'paste' | 'undo' | 'redo' | 'selectAll'
export type BrowserKey = BrowserEdit | 'title-menu' | 'location' | 'reload' | 'back' | 'forward' | 'find' | 'zoom-in' | 'zoom-out' | 'zoom-reset'

/**
 * The channel and the names by which electron-chrome-extensions answers
 * the app's page about the extensions' toolbar buttons.
 */
export const EXTENSION_ACTION_IPC = {
  channel: 'crx-msg-remote',
  getState: 'browserAction.getState',
  activate: 'browserAction.activate',
  addObserver: 'browserAction.addObserver',
  removeObserver: 'browserAction.removeObserver',
  update: 'browserAction.update'
} as const
