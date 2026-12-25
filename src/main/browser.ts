import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, net, session, shell, webContents } from 'electron'
import type { MenuItemConstructorOptions, Session, WebContents } from 'electron'
import { TITLE_MENU_KEY } from '../shared/shortcuts'
import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import AdmZip from 'adm-zip'
import { ElectronBlocker } from '@ghostery/adblocker-electron'
import { ElectronChromeExtensions } from 'electron-chrome-extensions'
import { installChromeWebStore, installExtension, uninstallExtension } from 'electron-chrome-web-store'
import { BROWSER_IPC, BROWSER_PARTITION, homePage, isBrowsable, storeExtensionId } from '../shared/browser'
import type { AdBlockStatus, BrowserExtension, BrowserKey, FetchedResource } from '../shared/browser'
import type { Translate } from '../shared/i18n'
import type { Settings } from '../shared/settings'

/**
 * The built-in browser's side of the main process: the session its pages
 * share, the ad blocker, Chrome extensions, and the tabs' pages, which live
 * in `<webview>` elements of the app's page.
 */

export interface BrowserHost {
  /** The app's window in front, whose page shows new tabs. */
  window(): BrowserWindow | null
  settings(): Settings
  t(): Translate
}

let host: BrowserHost
let browserSession: Session
let extensions: ElectronChromeExtensions

/** The folder that installed extensions live in, each in a folder of its own. */
function extensionsFolder(): string {
  return path.join(app.getPath('userData'), 'browser-extensions')
}

/** Where extensions loaded from a folder or a file are copied to. */
function unpackedFolder(): string {
  return path.join(extensionsFolder(), '_unpacked')
}

/** Sends to the page of the window in front. */
function send(channel: string, ...args: unknown[]): void {
  const window = host.window()
  if (window && !window.webContents.isDestroyed()) window.webContents.send(channel, ...args)
}

/**
 * Sends to the app's page that shows the tab `contents`, which may be in
 * any window; to the window in front if the tab has no such page.
 */
function sendFor(contents: WebContents | null | undefined, channel: string, ...args: unknown[]): void {
  const page = contents && !contents.isDestroyed() ? contents.hostWebContents : null
  if (page && !page.isDestroyed()) page.send(channel, ...args)
  else send(channel, ...args)
}

/** Sends to the pages of every window, for what all their tabs share. */
function broadcast(channel: string, ...args: unknown[]): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.webContents.isDestroyed()) window.webContents.send(channel, ...args)
  }
}

/** The window whose page shows the tab `contents`, or else the one in front. */
function windowOf(contents: WebContents): BrowserWindow | null {
  const page = contents.hostWebContents
  return (page && !page.isDestroyed() ? BrowserWindow.fromWebContents(page) : null) ?? host.window()
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------

/** Tabs that an extension asked for, waiting for their page to attach. */
const waitingTabs = new Map<string, (contents: WebContents) => void>()

/**
 * True while the extensions are told which tab the page shows. The tab they
 * then call active is already in front, or was in front and has been left
 * since, so it is not brought forward again.
 */
let followingPage = false

function followPage(run: () => void): void {
  followingPage = true
  try {
    run()
  } finally {
    followingPage = false
  }
}

/** Asks the page for a new tab and waits until its page exists. */
function openTab(url: string): Promise<WebContents> {
  return new Promise((resolve, reject) => {
    const request = randomUUID()
    const timer = setTimeout(() => {
      waitingTabs.delete(request)
      reject(new Error('The tab did not open.'))
    }, 15000)
    waitingTabs.set(request, (contents) => {
      clearTimeout(timer)
      waitingTabs.delete(request)
      resolve(contents)
    })
    send(BROWSER_IPC.open, url, request)
  })
}

/** The page of a tab, given its web contents id, if it is one of the browser's. */
function tabContents(id: unknown): WebContents | null {
  if (typeof id !== 'number') return null
  const contents = webContents.fromId(id)
  return contents && !contents.isDestroyed() && contents.session === browserSession ? contents : null
}

/** The menu of a page in a tab: navigation, links, editing, and the extensions' items. */
function showPageMenu(contents: WebContents, params: Electron.ContextMenuParams): void {
  const t = host.t()
  const window = windowOf(contents)
  if (!window) return
  const template: MenuItemConstructorOptions[] = []
  const separate = (): void => {
    if (template.length > 0 && template[template.length - 1].type !== 'separator') template.push({ type: 'separator' })
  }
  if (params.linkURL) {
    const link = params.linkURL
    template.push(
      { label: t('browser.openLinkInNewTab'), click: () => sendFor(contents, BROWSER_IPC.open, link, null) },
      { label: t('browser.openInSystemBrowser'), click: () => void openExternal(link) },
      { label: t('browser.copyLink'), click: () => clipboard.writeText(link) }
    )
  }
  if (params.mediaType === 'image' && params.srcURL) {
    separate()
    const source = params.srcURL
    template.push(
      { label: t('browser.openImageInNewTab'), click: () => sendFor(contents, BROWSER_IPC.open, source, null) },
      { label: t('browser.copyImage'), click: () => contents.copyImageAt(params.x, params.y) },
      { label: t('browser.saveImage'), click: () => contents.downloadURL(source) },
      { label: t('browser.recognizeImage'), click: () => void recognizePicture(contents, source, contents.getURL()) }
    )
  }
  if (params.isEditable) {
    separate()
    template.push(
      { role: 'cut', label: t('menu.cut'), enabled: params.editFlags.canCut },
      { role: 'copy', label: t('menu.copy'), enabled: params.editFlags.canCopy },
      { role: 'paste', label: t('menu.paste'), enabled: params.editFlags.canPaste },
      { role: 'selectAll', label: t('menu.selectAll') }
    )
  } else if (params.selectionText.trim()) {
    separate()
    template.push({ role: 'copy', label: t('menu.copy') })
  }
  if (template.length === 0) {
    const history = contents.navigationHistory
    template.push(
      { label: t('browser.back'), enabled: history.canGoBack(), click: () => history.goBack() },
      { label: t('browser.forward'), enabled: history.canGoForward(), click: () => history.goForward() },
      { label: t('browser.reload'), click: () => contents.reload() }
    )
  }
  if (!params.isEditable && !params.linkURL && params.mediaType !== 'image') {
    separate()
    const selection = params.selectionText.trim() !== ''
    template.push({
      label: t(selection ? 'browser.clipSelection' : 'browser.clipPage'),
      click: () => sendFor(contents, BROWSER_IPC.clip, contents.id)
    })
  }
  const fromExtensions = extensions.getContextMenuItems(contents, params)
  if (fromExtensions.length > 0) {
    separate()
    for (const item of fromExtensions) template.push(item as unknown as MenuItemConstructorOptions)
  }
  separate()
  template.push({ label: t('browser.inspect'), click: () => contents.inspectElement(params.x, params.y) })
  Menu.buildFromTemplate(template).popup({ window })
}

/** The most that one download for a clipped page may be. */
const MAX_RESOURCE_BYTES = 25 * 1024 * 1024

/** The body of `response`, or null once it is longer than `limit`: read bit by bit, so that a long one is never held whole. */
async function readAtMost(response: Response, limit: number): Promise<Uint8Array | null> {
  if (!response.body) return new Uint8Array(await response.arrayBuffer())
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > limit) {
      void reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const data = new Uint8Array(size)
  let at = 0
  for (const chunk of chunks) {
    data.set(chunk, at)
    at += chunk.length
  }
  return data
}

/** Downloads `url` in the browser's session, or decodes it when it is a data address. */
async function fetchResource(url: string, referrer: string): Promise<FetchedResource | null> {
  try {
    if (url.startsWith('data:')) {
      const parts = /^data:([^;,]*)((?:;[^,]*)*),(.*)$/s.exec(url)
      if (!parts) return null
      const base64 = /;base64/i.test(parts[2])
      const data = base64 ? Buffer.from(parts[3], 'base64') : Buffer.from(decodeURIComponent(parts[3]), 'utf8')
      return data.length > MAX_RESOURCE_BYTES ? null : { url, type: parts[1] || 'text/plain', data: new Uint8Array(data) }
    }
    if (!/^https?:\/\//i.test(url)) return null
    const headers: Record<string, string> = {}
    if (/^https?:\/\//i.test(referrer)) headers.Referer = referrer
    const response = await browserSession.fetch(url, { headers, signal: AbortSignal.timeout(30_000) })
    if (!response.ok) return null
    const length = Number(response.headers.get('content-length'))
    if (length > MAX_RESOURCE_BYTES) return null
    const data = await readAtMost(response, MAX_RESOURCE_BYTES)
    return data ? { url, type: response.headers.get('content-type') ?? '', data } : null
  } catch {
    return null
  }
}

/** Downloads many at once, a few at a time. */
async function fetchResources(urls: string[], referrer: string): Promise<(FetchedResource | null)[]> {
  const results: (FetchedResource | null)[] = new Array(urls.length).fill(null)
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < urls.length) {
      const index = next++
      results[index] = await fetchResource(urls[index], referrer)
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, urls.length) }, worker))
  return results
}

/** Downloads a picture of a page and asks for the math in it to be recognized. */
async function recognizePicture(contents: WebContents, url: string, referrer: string): Promise<void> {
  const fetched = await fetchResource(url, referrer)
  if (!fetched || contents.isDestroyed()) return
  sendFor(contents, BROWSER_IPC.recognizePicture, contents.id, fetched.data, fetched.type)
}

/** The browser key that a key press in a page stands for, if any. */
export function browserKey(input: Pick<Electron.Input, 'type' | 'key' | 'control' | 'meta' | 'alt' | 'shift'>): BrowserKey | null {
  if (input.type !== 'keyDown') return null
  const mod = process.platform === 'darwin' ? input.meta && !input.control : input.control && !input.meta
  const key = input.key.toLowerCase()
  if (process.platform !== 'darwin' && input.key === TITLE_MENU_KEY && !input.control && !input.meta && !input.alt && !input.shift) {
    return 'title-menu'
  }
  if (input.key === 'F5' && !mod) return 'reload'
  if (process.platform !== 'darwin' && input.alt && !input.control && !input.meta) {
    if (input.key === 'ArrowLeft') return 'back'
    if (input.key === 'ArrowRight') return 'forward'
  }
  if (!mod || input.alt) return null
  if (key === 'l') return 'location'
  if (key === 'r') return 'reload'
  if (key === 'f') return 'find'
  if (key === '[') return 'back'
  if (key === ']') return 'forward'
  if (key === '=' || key === '+') return 'zoom-in'
  if (key === '-') return 'zoom-out'
  if (key === '0') return 'zoom-reset'
  return null
}

/** Sets up a page that has just been made in the browser's session. */
function watchPage(contents: WebContents): void {
  // A link that opens a new window opens a tab instead.
  contents.setWindowOpenHandler(({ url }) => {
    if (isBrowsable(url)) sendFor(contents, BROWSER_IPC.open, url, null)
    return { action: 'deny' }
  })
  if (contents.getType() !== 'webview') return
  contents.on('context-menu', (_event, params) => showPageMenu(contents, params))
  contents.on('before-input-event', (event, input) => {
    const key = browserKey(input)
    if (!key) return
    event.preventDefault()
    if (key === 'title-menu' && input.isAutoRepeat) return
    sendFor(contents, BROWSER_IPC.key, contents.id, key)
  })
  // A new page starts with no ads blocked.
  contents.on('did-start-navigation', (details) => {
    if (details.isMainFrame && !details.isSameDocument) {
      blockedCounts.set(contents.id, 0)
      sendFor(contents, BROWSER_IPC.blocked, contents.id, 0)
    }
  })
  contents.once('destroyed', () => blockedCounts.delete(contents.id))
  // The page's <webview> element does not know its history, so it is told.
  const tellHistory = (): void => {
    const history = contents.navigationHistory
    sendFor(contents, BROWSER_IPC.history, contents.id, history.canGoBack(), history.canGoForward())
  }
  contents.on('did-navigate', tellHistory)
  contents.on('did-navigate-in-page', tellHistory)
  contents.on('did-stop-loading', tellHistory)
}

/**
 * Lets the app's page show web pages in `<webview>` elements, but only the
 * browser's, in its session and without any access to the app.
 */
export function guardWebviews(window: BrowserWindow): void {
  window.webContents.on('will-attach-webview', (event, preferences, params) => {
    delete preferences.preload
    preferences.nodeIntegration = false
    preferences.nodeIntegrationInSubFrames = false
    preferences.contextIsolation = true
    preferences.sandbox = true
    preferences.webSecurity = true
    if (params.partition !== BROWSER_PARTITION || !isBrowsable(params.src)) event.preventDefault()
  })
}

export async function openExternal(url: string): Promise<void> {
  if (/^https?:\/\//i.test(url)) await shell.openExternal(url)
}

// ---------------------------------------------------------------------------
// Ad blocker
// ---------------------------------------------------------------------------

/** A downloaded list is fetched again after this long. */
const LIST_MAX_AGE = 7 * 24 * 60 * 60 * 1000

let blocker: ElectronBlocker | null = null
let blockerLoading: Promise<ElectronBlocker> | null = null
let adBlockStatus: AdBlockStatus = { state: 'off' }
const blockedCounts = new Map<number, number>()
const blockedTimers = new Map<number, ReturnType<typeof setTimeout>>()

function setAdBlockStatus(status: AdBlockStatus): void {
  adBlockStatus = status
  broadcast(BROWSER_IPC.adBlockChanged, status)
}

function engineFile(): string {
  return path.join(app.getPath('userData'), 'browser-adblock.bin')
}

/**
 * The ad blocker's engine: from the lists that Ghostery builds from
 * EasyList and EasyPrivacy, kept on disk and fetched again once a week.
 * STEMMA_ADBLOCK_FILTERS names a file of filters to use instead, for tests.
 */
async function loadBlocker(): Promise<ElectronBlocker> {
  const filtersFile = process.env.STEMMA_ADBLOCK_FILTERS
  if (filtersFile) return ElectronBlocker.parse(await fs.readFile(filtersFile, 'utf8'))
  const file = engineFile()
  let cached: ElectronBlocker | null = null
  let fresh = false
  try {
    const [data, stat] = await Promise.all([fs.readFile(file), fs.stat(file)])
    cached = ElectronBlocker.deserialize(new Uint8Array(data))
    fresh = Date.now() - stat.mtimeMs < LIST_MAX_AGE
  } catch {
    cached = null
  }
  if (cached && fresh) return cached
  try {
    const fetched = await ElectronBlocker.fromPrebuiltAdsAndTracking(net.fetch as unknown as typeof fetch)
    await fs.mkdir(path.dirname(file), { recursive: true })
    await fs.writeFile(file, fetched.serialize())
    return fetched
  } catch (error) {
    // Lists a little old block nearly as well as new ones.
    if (cached) return cached
    throw error
  }
}

function countBlocked(request: { tabId: number }): void {
  const id = request.tabId
  if (typeof id !== 'number' || id < 0) return
  blockedCounts.set(id, (blockedCounts.get(id) ?? 0) + 1)
  if (blockedTimers.has(id)) return
  blockedTimers.set(
    id,
    setTimeout(() => {
      blockedTimers.delete(id)
      sendFor(webContents.fromId(id), BROWSER_IPC.blocked, id, blockedCounts.get(id) ?? 0)
    }, 250)
  )
}

/** Whether a browser tab has been opened since the app started, which loads the ad blocker. */
let browserUsed = false

/**
 * Gets the browser ready for its first tab: loads the ad blocker, unless
 * that takes longer than a moment, as a first download of its lists may.
 */
let preparing: Promise<void> | null = null

function prepare(): Promise<void> {
  if (!preparing) {
    browserUsed = true
    const applied = applyAdBlock(host.settings().browserAdBlock)
    // Every tab that opens meanwhile waits for the same thing.
    preparing = Promise.race([applied, new Promise<void>((resolve) => setTimeout(resolve, 3000))])
  }
  return preparing
}

/** Turns the ad blocker on or off, as the settings say. */
async function applyAdBlock(on: boolean): Promise<void> {
  if (!on) {
    if (blocker?.isBlockingEnabled(browserSession)) blocker.disableBlockingInSession(browserSession)
    setAdBlockStatus({ state: 'off' })
    return
  }
  if (blocker) {
    if (!blocker.isBlockingEnabled(browserSession)) blocker.enableBlockingInSession(browserSession)
    setAdBlockStatus({ state: 'on' })
    return
  }
  setAdBlockStatus({ state: 'loading' })
  try {
    blockerLoading ??= loadBlocker()
    const loaded = await blockerLoading
    blocker = loaded
    loaded.on('request-blocked', countBlocked)
    // The setting may have been turned off while the lists loaded.
    if (host.settings().browserAdBlock) {
      loaded.enableBlockingInSession(browserSession)
      setAdBlockStatus({ state: 'on' })
    } else {
      setAdBlockStatus({ state: 'off' })
    }
  } catch (error) {
    blockerLoading = null
    setAdBlockStatus({ state: 'failed', message: error instanceof Error ? error.message : String(error) })
  }
}

// ---------------------------------------------------------------------------
// Extensions
// ---------------------------------------------------------------------------

function describeExtension(extension: Electron.Extension): BrowserExtension {
  const manifest = extension.manifest as Record<string, unknown>
  const options =
    typeof manifest.options_page === 'string'
      ? manifest.options_page
      : typeof (manifest.options_ui as { page?: unknown } | undefined)?.page === 'string'
        ? (manifest.options_ui as { page: string }).page
        : null
  return {
    id: extension.id,
    name: extension.name,
    version: extension.version,
    description: typeof manifest.description === 'string' ? manifest.description : '',
    source: typeof manifest.key === 'string' ? 'store' : 'unpacked',
    optionsUrl: options ? new URL(options, extension.url).toString() : null
  }
}

function listExtensions(): BrowserExtension[] {
  return browserSession.extensions
    .getAllExtensions()
    .map(describeExtension)
    .sort((a, b) => a.name.localeCompare(b.name))
}

function extensionsChanged(): void {
  broadcast(BROWSER_IPC.extensionsChanged, listExtensions())
}

/** Starts an extension's service worker, which Electron does not start by itself. */
async function startWorker(extension: Electron.Extension): Promise<void> {
  const background = (extension.manifest as { background?: { service_worker?: unknown } }).background
  if (typeof background?.service_worker !== 'string') return
  await browserSession.serviceWorkers.startWorkerForScope(`chrome-extension://${extension.id}`).catch(() => undefined)
}

/** The folder in an unpacked extension, or a zip of one, that holds its manifest. */
async function findManifestFolder(folder: string, depth = 0): Promise<string | null> {
  const entries = await fs.readdir(folder, { withFileTypes: true })
  if (entries.some((entry) => entry.isFile() && entry.name === 'manifest.json')) return folder
  if (depth >= 2) return null
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === '__MACOSX') continue
    const found = await findManifestFolder(path.join(folder, entry.name), depth + 1)
    if (found) return found
  }
  return null
}

/** The zip archive in a .crx file, which is a zip with a signed header in front. */
export function crxToZip(data: Buffer): Buffer {
  if (data.subarray(0, 4).toString('latin1') !== 'Cr24') return data
  const version = data.readUInt32LE(4)
  if (version === 3) return data.subarray(12 + data.readUInt32LE(8))
  if (version === 2) return data.subarray(16 + data.readUInt32LE(8) + data.readUInt32LE(12))
  throw new Error(`Unknown .crx version ${version}`)
}

/** Copies an unpacked extension, or unpacks a .zip or .crx file, into the extensions folder and loads it. */
async function installFromDisk(source: string): Promise<BrowserExtension> {
  const t = host.t()
  const stat = await fs.stat(source)
  const staging = path.join(unpackedFolder(), `.incoming-${randomUUID()}`)
  await fs.mkdir(staging, { recursive: true })
  try {
    if (stat.isDirectory()) {
      const folder = await findManifestFolder(source)
      if (!folder) throw new Error(t('browser.extensions.noManifest'))
      await fs.cp(folder, staging, { recursive: true })
    } else {
      const zip = new AdmZip(crxToZip(await fs.readFile(source)))
      zip.extractAllTo(staging, true)
    }
    const folder = await findManifestFolder(staging)
    if (!folder) throw new Error(t('browser.extensions.noManifest'))
    const manifest = JSON.parse(await fs.readFile(path.join(folder, 'manifest.json'), 'utf8')) as { name?: unknown }
    // A folder named after the extension, unless one by that name is there.
    const base = (typeof manifest.name === 'string' && !manifest.name.startsWith('__MSG_') ? manifest.name : path.basename(source))
      .replace(/[^\p{L}\p{N}._ -]+/gu, '')
      .trim()
      .slice(0, 60) || 'extension'
    let target = path.join(unpackedFolder(), base)
    for (let n = 2; await fs.stat(target).then(() => true, () => false); n++) {
      target = path.join(unpackedFolder(), `${base} ${n}`)
    }
    await fs.rename(folder, target)
    const extension = await browserSession.extensions.loadExtension(target, { allowFileAccess: false })
    await startWorker(extension)
    return describeExtension(extension)
  } finally {
    await fs.rm(staging, { recursive: true, force: true })
  }
}

async function removeExtension(id: string): Promise<void> {
  const extension = browserSession.extensions.getExtension(id)
  if (!extension) return
  const unpacked = path.resolve(extension.path)
  if (unpacked.startsWith(path.resolve(unpackedFolder()) + path.sep)) {
    browserSession.extensions.removeExtension(id)
    await fs.rm(unpacked, { recursive: true, force: true })
  } else {
    await uninstallExtension(id, { session: browserSession, extensionsPath: extensionsFolder() })
  }
}

/** Asks before an extension from the Chrome Web Store is installed. */
async function confirmInstall(name: string, window: BrowserWindow | undefined): Promise<boolean> {
  const t = host.t()
  const owner = window ?? host.window()
  const options: Electron.MessageBoxOptions = {
    type: 'question',
    buttons: [t('dialog.cancel'), t('browser.extensions.add')],
    defaultId: 1,
    cancelId: 0,
    message: t('browser.extensions.confirm', { name }),
    detail: t('browser.extensions.confirmDetail')
  }
  const { response } = owner ? await dialog.showMessageBox(owner, options) : await dialog.showMessageBox(options)
  return response === 1
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

/** The browser's user agent: Chrome's, without the app's and Electron's names, which some sites turn away. */
function userAgent(): string {
  return honestUserAgent().replace(/\sElectron\/\S+/i, '')
}

/**
 * The user agent that Google's sign-in pages are given: Electron's own,
 * without only the app's name. Google turns away a browser that says it is
 * Chrome but is not (its sign-in page then says the browser "may not be
 * secure"), and lets Electron in when it says what it is.
 */
function honestUserAgent(): string {
  return app.userAgentFallback.replace(new RegExp(`\\s${app.getName()}/\\S+`, 'i'), '')
}

/** The addresses of Google's sign-in pages, as webRequest filters. */
const GOOGLE_SIGN_IN_URLS = ['https://accounts.google.com/*', 'https://accounts.youtube.com/*']

/** Sets up the browser's session, ad blocker and extensions. Call once the app is ready. */
export function setUpBrowser(browserHost: BrowserHost): void {
  host = browserHost
  browserSession = session.fromPartition(BROWSER_PARTITION)
  browserSession.setUserAgent(userAgent())
  // Google's sign-in pages are told the truth in the requests' headers, which
  // is what Google checks; see honestUserAgent. Their scripts still see the
  // session's user agent, and Google lets that through.
  browserSession.webRequest.onBeforeSendHeaders({ urls: GOOGLE_SIGN_IN_URLS }, (details, callback) => {
    callback({ requestHeaders: { ...details.requestHeaders, 'User-Agent': honestUserAgent() } })
  })

  // Pages may go full screen and write to the clipboard; anything else, such
  // as the camera or notifications, they are not given.
  const allowed = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock'])
  browserSession.setPermissionRequestHandler((_contents, permission, callback) => callback(allowed.has(permission)))
  browserSession.setPermissionCheckHandler((_contents, permission) => allowed.has(permission))

  extensions = new ElectronChromeExtensions({
    session: browserSession,
    async createTab(details) {
      const contents = await openTab(details.url ?? homePage(host.settings().browserHomePage, host.settings().browserSearchEngine))
      const window = windowOf(contents)
      if (!window) throw new Error('No window')
      return [contents, window]
    },
    removeTab(contents) {
      sendFor(contents, BROWSER_IPC.close, contents.id)
    },
    selectTab(contents) {
      // An extension asked for this tab.
      if (!followingPage) sendFor(contents, BROWSER_IPC.focus, contents.id)
    },
    async createWindow(details) {
      const urls = typeof details.url === 'string' ? [details.url] : (details.url ?? [])
      for (const url of urls) send(BROWSER_IPC.open, url, null)
      const window = host.window()
      if (!window) throw new Error('No window')
      return window
    }
  })
  // The toolbar shows the extensions' icons from crx://extension-icon/….
  ElectronChromeExtensions.handleCRXProtocol(session.defaultSession)

  browserSession.extensions.on('extension-loaded', extensionsChanged)
  browserSession.extensions.on('extension-unloaded', extensionsChanged)

  app.on('web-contents-created', (_event, contents) => {
    if (contents.session === browserSession) watchPage(contents)
  })

  void installChromeWebStore({
    session: browserSession,
    extensionsPath: extensionsFolder(),
    allowUnpackedExtensions: true,
    minimumManifestVersion: 2,
    async beforeInstall(details) {
      const ok = await confirmInstall(details.localizedName, details.browserWindow)
      return { action: ok ? 'allow' : 'deny' }
    }
  }).catch((error: unknown) => console.error('Could not set up the Chrome Web Store:', error))

  registerBrowserIpc()
}

/** Follows changes of the settings that the browser's main side uses. */
export function browserSettingsChanged(before: Settings, after: Settings): void {
  if (before.browserAdBlock !== after.browserAdBlock && browserUsed) void applyAdBlock(after.browserAdBlock)
}

/** Whether a web link that the app's page opens goes to a tab of the browser. */
export function opensInBrowser(url: string): boolean {
  return host.settings().browserOpenLinks && /^https?:\/\//i.test(url)
}

/** Opens a web link in a new tab of the browser, in the window `window`, or else the one in front. */
export function openInBrowser(url: string, window?: BrowserWindow): void {
  if (window && !window.webContents.isDestroyed()) window.webContents.send(BROWSER_IPC.open, url, null)
  else send(BROWSER_IPC.open, url, null)
}

function registerBrowserIpc(): void {
  ipcMain.handle(BROWSER_IPC.attach, (event, id: unknown, request: unknown) => {
    const contents = tabContents(id)
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!contents || !window || contents.hostWebContents !== event.sender) return
    // The first tab is made the active one, which may have been left by now.
    followPage(() => extensions.addTab(contents, window))
    if (typeof request === 'string') waitingTabs.get(request)?.(contents)
  })
  ipcMain.on(BROWSER_IPC.select, (_event, id: unknown) => {
    const contents = tabContents(id)
    if (contents) followPage(() => extensions.selectTab(contents))
  })
  ipcMain.on(BROWSER_IPC.navigate, (_event, id: unknown, direction: unknown) => {
    const history = tabContents(id)?.navigationHistory
    if (direction === 'back' && history?.canGoBack()) history.goBack()
    if (direction === 'forward' && history?.canGoForward()) history.goForward()
  })
  ipcMain.handle(BROWSER_IPC.openExternal, (_event, url: unknown) => openExternal(String(url)))
  ipcMain.handle(BROWSER_IPC.prepare, () => prepare())
  ipcMain.handle(BROWSER_IPC.adBlock, () =>
    // Until a tab is opened, say what will happen then.
    browserUsed || !host.settings().browserAdBlock ? adBlockStatus : ({ state: 'loading' } satisfies AdBlockStatus)
  )
  ipcMain.handle(BROWSER_IPC.clearData, async () => {
    await browserSession.clearStorageData()
    await browserSession.clearCache()
  })
  ipcMain.handle(BROWSER_IPC.fetchResources, (_event, urls: unknown, referrer: unknown) => {
    const wanted = Array.isArray(urls) ? urls.filter((url): url is string => typeof url === 'string').slice(0, 200) : []
    return fetchResources(wanted, typeof referrer === 'string' ? referrer : '')
  })
  ipcMain.handle(BROWSER_IPC.extensionsList, () => listExtensions())
  ipcMain.handle(BROWSER_IPC.extensionsInstallStore, async (_event, input: unknown) => {
    const id = storeExtensionId(String(input))
    if (!id) throw new Error(host.t()('browser.extensions.badId'))
    const extension = await installExtension(id, { session: browserSession, extensionsPath: extensionsFolder() })
    await startWorker(extension)
    return describeExtension(extension)
  })
  ipcMain.handle(BROWSER_IPC.extensionsInstallDisk, async (event, kind: unknown) => {
    const t = host.t()
    const window = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions =
      kind === 'folder'
        ? { title: t('browser.extensions.pickFolder'), properties: ['openDirectory'] }
        : {
            title: t('browser.extensions.pickFile'),
            properties: ['openFile'],
            filters: [{ name: t('browser.extensions.files'), extensions: ['zip', 'crx'] }]
          }
    const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return null
    return installFromDisk(result.filePaths[0])
  })
  ipcMain.handle(BROWSER_IPC.extensionsRemove, (_event, id: unknown) => removeExtension(String(id)))
}
