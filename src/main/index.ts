import { breakpointLines } from '../shared/debugger'
import { parseProfile } from '../shared/cppProfiles'
import { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, nativeTheme, net, Notification, protocol, screen, shell, webContents } from 'electron'
import type { MenuItemConstructorOptions } from 'electron'
import { chemDrawOnClipboard } from './chemdraw'
import { randomUUID } from 'node:crypto'
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { BROWSER_IPC } from '../shared/browser'
import { FILE_SCHEME, IPC } from '../shared/api'
import type { ContextMenuItem, MenuCommand, RecentFolder, RecoveredFile, UnsavedChoice, WorkspaceInfo } from '../shared/api'
import { isRecoveredFile, RecoveryStore } from './recovery'
import { parseCodeContext } from '../shared/codeMenu'
import { languageMenus, MATRIX_MENU, MENU_LANGUAGES, runLabels, symbolicEntry } from '../shared/languageMenu'
import { accelerator, shortcutOfAccelerator } from '../shared/shortcuts'
import { menuEntries, titleCommand, titleMenu } from './menuEntries'
import type { MenuItemLike } from './menuEntries'
import type { MenuContext, MenuSpec, PythonChoice } from '../shared/languageMenu'
import { EDITING_MODES, isReadingMode } from '../shared/settings'
import { findPythons, formatCode, openTexdoc } from './codeTools'
import { maxPackageBytes, type AnkiPackage } from '../shared/anki'
import createAnkiWorker from './ankiWorker?nodeWorker'
import { lookUpWord, stopDictionary } from './dictionary'
import type { RunEvent, RunRequest } from '../shared/run'
import { LANGUAGE_NAMES } from '../shared/run'
import { createTranslator, pickLocale } from '../shared/i18n'
import type { Locale, MessageKey, Translate } from '../shared/i18n'
import { baseName } from '../shared/paths'
import { DEFAULT_SETTINGS, FOCUS_UNITS, nextFocusUnit } from '../shared/settings'
import type { Settings } from '../shared/settings'
import { editorColors } from '../shared/exportColors'
import { normalizePdfExport } from '../shared/pdfExport'
import { lookColors, themesByLook } from '../shared/colorThemes'
import { environment, findTool, findTools, sendInput, startRun, stopAllRuns, stopRun, stopRunsIn, stopRunsOf } from './runner'
import { loadSamples, parseSampleRequest, sampleSource, saveSamples } from './sampleStore'
import { runSamples } from './sampleRunner'
import { AppStateStore, folderKey, withoutRecent, withRecent } from './appState'
import {
  executeCell,
  interruptKernel,
  kernelSpecs,
  nativeKernelStatus,
  nativeRuntime,
  listSpecs,
  restartKernel,
  sendKernelInput,
  startKernel,
  stopAllKernels,
  stopKernel,
  stopKernelsIn
} from './kernels'
import { nativeLanguage } from '../shared/nativeKernel'
import type { KernelEvent } from '../shared/kernel'
import { buildTex, findTexTool, stopAllTexBuilds, stopTexBuild, stopTexBuildsIn, stopTexBuildsOf, texToPdf, texToSource } from './latex'
import type { TexContext } from './latex'
import type { TexEvent } from '../shared/latex'
import { FormulaIndex, scanFormulas } from './formulas'
import { SEARCH_KINDS } from '../shared/fileSearch'
import { scanFunctions } from './functionIndex'
import { toolChoices } from './toolChoices'
import { docsFile, inspectPackage, installDocs, listDocs, pythonDocsRuntime, removeDocs, searchAllDocs, stopDocs } from './docs'
import type { DocsHost } from './docs'
import { DOCS_IDS, docsLanguageFor } from '../shared/docs'
import type { DocsId } from '../shared/docs'
import { listFiles, listFolders, searchText } from './search'
import { listTags } from './tags'
import { bounded, RegexTooSlow } from './boundedRegex'
import { findInText, MAX_REPLACEMENTS_PER_FILE, searchPattern } from '../shared/textSearch'
import { applyChange, createSettingsWriter, loadSettings } from './settings'
import { ImportError, openSnippetStore, readImport, describeSnippets } from './userSnippets'
import type { SnippetStore } from './userSnippets'
import {
  acknowledgeTerminal,
  createTerminal,
  killAllTerminals,
  killTerminal,
  killTerminalsIn,
  killTerminalsOf,
  resizeTerminal,
  writeTerminal
} from './terminal'
import { findJdk } from './jdk'
import { terminalEnvironment } from './toolEnvironment'
import { installJavaServer, setJavaCache } from './javaServer'
import { findServer, forgetServers, sendToServer, startServer, stopServer, stopServers } from './languageServers'
import type { ServerStatus } from '../shared/languageServer'
import { watchWorkspace } from './watcher'
import { BacklinkIndex } from './backlinks'
import { DEFAULT_HISTORY, FileHistory } from './history'
import { historyKindOf } from '../shared/historyKinds'
import { checkEnvironment, hasFormatter } from './environmentCheck'
import { copySandbox, createSandbox, isSandbox, removeLeftSandboxes, removeSandbox, sandboxLanguage, sandboxStart } from './sandbox'
import { checkWordNote, exportNoteToWord } from './wordExport'
import { exportNoteToPdf, renderNotePdf } from './pdfExport'
import { convertPhoto, savePdf, savePdfs } from './pdfTools'
import { registerIpad, stopIpad } from './ipad'
import { DraftStore, saveDraftAs } from './drafts'
import { TimerService } from './timer'
import { TaskService } from './tasks'
import { dayOf, parseCapture } from '../shared/tasks'
import { alarmText } from '../shared/timer'
import type { TimerAlarm, TimerState } from '../shared/timer'
import { DRAFT_IDS, DRAFT_LABELS, draftDigit } from '../shared/drafts'
import { browserSettingsChanged, guardWebviews, openInBrowser, opensInBrowser, setUpBrowser } from './browser'
import { stopSymbolic, symbolic } from './symbolic'
import { cancelFormulaOcr, clipboardPicture, formulaOcrStatus, progressTo, recognizeFormula, stopFormulaOcr, takeScreenshot } from './formulaOcr'
import type { SymbolicRequest } from '../shared/symbolic'
import {
  createBinaryFile,
  duplicateFile,
  createEntry,
  isInsideFolder,
  fileMtime,
  listDir,
  moveEntry,
  readTextFile,
  resolveExistingEntry,
  resolveInside,
  WorkspaceError,
  writeTextFile
} from './workspace'

const isMac = process.platform === 'darwin'

/**
 * The icon to show while Stemma runs from its sources. A packaged app on
 * macOS has its icon in the bundle, where macOS 26 and later draw it in
 * Liquid Glass.
 */
const DEV_ICON = app.isPackaged
  ? null
  : path.join(__dirname, '../../build', process.platform === 'win32' ? 'icon-win.png' : 'icon.png')

/** Windows and Linux each package their window icon as resources/icon.png. */
const WINDOW_ICON = app.isPackaged ? path.join(process.resourcesPath, 'icon.png') : DEV_ICON

// Tests point these at temporary folders so they never touch real user data.
if (process.env.STEMMA_USER_DATA) {
  app.setPath('userData', process.env.STEMMA_USER_DATA)
}

// One copy of the app runs at a time, with a window for each folder: a
// second start opens a window in the first, and then ends.
if (!app.requestSingleInstanceLock()) app.exit(0)

/** An app window, and the folder it shows. */
interface WindowState {
  window: BrowserWindow
  /** The id of its page, by which the messages of its page are told apart. */
  page: number
  /** The folder it shows, or null while it shows the welcome page. */
  root: string | null
  stopWatching: (() => void) | null
  formulaIndex?: FormulaIndex
  /** The folder it showed before the sandbox, to return to when the sandbox is left. */
  beforeSandbox: string | null
  startSource?: WorkspaceInfo['startSource']
  /** What its page last said is in front, which decides the language menu. */
  menuContext: MenuContext
  /** The notebooks' kernels its page started, which end when it closes. */
  kernels: Set<string>
  /** Only this page may stop its own batch of assignment samples. */
  sampleRun?: { token: string; controller: AbortController }
  /** While the window is closing: keeps it waiting for its page as long as the page asks the user about unsaved changes. */
  holdClose?: () => void
  /**
   * The name under which its page keeps its unsaved edits in the folder,
   * new with each folder and each load of the page; see `RecoveryStore`.
   */
  recoverySession: string
  /** The sessions whose edits its page was given back to restore, to forget once it has. */
  recoveryOffered: string[]
  /** Set once its page has settled its unsaved edits before closing: it keeps none any more. */
  recoveryEnded?: boolean
  /** Single-use confirmation, while the editor saves changes the user chose to keep. */
  pendingTrash?: { token: string; paths: string[]; session: string }
}

/** The app's windows, by the id of their page. */
const windows = new Map<number, WindowState>()
/** The hidden pages that lay out a note for export, by id, with the folder of the note. */
const exportPages = new Map<number, string>()
/** The window that was in front last. */
let lastFocused: WindowState | null = null
let quitting = false
setJavaCache(path.join(app.getPath('userData'), 'java-tools'))
let settings: Settings = DEFAULT_SETTINGS
let snippetStore: SnippetStore | null = null
/** The links between notes, for each folder a window shows, since each keeps the notes of one folder. */
const backlinkIndexes = new Map<string, BacklinkIndex>()

function backlinksOf(root: string): BacklinkIndex {
  let index = backlinkIndexes.get(root)
  if (!index) {
    index = new BacklinkIndex()
    backlinkIndexes.set(root, index)
  }
  // Folders no window shows any more are let go.
  for (const kept of backlinkIndexes.keys()) {
    if (kept !== root && ![...windows.values()].some((state) => state.root === kept)) backlinkIndexes.delete(kept)
  }
  return index
}
let history: FileHistory | null = null
let recovery: RecoveryStore | null = null

/** The unsaved edits of the windows' documents, kept in the app's data so that a crash does not lose them. */
function recoveryStore(): RecoveryStore {
  recovery ??= new RecoveryStore(path.join(app.getPath('userData'), 'recovery'))
  return recovery
}

/**
 * Forgets the unsaved edits a window kept in its folder, which it leaves or
 * closes normally, having saved them or given them up, and starts a new
 * session for whatever it shows next.
 */
function endRecovery(state: WindowState): Promise<void> {
  const { root, recoverySession } = state
  state.recoverySession = randomUUID()
  state.recoveryOffered = []
  if (root === null || isSandbox(root)) return Promise.resolve()
  return recoveryStore()
    .end(root, recoverySession)
    .catch((error: unknown) => console.error('Could not forget the unsaved edits kept of', root, error))
}

/** The sessions of the windows open now, whose edits are not left over. */
function liveRecoverySessions(): Set<string> {
  return new Set([...windows.values()].map((state) => state.recoverySession))
}

/** Snapshots of files as they are saved, kept in the app's data. */
function historyStore(): FileHistory {
  history ??= new FileHistory({ folder: path.join(app.getPath('userData'), 'history'), ...DEFAULT_HISTORY })
  return history
}

// Set once the app is ready, when the system language is known.
let locale: Locale = 'en'
let t: Translate = createTranslator(locale)

// ---------------------------------------------------------------------------
// Persisted state
// ---------------------------------------------------------------------------

function settingsFile(): string {
  return path.join(app.getPath('userData'), 'settings.json')
}

let settingsWriter: ((settings: Settings) => Promise<void>) | null = null

/** Writes the settings to their file, one write after another; made once the app knows where. */
function storeSettings(): (settings: Settings) => Promise<void> {
  settingsWriter ??= createSettingsWriter(settingsFile())
  return settingsWriter
}

/**
 * Applies a change to the settings, from the settings screen or the menu,
 * tells every window, and stores them.
 */
async function changeSettings(change: unknown): Promise<Settings> {
  // Applied before anything is awaited, so that two changes arriving close
  // together build on each other instead of one undoing the other.
  const before = settings
  settings = applyChange(settings, change)
  const stored = settings
  // Notify every renderer before a server exit can trigger a reconnect.
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(IPC.settingsChanged, stored)
  }
  // A server reads these when it starts, so it starts again with the new ones.
  if (stored.javaHome !== before.javaHome || stored.javaClasspath !== before.javaClasspath ||
      stored.javaServerPath !== before.javaServerPath || stored.javaRuntimeHome !== before.javaRuntimeHome) stopServer('java')
  if (stored.javaHome !== before.javaHome) {
    void selectDocsJdk().then(() => sendToAll(IPC.docsEvent, { id: 'java', kind: 'done' }))
  }
  if (stored.pythonPath !== before.pythonPath) {
    stopServer('python')
    docsPython = undefined
    pythonSelection = undefined
    void selectDocsPython().then(() => sendToAll(IPC.docsEvent, { id: 'python', kind: 'done' }))
  }
  if (stored.cppCompiler !== before.cppCompiler || stored.cCompiler !== before.cCompiler ||
      stored.cppFlags !== before.cppFlags || stored.cFlags !== before.cFlags) stopServer('cpp')
  if (stored.autoImport !== before.autoImport || (before.languageServices && !stored.languageServices)) stopServers()
  browserSettingsChanged(before, stored)
  followLocale()
  if (
    stored.theme !== before.theme ||
    stored.colorTheme !== before.colorTheme ||
    stored.darkColorTheme !== before.darkColorTheme
  )
    applyTheme()
  refreshMenu()
  registerQuickCapture()
  await storeSettings()(stored).catch((error: unknown) => {
    console.error('Could not store the settings:', error)
  })
  return stored
}

function stateFile(): string {
  return path.join(app.getPath('userData'), 'state.json')
}

let appState: AppStateStore | null = null

/** The folders opened lately, and the windows open at the last quit. Ready once the app is. */
function stateStore(): AppStateStore {
  appState ??= new AppStateStore(stateFile())
  return appState
}

/** The folders opened lately, as the menu shows them; kept here, since menus are built at once. */
let recentFolders: string[] = []

async function isDirectory(dir: string): Promise<boolean> {
  try {
    return (await fs.stat(dir)).isDirectory()
  } catch {
    return false
  }
}

function workspaceInfo(root: string): WorkspaceInfo {
  return { root, name: path.basename(root), ...(isSandbox(root) ? { sandbox: true } : {}) }
}

/** Where the sandbox's samples are: a folder per language. */
const SANDBOX_SOURCE = app.isPackaged
  ? path.join(process.resourcesPath, 'sandbox')
  : path.join(__dirname, '../../sandbox')

/**
 * Deletes the sandbox at `root`, if it is one and no window shows it any
 * more, with its file history. What runs in it is stopped first, since
 * Windows does not delete a folder that a program works in; what runs
 * elsewhere, such as a terminal of the folder open before, goes on.
 */
function leaveSandbox(root: string | null): void {
  if (root === null || !isSandbox(root)) return
  if ([...windows.values()].some((state) => state.root === root)) return
  tasks?.leaveSandbox(root)
  stopRunsIn(root)
  stopKernelsIn(root)
  stopTexBuildsIn(root)
  killTerminalsIn(root)
  removeSandbox(root)
  try {
    historyStore().forget(root)
  } catch (error) {
    console.error('Could not delete the history of the sandbox', error)
  }
}

/** Sends a message to the page of a window, unless it has closed. */
function sendTo(state: WindowState, channel: string, ...args: unknown[]): void {
  if (!state.window.isDestroyed() && !state.window.webContents.isDestroyed()) state.window.webContents.send(channel, ...args)
}

/** Sends a message to the pages of all windows. */
function sendToAll(channel: string, ...args: unknown[]): void {
  for (const state of windows.values()) sendTo(state, channel, ...args)
}

/** Closes the folder a window shows, leaving it on the welcome page. */
function clearWorkspace(state: WindowState): void {
  state.sampleRun?.controller.abort()
  state.stopWatching?.()
  state.stopWatching = null
  state.formulaIndex = undefined
  stopServers(state.page)
  stopIpad(state.page)
  void endRecovery(state)
  const left = state.root
  state.root = null
  leaveSandbox(left)
  workspacesChanged(state)
}

/** Makes `root` the folder a window shows and reports changes on disk inside it to its page. */
function setWorkspace(state: WindowState, root: string): void {
  state.stopWatching?.()
  const changed = root !== state.root
  if (changed) state.sampleRun?.controller.abort()
  if (changed) stopServers(state.page)
  if (changed) stopIpad(state.page)
  if (changed) void endRecovery(state)
  const left = state.root
  state.root = root
  if (changed) leaveSandbox(left)
  const index = new FormulaIndex(root)
  state.formulaIndex = index
  state.stopWatching = watchWorkspace(root, (paths) => {
    index.invalidate(paths)
    sendTo(state, IPC.fsChanged, paths)
  })
  if (changed) workspacesChanged(state)
}

/** Follows a change of the folder a window shows, in the menus and in what is kept for the next start. */
function workspacesChanged(state: WindowState): void {
  // A virtual environment of the folder is among the Pythons, so they are looked for in it.
  if (state === frontWindow() && state.menuContext.language === 'python' && !pythonsFound.has(pythonKey(state.root))) {
    lookForPythons(state.root)
  }
  refreshMenu()
  rememberOpenWindows()
}

/**
 * Keeps the folders that the windows show, to open them again at the next
 * start. The folders of windows closed by quitting are kept, and so is the
 * folder of the last window to close, which macOS shows again when the app
 * is clicked in the Dock.
 */
function rememberOpenWindows(): void {
  if (quitting || windows.size === 0) return
  // A window in the sandbox opens again on the folder it showed before.
  const open = [...windows.values()].flatMap((state) => {
    const folder = state.root && isSandbox(state.root) ? state.beforeSandbox : state.root
    return folder ? [folder] : []
  })
  void stateStore().update((state) => ({ ...state, openWorkspaces: open }))
}

/** Puts a folder first in the list of recent folders, and makes it the last one opened. */
async function rememberFolder(folder: string): Promise<void> {
  if (isSandbox(folder)) return
  const state = await stateStore().update((state) => ({
    ...state,
    lastWorkspace: folder,
    recentWorkspaces: withRecent(state.recentWorkspaces, folder)
  }))
  recentChanged(state.recentWorkspaces ?? [])
}

async function forgetRecent(folder: string | null): Promise<void> {
  const state = await stateStore().update((state) => ({
    ...state,
    recentWorkspaces: folder === null ? [] : withoutRecent(state.recentWorkspaces, folder)
  }))
  recentChanged(state.recentWorkspaces ?? [])
}

function recentChanged(list: string[]): void {
  recentFolders = list
  refreshMenu()
  if (isMac) app.dock?.setMenu(dockMenu())
  sendToAll(IPC.workspaceRecentChanged)
}

/** The window that shows `folder`, other than `except`, if one does. */
function windowShowing(folder: string, except?: WindowState): WindowState | null {
  const key = folderKey(folder)
  return [...windows.values()].find((state) => state !== except && state.root !== null && folderKey(state.root) === key) ?? null
}

/** Brings a window to the front. */
function focusWindow(state: WindowState): void {
  if (state.window.isMinimized()) state.window.restore()
  state.window.show()
  state.window.focus()
}

/** The window in front, or the one that was last, for the menus and the Dock. */
function frontWindow(): WindowState | null {
  const focused = BrowserWindow.getFocusedWindow()
  const state = focused && !focused.isDestroyed() ? windows.get(focused.webContents.id) : undefined
  if (state) return state
  if (lastFocused && windows.has(lastFocused.page)) return lastFocused
  return windows.values().next().value ?? null
}

/** The window of a page that sent a message, if it is a window's page. */
function stateOf(sender: Electron.WebContents): WindowState | null {
  return windows.get(sender.id) ?? null
}

/** The folder that a page works in: its window's, or the note's for a page that lays one out for export. */
function rootOf(sender: Electron.WebContents): string | null {
  return windows.get(sender.id)?.root ?? exportPages.get(sender.id) ?? null
}

/**
 * Opens `folder` in the window `state`. If another window shows it, that
 * window comes to the front instead and nothing changes here, so that no
 * folder is edited in two windows at once: this resolves to null then.
 */
async function openFolderIn(state: WindowState, folder: string): Promise<WorkspaceInfo | null> {
  const other = windowShowing(folder, state)
  if (other) {
    focusWindow(other)
    return null
  }
  state.beforeSandbox = null
  setWorkspace(state, folder)
  await rememberFolder(folder)
  return workspaceInfo(folder)
}

/**
 * Opens `folder` from the menu or the Dock: in the window in front, whose
 * page saves its documents first; in the window that shows it already; or
 * in a new window when none is open.
 */
async function requestFolder(folder: string, options: { newWindow?: boolean } = {}): Promise<void> {
  if (!(await isDirectory(folder))) {
    await forgetRecent(folder)
    void dialog.showMessageBox({ type: 'warning', message: t('recent.missing', { name: path.basename(folder) }), detail: folder })
    return
  }
  const other = windowShowing(folder)
  if (other) {
    focusWindow(other)
    return
  }
  const front = options.newWindow ? null : frontWindow()
  if (front) {
    focusWindow(front)
    sendTo(front, IPC.workspaceOpenRequest, folder)
    return
  }
  createWindow(folder)
  await rememberFolder(folder)
}

/**
 * The language chosen in the settings, or else the first preferred system
 * language. STEMMA_LOCALE stands in for the system language in tests.
 */
function chooseLocale(current: Settings): Locale {
  return pickLocale(
    current.language === 'system'
      ? (process.env.STEMMA_LOCALE ?? app.getPreferredSystemLanguages()[0] ?? app.getLocale())
      : current.language
  )
}

/** Switches the interface language while the app runs: the menus, and the pages. */
function followLocale(): void {
  const next = chooseLocale(settings)
  if (next === locale) return
  locale = next
  t = createTranslator(locale)
  Menu.setApplicationMenu(buildMenu())
  if (isMac) app.dock?.setMenu(dockMenu())
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(IPC.localeChanged, locale)
  }
}

/** Where the documentation sets are kept, and how they reach the page. */
let docsPython: DocsHost['pythonRuntime']
/** All windows wait for the same runtime, even if preferences change during a probe. */
let pythonSelection: Promise<void> | undefined
async function selectDocsPython(): Promise<void> {
  if (!pythonSelection) {
    const probe: Promise<void> = pythonDocsRuntime(docsHost()).then((next) => {
      if (pythonSelection === probe) docsPython = next
    }).finally(() => {
      if (pythonSelection === probe) pythonSelection = undefined
    })
    pythonSelection = probe
  }
  while (pythonSelection) await pythonSelection
}

let docsJdk: DocsHost['jdk']
async function selectDocsJdk(): Promise<void> {
  const home = settings.javaHome
  const jdk = await findJdk(home, await environment())
  if (home !== settings.javaHome) return
  docsJdk = jdk.path && jdk.version ? { path: jdk.path, version: jdk.version } : undefined
}

function docsHost(): DocsHost {
  return {
    jdk: docsJdk,
    pythonRuntime: docsPython,
    root: path.join(app.getPath('userData'), 'docs'),
    language: () => docsLanguageFor(locale),
    python: async () => (await findTool('python', settings.pythonPath)).path,
    fetch: (url, signal) => net.fetch(url, { headers: { 'User-Agent': `Stemma/${app.getVersion()}` }, signal }),
    send: (event) => sendToAll(IPC.docsEvent, event)
  }
}

/** The folder that the page `sender` works in; an error if it has none. */
function requireWorkspace(sender: Electron.WebContents): string {
  const root = rootOf(sender)
  if (!root) throw new Error(t('error.noFolder'))
  return root
}

/**
 * Makes each call of the result tell whether a newer one was made since,
 * by the same page: a newer search replaces an older one, whose work then
 * stops, while the searches of other windows go on.
 */
function supersede(): (sender: Electron.WebContents) => () => boolean {
  const latest = new Map<number, number>()
  return (sender) => {
    const id = sender.id
    const run = (latest.get(id) ?? 0) + 1
    latest.set(id, run)
    return () => latest.get(id) !== run
  }
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------

/**
 * Opens a window when none is left, as when the Dock icon is clicked: on
 * the folder of the window closed last, or else the one opened last. A
 * command, if given, goes to its page once it has loaded.
 */
async function reopenWindow(command?: MenuCommand): Promise<WindowState | null> {
  if (windows.size > 0) return null
  const state = await stateStore().load()
  const candidates = [...(state.openWorkspaces ?? []), ...(state.lastWorkspace ? [state.lastWorkspace] : [])]
  let folder: string | null = null
  for (const candidate of candidates) {
    if (!isSandbox(candidate) && (await isDirectory(candidate))) {
      folder = candidate
      break
    }
  }
  return windows.size === 0 ? createWindow(folder, command ? { command } : {}) : null
}

let timers: TimerService | null = null
const shownNotifications = new Set<Notification>()

/** The timers, which every window shares. */
function timerService(): TimerService {
  timers ??= new TimerService(path.join(app.getPath('userData'), 'timer.json'), {
    changed: (state) => sendToAll(IPC.timerChanged, state),
    alarm: timerAlarm,
    tasks: () => taskService().forTimers()
  })
  return timers
}

/**
 * A timer ended: the window in front plays the chime and says so, and if
 * Stemma is not in front, the system shows a notification too, which brings
 * the timer back when clicked.
 */
function timerAlarm(alarm: TimerAlarm, state: TimerState): void {
  const front = frontWindow()
  // With the state, so that a page that has not read the timers yet goes by their preferences.
  if (front) sendTo(front, IPC.timerAlarm, alarm, state)
  if (!state.prefs.notify || BrowserWindow.getFocusedWindow() !== null || !Notification.isSupported()) return
  const { title, body } = alarmText(alarm, state.prefs, t)
  // The page plays the chime; without a window to play it, the system's sound stands in.
  const notification = new Notification({ title, body, silent: front !== null || !state.prefs.sound })
  // Kept until it is done with, or it could be collected before it is clicked.
  shownNotifications.add(notification)
  notification.on('close', () => shownNotifications.delete(notification))
  notification.on('click', () => {
    shownNotifications.delete(notification)
    // Only a window with a folder open has the side bars, and so the timer.
    const inFront = frontWindow()
    const target = inFront?.root ? inFront : ([...windows.values()].find((each) => each.root !== null) ?? inFront)
    // On a Mac the timers go on with every window closed: the click opens one, on the timer that rang.
    if (!target) {
      void reopenWindow().then((opened) => {
        opened?.window.webContents.once('did-finish-load', () => sendTo(opened, IPC.timerShow, alarm.kind))
      })
      return
    }
    focusWindow(target)
    sendTo(target, IPC.timerShow, alarm.kind)
  })
  notification.show()
}

let tasks: TaskService | null = null

/** The to-do list, which every window shares. */
function taskService(): TaskService {
  tasks ??= new TaskService(path.join(app.getPath('userData'), 'tasks.json'), () => {
    timers?.syncTasks()
    for (const state of windows.values()) sendTo(state, IPC.tasksChanged, taskService().forWindow(state.root))
  })
  return tasks
}

/** The small window of the quick capture, while it is open. */
let captureWindow: BrowserWindow | null = null

/**
 * Opens the quick capture: a small window in the middle of the screen the
 * pointer is on, above other apps, with one field that adds a task to the
 * to-do list's inbox. It is made each time and closed after, so that it
 * never keeps the app running once its last real window has closed.
 */
function openQuickCapture(): void {
  if (captureWindow && !captureWindow.isDestroyed()) {
    captureWindow.show()
    captureWindow.focus()
    return
  }
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const width = 560
  const height = 132
  const { x, y, width: areaWidth, height: areaHeight } = display.workArea
  const window = new BrowserWindow({
    width,
    height,
    x: Math.round(x + (areaWidth - width) / 2),
    y: Math.round(y + areaHeight * 0.28),
    show: false,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    transparent: isMac,
    backgroundColor: isMac ? '#00000000' : windowBackground(),
    // On a Mac a panel takes the keys without bringing Stemma's other windows in front of the app in use.
    ...(isMac ? { type: 'panel', vibrancy: 'popover' as const, visualEffectState: 'active' as const } : {}),
    webPreferences: WEB_PREFERENCES
  })
  captureWindow = window
  window.setAlwaysOnTop(true, 'floating')
  window.once('ready-to-show', () => {
    window.show()
    window.focus()
  })
  // Clicking elsewhere puts it away, as a menu would be.
  window.on('blur', () => {
    if (!window.isDestroyed()) window.close()
  })
  window.on('closed', () => {
    if (captureWindow === window) captureWindow = null
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  void loadPage(window, 'quick-capture')
}

/** The key of the quick capture registered with the system now, if any. */
let captureKey: string | null = null

/** Registers the quick-capture key as the settings ask, or takes it away. */
function registerQuickCapture(): void {
  const wanted = settings.quickCapture ? settings.quickCaptureKey : null
  if (wanted === captureKey) return
  if (captureKey !== null) globalShortcut.unregister(captureKey)
  captureKey = null
  if (wanted === null) return
  try {
    if (globalShortcut.register(wanted, openQuickCapture)) captureKey = wanted
    else console.warn(`The quick-capture key ${wanted} is taken by another app.`)
  } catch (error) {
    console.warn('Could not register the quick-capture key:', error)
  }
}

function registerIpc(): void {
  ipcMain.handle(IPC.workspaceCurrent, (event) => {
    const root = rootOf(event.sender)
    const state = stateOf(event.sender)
    if (state?.startSource && state.startSource.root === root) {
      const startSource = state.startSource
      delete state.startSource
      return { ...workspaceInfo(startSource.root), startSource }
    }
    return root ? workspaceInfo(root) : null
  })

  ipcMain.on(IPC.pageId, (event) => {
    event.returnValue = event.sender.id
  })

  ipcMain.on(IPC.frameFullScreen, (event) => {
    event.returnValue = stateOf(event.sender)?.window.isFullScreen() ?? false
  })

  ipcMain.on(IPC.frameTitleBarHeight, (event, height: unknown) => {
    const window = stateOf(event.sender)?.window
    if (!window || window.isDestroyed() || typeof height !== 'number' || !Number.isFinite(height)) return
    fitWindowControls(window, Math.round(Math.min(Math.max(height, TITLE_BAR_HEIGHT), 120)))
  })

  ipcMain.handle(IPC.workspacePick, async (event) => {
    const state = stateOf(event.sender)
    if (!state) return null
    const result = await dialog.showOpenDialog(state.window, {
      title: t('dialog.openFolder'),
      properties: ['openDirectory', 'createDirectory']
    })
    const picked = result.filePaths[0]
    if (result.canceled || !picked) return null
    // Leaving a sandbox deletes it, and with it a folder picked inside it.
    for (const other of windows.values()) {
      if (other.root && isSandbox(other.root) && isInsideFolder(path.dirname(other.root), picked)) {
        throw new Error(t('sandbox.insideSandbox'))
      }
    }
    return openFolderIn(state, picked)
  })

  ipcMain.handle(IPC.workspaceRecent, async (event): Promise<RecentFolder[]> => {
    const own = rootOf(event.sender)
    const list = (await stateStore().load()).recentWorkspaces ?? []
    const shown: RecentFolder[] = []
    for (const folder of list) {
      if (!(await isDirectory(folder))) continue
      const other = windowShowing(folder)
      shown.push({
        path: folder,
        name: path.basename(folder) || folder,
        display: shortPath(folder),
        ...(other && (own === null || folderKey(own) !== folderKey(folder)) ? { openElsewhere: true } : {}),
        ...(own !== null && folderKey(own) === folderKey(folder) ? { current: true } : {})
      })
    }
    return shown
  })

  ipcMain.handle(IPC.workspaceOpenRecent, async (event, folder: unknown, newWindow: unknown) => {
    const state = stateOf(event.sender)
    const wanted = asString(folder)
    if (!state) return null
    if (!(await isDirectory(wanted))) {
      await forgetRecent(wanted)
      throw new Error(t('recent.missing', { name: path.basename(wanted) || wanted }))
    }
    if (newWindow === true) {
      await requestFolder(wanted, { newWindow: true })
      return null
    }
    return openFolderIn(state, wanted)
  })

  ipcMain.handle(IPC.workspaceForgetRecent, (_event, folder: unknown) =>
    forgetRecent(folder === null ? null : asString(folder))
  )

  ipcMain.handle(IPC.workspaceNewWindow, () => {
    createWindow(null)
  })

  // The sandbox is never remembered as the last workspace, so that leaving
  // it, or the next start, returns to the folder that was open before.
  async function newSandbox(state: WindowState, start?: unknown): Promise<WorkspaceInfo> {
    const previous = state.root
    const root = await createSandbox(sandboxLanguage(locale), { source: SANDBOX_SOURCE })
    // A slower request must never replace a newer workspace or a window that has closed.
    if (state.root !== previous || state.window.isDestroyed()) {
      removeSandbox(root)
      throw new Error(t('sandbox.changed'))
    }
    if (!isSandbox(previous)) state.beforeSandbox = previous
    setWorkspace(state, root)
    return { ...workspaceInfo(root), startFile: sandboxStart(root, start) }
  }

  ipcMain.handle(IPC.workspaceSandbox, async (event, start?: unknown) => {
    const state = stateOf(event.sender)
    if (!state) throw new Error('No window')
    if (state.root && isSandbox(state.root)) {
      return { ...workspaceInfo(state.root), startFile: sandboxStart(state.root, start) }
    }
    return newSandbox(state, start)
  })

  ipcMain.handle(IPC.workspaceResetSandbox, async (event) => {
    const state = stateOf(event.sender)
    const root = state?.root
    if (!state || !root || !isSandbox(root)) return null
    const { response } = await dialog.showMessageBox(state.window, {
      type: 'warning',
      message: t('sandbox.resetConfirm'),
      detail: t('sandbox.resetDetail'),
      buttons: [t('sandbox.reset'), t('dialog.cancel')],
      defaultId: 1,
      cancelId: 1
    })
    if (response !== 0 || state.root !== root || state.window.isDestroyed()) return null
    return newSandbox(state)
  })

  ipcMain.handle(IPC.workspaceCopySandbox, async (event) => {
    const state = stateOf(event.sender)
    const root = state?.root
    if (!state || !root || !isSandbox(root)) return null
    const result = await dialog.showOpenDialog(state.window, {
      title: t('sandbox.copyTitle'),
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths[0] || state.root !== root) return null
    const destination = await fs.realpath(result.filePaths[0])
    for (const other of windows.values()) {
      if (other.root && isSandbox(other.root) && isInsideFolder(path.dirname(other.root), destination)) {
        throw new Error(t('sandbox.copyOutside'))
      }
    }
    return copySandbox(root, destination)
  })

  ipcMain.handle(IPC.workspaceLeaveSandbox, async (event) => {
    const state = stateOf(event.sender)
    if (!state) return null
    const root = state.root
    if (root && isSandbox(root) && tasks?.get().tasks.some((task) => task.practice && task.source?.root === root)) {
      const { response } = await dialog.showMessageBox(state.window, {
        type: 'question',
        message: t('tasks.keepQuestion'),
        detail: t('tasks.keepDetail'),
        buttons: [t('tasks.keepAll'), t('tasks.discard'), t('dialog.cancel')],
        defaultId: 2,
        cancelId: 2
      })
      if (response === 2 || state.root !== root || state.window.isDestroyed()) return undefined
      if (response === 0) tasks.keepPractice(root)
    }
    const before = state.beforeSandbox
    state.beforeSandbox = null
    // The folder before, unless it is gone or another window shows it now.
    if (before && !isSandbox(before) && (await isDirectory(before)) && !windowShowing(before, state)) {
      setWorkspace(state, before)
      return workspaceInfo(before)
    }
    clearWorkspace(state)
    return null
  })

  ipcMain.on(IPC.locale, (event) => {
    event.returnValue = locale
  })

  ipcMain.on(IPC.settingsGet, (event) => {
    event.returnValue = settings
  })

  ipcMain.handle(IPC.chemDrawClipboard, () => chemDrawOnClipboard())

  ipcMain.handle(IPC.settingsUpdate, (_event, change: unknown) => changeSettings(change))

  ipcMain.handle(IPC.ankiRead, (event, bytes: unknown) => {
    requireWorkspace(event.sender)
    if (!(bytes instanceof Uint8Array) || bytes.length > maxPackageBytes) throw new Error('Invalid Anki package')
    return new Promise<AnkiPackage>((resolve, reject) => {
      const worker = createAnkiWorker({ workerData: bytes, resourceLimits: { maxOldGenerationSizeMb: 512 } })
      const timer = setTimeout(() => void worker.terminate(), 60_000)
      worker.once('message', resolve)
      worker.once('error', reject)
      worker.once('exit', () => {
        clearTimeout(timer)
        reject(new Error('Could not read Anki package'))
      })
    })
  })

  ipcMain.handle(IPC.fsList, (event, dir: unknown) =>
    localized(() => listDir(requireWorkspace(event.sender), asString(dir)))
  )

  ipcMain.handle(IPC.fsRead, (event, file: unknown) =>
    localized(() => readTextFile(requireWorkspace(event.sender), asString(file)))
  )

  ipcMain.handle(IPC.fsWrite, (event, file: unknown, content: unknown, expected: unknown) =>
    localized(async () => {
      const root = requireWorkspace(event.sender)
      const relPath = asString(file)
      const text = asString(content)
      const keep = settings.fileHistory && settings.historyKinds.includes(historyKindOf(relPath))
      if (keep) {
        await historyStore()
          .beforeWrite(root, relPath, async () => {
            const mtime = await fileMtime(root, relPath)
            return mtime === null ? null : { text: (await readTextFile(root, relPath)).content, time: mtime }
          })
          .catch((error: unknown) => console.error('Could not keep the history of', relPath, error))
      }
      const result = await writeTextFile(root, relPath, text, typeof expected === 'number' ? expected : undefined)
      if (keep && result.ok) {
        // A history that cannot be kept must not stop the save.
        await historyStore().record(root, relPath, text).catch((error: unknown) => console.error('Could not keep the history of', relPath, error))
      }
      return result
    })
  )

  ipcMain.handle(IPC.recoveryKeep, async (event, root: unknown, files: unknown) => {
    const state = stateOf(event.sender)
    // A page that has just left the folder may still send the edits of its documents there.
    if (!state || state.recoveryEnded || state.root === null || state.root !== root || isSandbox(state.root)) return
    const kept = Array.isArray(files) ? files.filter(isRecoveredFile) : []
    await recoveryStore().keep(state.root, state.recoverySession, kept)
  })

  ipcMain.handle(IPC.recoveryOffer, async (event): Promise<RecoveredFile[] | null> => {
    const state = stateOf(event.sender)
    if (!state || state.root === null || isSandbox(state.root)) return null
    const root = state.root
    const { sessions, files } = await recoveryStore().leftovers(root, liveRecoverySessions())
    if (sessions.length === 0) return null
    if (files.length === 0) {
      await recoveryStore().forget(root, sessions)
      return null
    }
    const choice = await askRecover(state.window, files.map((file) => file.path))
    // The window moved on to another folder while the question was up.
    if (state.root !== root) return null
    if (choice === 'discard') await recoveryStore().forget(root, sessions)
    if (choice !== 'restore') return null
    state.recoveryOffered = sessions
    return files
  })

  ipcMain.handle(IPC.recoveryRestored, async (event) => {
    const state = stateOf(event.sender)
    if (!state || state.root === null) return
    const sessions = state.recoveryOffered
    state.recoveryOffered = []
    await recoveryStore().forget(state.root, sessions)
  })

  ipcMain.handle(IPC.historyList, (event, file: unknown) => localized(() => historyStore().list(requireWorkspace(event.sender), asString(file))))
  ipcMain.handle(IPC.historyFiles, (event) => localized(() => historyStore().files(requireWorkspace(event.sender))))
  ipcMain.handle(IPC.historyRead, (event, file: unknown, time: unknown) =>
    localized(() => historyStore().read(requireWorkspace(event.sender), asString(file), typeof time === 'number' ? time : -1))
  )

  const backlinkQuery = supersede()
  ipcMain.handle(IPC.linksBacklinks, (event, file: unknown) =>
    localized(async () => {
      const root = requireWorkspace(event.sender)
      // A newer question makes an older one stop.
      const outdated = backlinkQuery(event.sender)
      const files = await listFiles(root)
      return backlinksOf(root).find(root, asString(file), files, outdated)
    })
  )

  ipcMain.handle(IPC.fsWriteBinary, (event, file: unknown, data: unknown, expected: unknown) =>
    localized(() => {
      if (!(data instanceof Uint8Array)) throw new TypeError('Expected bytes')
      return writeTextFile(requireWorkspace(event.sender), asString(file), data, typeof expected === 'number' ? expected : undefined)
    })
  )

  ipcMain.handle(IPC.fsMtime, (event, file: unknown) =>
    localized(() => fileMtime(requireWorkspace(event.sender), asString(file)))
  )

  ipcMain.handle(IPC.fsCreate, (event, target: unknown, kind: unknown) =>
    localized(() =>
      createEntry(requireWorkspace(event.sender), asString(target), kind === 'dir' ? 'dir' : 'file')
    )
  )

  ipcMain.handle(IPC.fsDuplicate, (event, file: unknown) =>
    localized(() => duplicateFile(requireWorkspace(event.sender), asString(file), t('ctx.copySuffix')))
  )
  ipcMain.handle(IPC.fsCreateBinary, (event, target: unknown, data: unknown) =>
    localized(() => {
      if (!(data instanceof Uint8Array)) throw new TypeError('Expected bytes')
      return createBinaryFile(requireWorkspace(event.sender), asString(target), data)
    })
  )

  const exportContext = (sender: Electron.WebContents, note: unknown, choices: unknown) => {
    const root = requireWorkspace(sender)
    return {
      root,
      note: asString(note),
      choices: normalizePdfExport(choices),
      date: new Date().toLocaleDateString(locale),
      // The hidden page reads the note from the folder of the window that exports it.
      loadPage: (page: BrowserWindow, hash: string) => {
        const id = page.webContents.id
        exportPages.set(id, root)
        page.once('closed', () => exportPages.delete(id))
        return loadPage(page, hash)
      },
      webPreferences: WEB_PREFERENCES
    }
  }

  ipcMain.handle(IPC.wordCheck, (event, note: unknown, source: unknown) =>
    localized(() => checkWordNote(requireWorkspace(event.sender), asString(note), source === null ? null : asString(source))))
  ipcMain.handle(IPC.wordExport, (event, note: unknown, choices: unknown) =>
    localized(() => exportNoteToWord(requireWorkspace(event.sender), asString(note), choices,
      BrowserWindow.fromWebContents(event.sender), t('word.title'), editorColors(settings, nativeTheme.shouldUseDarkColors)))
  )

  ipcMain.handle(IPC.pdfExport, (event, note: unknown, choices: unknown) =>
    localized(() =>
      exportNoteToPdf({
        ...exportContext(event.sender, note, choices),
        owner: BrowserWindow.fromWebContents(event.sender),
        dialogTitle: t('export.dialogTitle')
      })
    )
  )

  ipcMain.handle(IPC.timerGet, () => timerService().get())
  ipcMain.handle(IPC.timerAct, (_event, action: unknown) => timerService().act(action))
  ipcMain.handle(IPC.tasksGet, (event) => taskService().forWindow(stateOf(event.sender)?.root))
  ipcMain.handle(IPC.tasksAct, (event, action: unknown) => {
    const root = stateOf(event.sender)?.root
    taskService().act(action, root, !!root && isSandbox(root))
    return taskService().forWindow(root)
  })
  ipcMain.handle(IPC.tasksOpenSource, async (event, id: unknown) => {
    const state = stateOf(event.sender)
    const source = taskService().forWindow(state?.root).tasks.find((task) => task.id === id)?.source
    if (!state || !source) return false
    // Only open a new window for a known recent folder, never a path from a hand-edited task file.
    if (!windowShowing(source.root) && (!recentFolders.includes(source.root) || !(await isDirectory(source.root)))) return false
    const target = windowShowing(source.root)
    if (target) {
      focusWindow(target)
      if (target.startSource) target.startSource = source
      else sendTo(target, IPC.tasksOpenSource, { ...source, root: target.root })
    } else {
      createWindow(source.root).startSource = source
      await rememberFolder(source.root)
    }
    return true
  })
  ipcMain.handle(IPC.tasksCapture, async (event, line: unknown) => {
    const service = taskService()
    const { text, group, due } = parseCapture(asString(line), service.get().groups, dayOf(Date.now()))
    if (text !== '') {
      service.act({ type: 'add', id: randomUUID(), text, group: group ?? undefined, due })
      sendToAll(IPC.tasksCaptured)
      // Written before the window closes: it may be the last, and the app then quits on Windows and Linux.
      await service.flush()
    }
    BrowserWindow.fromWebContents(event.sender)?.close()
  })
  ipcMain.on(IPC.tasksCloseCapture, (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (window && window === captureWindow) window.close()
  })

  registerIpad((sender) => !!stateOf(sender)?.root)
  const drafts = new DraftStore(path.join(app.getPath('userData'), 'drafts'))
  ipcMain.handle(IPC.draftsRead, (_event, id: unknown) => drafts.read(id))
  ipcMain.handle(IPC.draftsWrite, async (event, id: unknown, text: unknown) => {
    await drafts.write(id, text)
    // Every window shares the scratchpad, so the others take the change too.
    for (const state of windows.values()) if (state.page !== event.sender.id) sendTo(state, IPC.draftsChanged, id, text)
  })
  ipcMain.handle(IPC.draftsSaveAs, (event, name: unknown, content: unknown) =>
    localized(() =>
      saveDraftAs({
        owner: BrowserWindow.fromWebContents(event.sender),
        root: rootOf(event.sender),
        title: t('drafts.saveAsTitle'),
        name,
        content
      })
    )
  )

  ipcMain.handle(IPC.pdfPreview, (event, note: unknown, choices: unknown) =>
    localized(() => renderNotePdf(exportContext(event.sender, note, choices)))
  )

  ipcMain.handle(IPC.pdfToolsSave, (event, near: unknown, name: unknown, data: unknown) =>
    localized(() =>
      savePdf({
        owner: BrowserWindow.fromWebContents(event.sender),
        root: rootOf(event.sender),
        title: t('pdfTools.saveTitle'),
        near,
        name,
        data
      })
    )
  )
  ipcMain.handle(IPC.pdfToolsSaveMany, (event, near: unknown, files: unknown) =>
    localized(() =>
      savePdfs({
        owner: BrowserWindow.fromWebContents(event.sender),
        root: rootOf(event.sender),
        title: t('pdfTools.splitTitle'),
        conflict: t('pdfTools.names.conflict'),
        buttons: [t('dialog.cancel'), t('dialog.save')],
        near,
        files
      })
    )
  )
  ipcMain.handle(IPC.pdfToolsConvertPhoto, (_event, data: unknown) => localized(() => convertPhoto(data, t('pdfTools.heicOnlyMac'))))
  ipcMain.handle(IPC.pdfToolsConfirmDiscard, async (event, count: unknown) => {
    const owner = BrowserWindow.fromWebContents(event.sender)
    if (!owner) return true
    const { response } = await dialog.showMessageBox(owner, {
      type: 'warning',
      buttons: [t('dialog.cancel'), t('pdfTools.discard')],
      defaultId: 0,
      cancelId: 0,
      message: t(count === 1 ? 'pdfTools.discardOne' : 'pdfTools.discardMany', { count: String(count) }),
      detail: t('pdfTools.discardDetail')
    })
    return response === 1
  })

  ipcMain.handle(IPC.fsMove, (event, from: unknown, to: unknown) =>
    localized(async () => {
      const root = requireWorkspace(event.sender)
      await moveEntry(root, asString(from), asString(to))
      tasks?.moveSources(root, asString(from), asString(to))
      // The history goes with a file; a folder's files start a new one.
      await historyStore().move(root, asString(from), asString(to)).catch(() => undefined)
    })
  )

  ipcMain.handle(IPC.fsConfirmTrash, (event, target: unknown, edited: unknown) =>
    localized(async () => {
      if (!Array.isArray(target) || !target.length || !Array.isArray(edited)) throw new TypeError('Expected paths')
      const paths = target.map(asString)
      const unsaved = edited.map(asString)
      const root = requireWorkspace(event.sender)
      const state = windows.get(event.sender.id)
      if (!state) return null
      const session = state.recoverySession
      state.pendingTrash = undefined
      for (const entry of paths) await resolveExistingEntry(root, entry)
      const multiple = paths.length > 1
      const details = multiple ? paths.slice(0, 10).join('\n') + (paths.length > 10 ? '\n…' : '') : t('dialog.trash.detail')
      const { response } = await dialog.showMessageBox(state.window, {
        type: unsaved.length ? 'warning' : 'question',
        buttons: unsaved.length
          ? [t('dialog.cancel'), t('dialog.trash.save'), t('dialog.trash.discard')]
          : [t('dialog.cancel'), t('dialog.trash.confirm')],
        defaultId: 0,
        cancelId: 0,
        message: multiple
          ? t('dialog.trash.many', { count: String(paths.length) })
          : t('dialog.trash.message', { name: baseName(paths[0]) }),
        detail: unsaved.length
          ? [multiple ? details : '', t('dialog.trash.unsaved', { count: String(unsaved.length) }), unsaved.join('\n')].filter(Boolean).join('\n\n')
          : details
      })
      if (session !== state.recoverySession || (response !== 1 && !(response === 2 && unsaved.length))) return null
      const token = randomUUID()
      state.pendingTrash = { token, paths, session }
      return { token, save: response === 1 }
    })
  )

  ipcMain.handle(IPC.fsTrash, (event, token: unknown) =>
    localized(async () => {
      const state = windows.get(event.sender.id)
      const pending = state?.pendingTrash
      if (!state || !pending || pending.token !== token || pending.session !== state.recoverySession) throw new Error('Missing trash confirmation')
      state.pendingTrash = undefined
      const root = requireWorkspace(event.sender)
      const { paths } = pending
      const trashed: string[] = []
      for (const path of paths) {
        try {
          const absolute = await localized(() => resolveExistingEntry(root, path))
          await shell.trashItem(absolute)
          trashed.push(path)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          return { trashed, error: `${path}: ${message}` }
        }
      }
      return { trashed }
    })
  )

  ipcMain.handle(IPC.fsReveal, (event, target: unknown) =>
    localized(async () => {
      shell.showItemInFolder(await resolveExistingEntry(requireWorkspace(event.sender), asString(target)))
    })
  )

  ipcMain.handle(IPC.fsFiles, (event) => localized(() => listFiles(requireWorkspace(event.sender))))

  // Each search replaces the one before it, which stops at its next file.
  const searchRun = supersede()
  ipcMain.handle(IPC.fsSearch, (event, query: unknown, scope: unknown) =>
    localized(() => {
      const outdated = searchRun(event.sender)
      const given = (typeof scope === 'object' && scope !== null ? scope : {}) as { folder?: unknown; exclude?: unknown; kind?: unknown; options?: unknown }
      const exclude = Array.isArray(given.exclude) ? given.exclude.filter((item): item is string => typeof item === 'string') : []
      const kind = SEARCH_KINDS.find((candidate) => candidate === given.kind) ?? 'all'
      const raw = (typeof given.options === 'object' && given.options !== null ? given.options : {}) as Record<string, unknown>
      const options = {
        caseSensitive: raw.caseSensitive === true,
        wholeWord: raw.wholeWord === true,
        regex: raw.regex === true,
        every: raw.every === true,
        ...(typeof raw.replace === 'string' ? { replace: raw.replace } : {})
      }
      const folder = typeof given.folder === 'string' ? given.folder : undefined
      return searchText(requireWorkspace(event.sender), asString(query), outdated, { folder, exclude, kind, options })
    })
  )

  // A new listing of tags replaces one still being read.
  const tagRun = supersede()
  ipcMain.handle(IPC.fsTags, (event, exclude: unknown) =>
    localized(() => {
      const outdated = tagRun(event.sender)
      const left = Array.isArray(exclude) ? exclude.filter((item): item is string => typeof item === 'string') : []
      return listTags(requireWorkspace(event.sender), outdated, left)
    })
  )

  ipcMain.handle(IPC.fsFindText, (_event, text: unknown, query: unknown, options: unknown, replacement: unknown) => {
    const raw = (typeof options === 'object' && options !== null ? options : {}) as Record<string, unknown>
    const given = { caseSensitive: raw.caseSensitive === true, wholeWord: raw.wholeWord === true, regex: raw.regex === true }
    const pattern = searchPattern(asString(query), given)
    if (pattern === null) return []
    const replace = asString(replacement)
    try {
      return bounded(() => findInText(asString(text), pattern, { replace, regex: given.regex, limit: MAX_REPLACEMENTS_PER_FILE }))
    } catch (error) {
      if (error instanceof RegexTooSlow) return null
      throw error
    }
  })

  ipcMain.handle(IPC.fsFolders, (event) => localized(() => listFolders(requireWorkspace(event.sender))))

  ipcMain.handle(IPC.formulasSymbolic, (_event, request: unknown) => symbolic(request as SymbolicRequest, settings))
  ipcMain.handle(IPC.formulasOcrStatus, () => formulaOcrStatus(settings))
  ipcMain.handle(IPC.formulasRecognize, (event, png: unknown, mode: unknown) => {
    if (!(png instanceof Uint8Array)) throw new Error('A picture is needed.')
    const recognizedMode = mode === 'mixed' || mode === 'text' ? mode : 'formula'
    return recognizeFormula(png, recognizedMode, settings, progressTo(event.sender, IPC.formulasRecognizeProgress), event.sender.id)
  })
  // A window stops only what it asked for itself.
  ipcMain.on(IPC.formulasRecognizeCancel, (event) => cancelFormulaOcr(event.sender.id))
  ipcMain.handle(IPC.formulasScreenshot, () => takeScreenshot())
  ipcMain.handle(IPC.formulasClipboardPicture, () => clipboardPicture())

  const formulaScan = supersede()
  ipcMain.handle(IPC.formulasScan, (event) =>
    localized(() => {
      const outdated = formulaScan(event.sender)
      const root = requireWorkspace(event.sender)
      return stateOf(event.sender)?.formulaIndex?.scan(outdated) ?? scanFormulas(root, outdated)
    })
  )

  const asDocsId = (value: unknown): DocsId => {
    if (typeof value === 'string' && (DOCS_IDS as readonly string[]).includes(value)) return value as DocsId
    throw new Error('Unknown documentation.')
  }
  ipcMain.handle(IPC.docsList, async () => {
    await Promise.all([selectDocsJdk(), selectDocsPython()])
    return listDocs(docsHost())
  })
  ipcMain.handle(IPC.docsInstall, async (_event, id: unknown, language: unknown) => {
    if (id === 'python') await selectDocsPython()
    void installDocs(docsHost(), asDocsId(id), undefined, language === 'en' || language === 'zh' ? language : undefined)
  })
  ipcMain.handle(IPC.docsInstallFromFile, async (event, id: unknown) => {
    const which = asDocsId(id)
    const window = BrowserWindow.fromWebContents(event.sender)
    const options = { properties: ['openFile' as const], filters: [{ name: 'Zip', extensions: ['zip'] }] }
    const picked = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
    if (picked.canceled || picked.filePaths.length === 0) return false
    if (which === 'python') await selectDocsPython()
    void installDocs(docsHost(), which, picked.filePaths[0])
    return true
  })
  ipcMain.handle(IPC.docsStop, (_event, id: unknown) => stopDocs(asDocsId(id)))
  ipcMain.handle(IPC.docsRemove, async (_event, id: unknown) => {
    if (id === 'python') await selectDocsPython()
    return removeDocs(docsHost(), asDocsId(id))
  })
  ipcMain.handle(IPC.docsSearch, async (_event, query: unknown, only: unknown) => {
    if (pythonSelection) await selectDocsPython()
    return searchAllDocs(docsHost(), asString(query).slice(0, 200), only === undefined || only === null ? undefined : asDocsId(only))
  })
  ipcMain.handle(IPC.docsInspect, async (_event, name: unknown) =>
    inspectPackage((await findTool('python', settings.pythonPath)).path, asString(name), await environment())
  )

  const functionScan = supersede()
  ipcMain.handle(IPC.functionsScan, (event) =>
    localized(() => {
      const outdated = functionScan(event.sender)
      return scanFunctions(requireWorkspace(event.sender), outdated)
    })
  )

  const chooseMain = async (sender: Electron.WebContents, entries: string[]): Promise<string | null> => {
    const owner = BrowserWindow.fromWebContents(sender)
    if (!owner) return null
    const { response } = await dialog.showMessageBox(owner, {
      message: t('java.entry'), buttons: [...entries, t('dialog.cancel')], cancelId: entries.length
    })
    return entries[response] ?? null
  }

  ipcMain.handle(IPC.samplesLoad, (event, source: unknown) => loadSamples(requireWorkspace(event.sender), source))
  ipcMain.handle(IPC.samplesSave, (event, source: unknown, set: unknown, revision: unknown) =>
    saveSamples(requireWorkspace(event.sender), source, set, revision)
  )
  ipcMain.handle(IPC.samplesRun, async (event, raw: unknown) => {
    const state = stateOf(event.sender)
    if (!state?.root) throw new Error('SAMPLES_SOURCE')
    if (state.sampleRun) throw new Error('SAMPLES_BUSY')
    const request = parseSampleRequest(raw)
    const root = state.root
    const controller = new AbortController()
    state.sampleRun = { token: request.token, controller }
    try {
      const file = await sampleSource(root, request.path)
      const extraSources = await Promise.all((request.cppProfile?.sources ?? []).map((path) => sampleSource(root, path)))
      await runSamples(request, {
        extraSources,
        file,
        chooseMain: (entries) => chooseMain(event.sender, entries),
        settings,
        signal: controller.signal,
        notFound: (language, command) => language === 'java' ? t('java.missing') : t('run.notFound', { command, language: LANGUAGE_NAMES[language] }),
        send: (message) => {
          if (state.root === root) sendTo(state, IPC.samplesEvent, message)
        }
      })
    } finally {
      delete state.sampleRun
      // The invoke reply can overtake events. Keep the completion marker in the event stream.
      sendTo(state, IPC.samplesFinished, request.token)
    }
  })
  ipcMain.handle(IPC.samplesStop, (event, token: unknown) => {
    const run = stateOf(event.sender)?.sampleRun
    if (run && run.token === token) run.controller.abort()
  })

  ipcMain.handle(IPC.runStart, (event, request: unknown) => {
    const valid = parseRunRequest(request)
    const root = requireWorkspace(event.sender)
    const sender = event.sender
    return startRun(valid, {
      chooseMain: (entries) => chooseMain(sender, entries),
      root,
      owner: sender.id,
      resolve: (relPath) => localized(() => resolveExistingEntry(root, relPath)),
      settings,
      messages: {
        packageMismatch: (path) => t('java.packageMismatch', { path }),
        notFound: (language, command) =>
          language === 'java' ? t('java.missing') : t('run.notFound', { command, language: LANGUAGE_NAMES[language] }),
        debugMissing: t('debug.missing'),
        compiling: t('run.compiling'),
        checkPassed: t(valid.language === 'c' || valid.language === 'cpp' ? 'run.syntaxPassed' : 'run.checkPassed'),
        missingDefinition: t('run.missingDefinition', {
          language: LANGUAGE_NAMES[valid.language],
          command: t('langMenu.runWithCommand')
        }),
        tooMuchOutput: t('run.tooMuchOutput'),
        failedToStart: (message) => t('run.failedToStart', { message })
      },
      send: (runEvent: RunEvent) => {
        if (!sender.isDestroyed()) sender.send(IPC.runEvent, runEvent)
      }
    })
  })

  ipcMain.handle(IPC.runStop, (_event, id: unknown) => {
    if (typeof id === 'number') stopRun(id)
  })

  ipcMain.handle(IPC.runInput, (event, id: unknown, text: unknown, control: unknown) => {
    if (typeof id === 'number') sendInput(id, typeof text === 'string' ? text : null, control === true, event.sender.id)
  })

  ipcMain.handle(IPC.runTools, () => findTools(settings, true))
  ipcMain.handle(IPC.runChoices, (event, language: unknown) =>
    language === 'python' || language === 'cpp' || language === 'c' || language === 'java' ? toolChoices(language, rootOf(event.sender)) : []
  )

  ipcMain.handle(IPC.kernelSpecs, () => kernelSpecs(settings))
  ipcMain.handle(IPC.kernelNativeStatus, () => nativeKernelStatus(settings))
  ipcMain.handle(IPC.kernelStart, (event, request: unknown) => {
    const { session, path: relPath, kernelName, python, native, inFolder } = (request ?? {}) as Record<string, unknown>
    const root = requireWorkspace(event.sender)
    const sender = event.sender
    // Its window stops it on closing.
    stateOf(sender)?.kernels.add(asString(session))
    return startKernel(
      {
        session: asString(session),
        path: inFolder === true ? '' : asString(relPath),
        inFolder: inFolder === true,
        native: native === 'c' || native === 'cpp' ? native : undefined,
        kernelName: typeof kernelName === 'string' ? kernelName : '',
        // Chosen by the user in the notebook, as a Python can be typed in the settings.
        python: typeof python === 'string' && path.isAbsolute(python) ? python : undefined
      },
      {
        // The scratchpad's notebook runs in the folder itself.
        resolve: (file) => (inFolder === true ? Promise.resolve(root) : localized(() => resolveExistingEntry(root, file))),
        settings,
        messages: {
          notFound: (command) => t('run.notFound', { command, language: 'Python' }),
          javaMissing: t('java.kernelMissing'),
          unavailable: (name) => t('kernel.unavailable', { name }),
          lost: t('kernel.lost'),
          missing: (python) => t('kernel.missing', { python }),
          failedToStart: (message) => t('kernel.failedToStart', { message })
        },
        send: (kernelEvent: KernelEvent) => {
          if (!sender.isDestroyed()) sender.send(IPC.kernelEvent, kernelEvent)
        }
      }
    )
  })
  ipcMain.handle(IPC.kernelExecute, (_event, session: unknown, id: unknown, code: unknown) =>
    executeCell(asString(session), asString(id), asString(code))
  )
  ipcMain.handle(IPC.kernelInput, (_event, session: unknown, value: unknown) =>
    sendKernelInput(asString(session), asString(value))
  )
  ipcMain.handle(IPC.kernelInterrupt, (_event, session: unknown) => interruptKernel(asString(session)))
  ipcMain.handle(IPC.kernelRestart, (_event, session: unknown) => restartKernel(asString(session)))
  ipcMain.handle(IPC.kernelStop, (_event, session: unknown) => stopKernel(asString(session)))

  /** What LaTeX builds need to know, sending their events to `sender`. */
  const texContext = (sender: Electron.WebContents): TexContext => {
    const root = requireWorkspace(sender)
    return {
      root,
      owner: sender.id,
      settings,
      buildBase: path.join(app.getPath('userData'), 'latex-build'),
      resolve: (relPath) => localized(() => resolveInside(root, relPath)),
      messages: {
        notFound: (command) => t('tex.notFound', { command }),
        rootNotFound: (file) => t('tex.rootNotFound', { file }),
        failedToStart: (message) => t('run.failedToStart', { message })
      },
      send: (texEvent: TexEvent) => {
        if (!sender.isDestroyed()) sender.send(IPC.texEvent, texEvent)
      }
    }
  }

  ipcMain.handle(IPC.texBuild, (event, file: unknown, manual: unknown) =>
    buildTex(asString(file), texContext(event.sender), manual !== false)
  )

  ipcMain.handle(IPC.texToPdf, (event, file: unknown, line: unknown) =>
    texToPdf(asString(file), asNumber(line), texContext(event.sender)).catch(() => null)
  )

  ipcMain.handle(IPC.texToSource, (event, pdf: unknown, page: unknown, x: unknown, y: unknown) =>
    texToSource(asString(pdf), asNumber(page), asNumber(x), asNumber(y), texContext(event.sender)).catch(() => null)
  )

  ipcMain.handle(IPC.texStop, async (event, root: unknown) => {
    if (typeof root !== 'string') return
    const workspace = requireWorkspace(event.sender)
    const absolute = await localized(() => resolveInside(workspace, root)).catch(() => null)
    if (absolute) stopTexBuild(absolute)
  })

  ipcMain.handle(IPC.texTool, () => findTexTool(settings))
  ipcMain.handle(IPC.environmentCheck, () => checkEnvironment(settings))

  ipcMain.handle(IPC.terminalCreate, async (event, cols: unknown, rows: unknown, dir: unknown, mode: unknown) => {
    // The terminals live in the panel of an open folder.
    const root = rootOf(event.sender)
    if (root === null) throw new Error('No folder is open.')
    const cwd =
      typeof dir === 'string' && dir !== ''
        ? await localized(() => resolveInside(root, dir)).catch((error) => {
            if (mode && typeof mode === 'object' && 'pythonPath' in mode) throw error
            return root
          })
        : root
    const jdk = mode === 'jshell' ? (await findJdk(settings.javaHome, await environment())).path : null
    if (mode === 'jshell' && !jdk) throw new Error(t('java.missing'))
    let prompt
    let python: string | undefined
    if (mode && typeof mode === 'object' && 'pythonPath' in mode) {
      const request = mode as Partial<import('../shared/terminal').PythonPrompt>
      const selected = settings.pythonPath.trim()
      if (request.root !== root || request.folder !== dir || request.pythonPath !== selected) throw new Error(t('langMenu.python.noPrompt'))
      python = (await findTool('python', selected)).path ?? undefined
      if (!python) throw new Error(t('langMenu.python.noPrompt'))
    } else if (mode !== undefined && mode !== 'jshell') {
      const request = mode as Partial<import('../shared/terminal').NativeConsole> | null
      const runtime = await nativeRuntime(settings, await environment())
      if (!runtime || request?.root !== root || (request.language !== 'c' && request.language !== 'cpp')) {
        throw new Error(t('native.noConsole'))
      }
      const installed = await listSpecs(runtime.program, runtime.env)
      const spec = installed.find((spec) => spec.name === request.kernel && nativeLanguage(spec.language) === request.language)
      if (!spec || rootOf(event.sender) !== root || request.python !== (settings.nativeKernelPython.trim() || settings.pythonPath.trim())) {
        throw new Error(t('native.noConsole'))
      }
      prompt = { ...runtime, kernel: spec.name, label: spec.display }
    }
    // The Jupyter console already has a separate kernel environment.
    // A direct Python PTY never reads shell profiles. Match the PATH that
    // discovered this interpreter and give its environment priority.
    const tools = prompt ? undefined : python
      ? await terminalEnvironment({ ...settings, pythonPath: python }, { ...process.env, PATH: (await environment()).PATH })
      : await terminalEnvironment(settings, process.env)
    if (event.sender.isDestroyed() || rootOf(event.sender) !== root) throw new Error('Workspace changed.')
    return createTerminal({
      ...tools,
      console: prompt,
      python,
      jshell: jdk ? { jdk, classpath: settings.javaClasspath.trim() } : undefined,
      cwd,
      cols: typeof cols === 'number' ? cols : 80,
      rows: typeof rows === 'number' ? rows : 24,
      owner: event.sender.id,
      send: (terminalEvent) => {
        if (!event.sender.isDestroyed()) event.sender.send(IPC.terminalEvent, terminalEvent)
      }
    })
  })
  ipcMain.handle(IPC.javaInstall, async () => {
    await installJavaServer(settings, await environment(), (url, signal) => net.fetch(url, { signal }))
    stopServer('java')
  })
  ipcMain.handle(IPC.lspStart, async (event, language: unknown): Promise<ServerStatus> => {
    if (!settings.languageServices || (language !== 'python' && language !== 'cpp' && language !== 'java')) return Promise.resolve({ available: false, missing: '' })
    const root = rootOf(event.sender)
    if (root === null) return Promise.resolve({ available: false, missing: '' })
    const page = event.sender
    const status = await startServer(page.id, language, {
      root,
      settings,
      send: (which, message) => {
        if (!page.isDestroyed()) page.send(IPC.lspMessage, which, message)
      },
      exited: (which, crashed) => {
        if (!page.isDestroyed()) page.send(IPC.lspExit, which, crashed)
      }
    })
    // clangd may return paths under both the opened folder and its real path.
    if (status.available) {
      const realRoot = await fs.realpath(root).catch(() => root)
      if (realRoot !== root) status.realRoot = realRoot
    }
    return status
  })
  ipcMain.handle(IPC.lspFind, (_event, language: unknown) =>
    language === 'python' || language === 'cpp' || language === 'java' ? findServer(language, settings) : null
  )
  ipcMain.on(IPC.lspSend, (event, language: unknown, message: unknown) => {
    if ((language === 'python' || language === 'cpp' || language === 'java') && typeof message === 'string') sendToServer(event.sender.id, language, message)
  })
  ipcMain.on(IPC.terminalAck, (_event, id: unknown, length: unknown) => {
    if (typeof id === 'number' && typeof length === 'number') acknowledgeTerminal(id, length)
  })
  ipcMain.on(IPC.terminalWrite, (_event, id: unknown, data: unknown) => {
    if (typeof id === 'number' && typeof data === 'string') writeTerminal(id, data)
  })
  ipcMain.on(IPC.terminalResize, (_event, id: unknown, cols: unknown, rows: unknown) => {
    if (typeof id === 'number' && typeof cols === 'number' && typeof rows === 'number') resizeTerminal(id, cols, rows)
  })
  ipcMain.on(IPC.terminalKill, (_event, id: unknown) => {
    if (typeof id === 'number') killTerminal(id)
  })

  ipcMain.on(IPC.snippetsGet, (event) => {
    event.returnValue = snippetStore?.current() ?? describeSnippets('', '').state
  })
  ipcMain.handle(IPC.snippetsSave, async (_event, source: unknown, variables: unknown) => {
    if (!snippetStore) throw new Error('Snippets are not ready')
    const state = await snippetStore.save(asString(source), asString(variables))
    for (const window of BrowserWindow.getAllWindows()) window.webContents.send(IPC.snippetsChanged, state)
    return state
  })
  ipcMain.handle(IPC.snippetsCheck, (_event, source: unknown, variables: unknown) =>
    describeSnippets(asString(source), asString(variables)).state
  )
  ipcMain.on(IPC.snippetsCall, (event, index: unknown, args: unknown) => {
    const call = args as { kind?: unknown } | null
    const valid =
      typeof index === 'number' &&
      call !== null &&
      typeof call === 'object' &&
      (call.kind === 'match' || call.kind === 'visual')
    event.returnValue = valid && snippetStore ? snippetStore.call(index, args as Parameters<SnippetStore['call']>[1]) : null
  })
  ipcMain.handle(IPC.snippetsImport, async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender)
    if (!owner) return null
    const result = await dialog.showOpenDialog(owner, {
      title: t('snippets.import.title'),
      buttonLabel: t('snippets.import.button'),
      properties: ['openFile', 'showHiddenFiles'],
      filters: [
        { name: t('snippets.import.filter'), extensions: ['json', 'js', 'txt'] },
        { name: t('snippets.import.all'), extensions: ['*'] }
      ]
    })
    const picked = result.filePaths[0]
    if (result.canceled || !picked) return null
    try {
      return await readImport(picked)
    } catch (error) {
      if (error instanceof ImportError && error.code === 'noSnippets') throw new Error(t('snippets.import.none'))
      throw new Error(t('snippets.import.unreadable', { name: baseName(picked) }))
    }
  })

  ipcMain.on(IPC.menuContext, (event, context: unknown) => {
    const state = stateOf(event.sender)
    if (!state) return
    const next = asMenuContext(context)
    const before = state.menuContext
    if (JSON.stringify(next) === JSON.stringify(before)) return
    state.menuContext = next
    if (next.language === 'python' && !pythonsFound.has(pythonKey(state.root))) lookForPythons(state.root)
    refreshWindowMenu(state)
  })
  ipcMain.on(IPC.menuPopupLanguage, (event) => {
    const state = stateOf(event.sender)
    if (!state) return
    const menus = currentLanguageMenus(state)
    const items = menus.length === 1 ? menus[0].items : menus.map(({ label, items }): MenuSpec => ({ kind: 'submenu', label, items }))
    if (items.length) Menu.buildFromTemplate(menuTemplate(items, state)).popup({ window: state.window })
  })
  ipcMain.on(IPC.menuBar, (event) => {
    const state = stateOf(event.sender)
    if (!isMac && state) refreshWindowMenu(state)
  })
  ipcMain.on(IPC.menuChoose, (event, id: unknown) => {
    const state = stateOf(event.sender)
    if (isMac || !state || state !== frontWindow() || typeof id !== 'number') return
    const item = titleCommand(Menu.getApplicationMenu()?.items ?? [], id)
    if (item) chooseMenuItem(item, state.window)
  })
  ipcMain.handle(IPC.menuEntries, (event) => {
    const menu = Menu.getApplicationMenu()
    if (!menu) return []
    const { entries, items } = menuEntries(menu.items, process.platform)
    paletteItems.set(event.sender.id, items)
    return entries
  })
  ipcMain.on(IPC.menuRun, (event, id: unknown) => {
    const item = paletteItems.get(event.sender.id)?.get(asString(id)) as Electron.MenuItem | undefined
    const window = BrowserWindow.fromWebContents(event.sender)
    if (item && window) chooseMenuItem(item, window)
  })
  ipcMain.handle(IPC.formatterAvailable, (_event, language: unknown) => {
    if (language !== 'python' && language !== 'cpp') return false
    return hasFormatter(language, settings)
  })
  ipcMain.handle(IPC.codeFormat, async (event, language: unknown, text: unknown, file: unknown) => {
    if (language !== 'python' && language !== 'cpp') throw new TypeError('Unknown language')
    const absolute = await localized(() => resolveInside(requireWorkspace(event.sender), asString(file)))
    return formatCode(language, asString(text), absolute, settings)
  })
  ipcMain.handle(IPC.codeTexdoc, (_event, name: unknown) => openTexdoc(asString(name)))
  ipcMain.handle(IPC.dictionaryLookUp, (_event, word: unknown) => lookUpWord(asString(word)))
  // macOS's own dictionary, for what is selected in the window, as Look Up shows it.
  ipcMain.handle(IPC.dictionaryShowDefinition, (event) => {
    if (process.platform !== 'darwin') return false
    event.sender.showDefinitionForSelection()
    return true
  })

  ipcMain.handle(IPC.askUnsaved, async (event, files: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    const names = Array.isArray(files) ? files.filter((item): item is string => typeof item === 'string') : []
    if (!window || names.length === 0) return 'cancel'
    // A window closing waits for the answer, however long it takes.
    windows.get(event.sender.id)?.holdClose?.()
    return askUnsaved(window, names)
  })

  ipcMain.handle(IPC.contextMenu, (event, items: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window || !Array.isArray(items)) return null
    return showContextMenu(window, items as ContextMenuItem[])
  })
}

/** Shows a native menu at the pointer and resolves to the id of the chosen item. */
function showContextMenu(window: BrowserWindow, items: ContextMenuItem[]): Promise<string | null> {
  return new Promise((resolve) => {
    Menu.buildFromTemplate(contextTemplate(items, resolve)).popup({
      window,
      // Closing the menu can be reported just before the click on an item,
      // so give the click a moment to win.
      callback: () => setTimeout(() => resolve(null), 100)
    })
  })
}

const CONTEXT_ROLES = new Set(['cut', 'copy', 'paste', 'selectAll'])

/** The items of a context menu from the page, which crosses a process boundary. */
function contextTemplate(items: unknown, choose: (id: string) => void, depth = 0): MenuItemConstructorOptions[] {
  if (!Array.isArray(items) || depth > 4) return []
  return items.flatMap((value): MenuItemConstructorOptions[] => {
    if (typeof value !== 'object' || value === null) return []
    const item = value as Record<string, unknown>
    if (item.type === 'separator') return [{ type: 'separator' }]
    const label = String(item.label ?? '')
    const enabled = item.enabled !== false
    const shown =
      typeof item.accelerator === 'string' && item.accelerator
        ? { accelerator: item.accelerator, registerAccelerator: false }
        : {}
    if (Array.isArray(item.items)) {
      return [{ label, enabled, submenu: contextTemplate(item.items, choose, depth + 1) }]
    }
    if (typeof item.role === 'string' && CONTEXT_ROLES.has(item.role)) {
      return [{ role: item.role as 'cut' | 'copy' | 'paste' | 'selectAll', label, enabled, ...shown }]
    }
    if (typeof item.id !== 'string') return []
    const id = item.id
    return [
      {
        label,
        enabled,
        ...(typeof item.checked === 'boolean'
          ? { type: item.radio === true ? ('radio' as const) : ('checkbox' as const), checked: item.checked }
          : {}),
        ...shown,
        click: () => choose(id)
      }
    ]
  })
}

/** The Cut, Copy and Paste menu for a right-click on text. */
function showEditMenu(window: BrowserWindow, params: Electron.ContextMenuParams): void {
  const { editFlags } = params
  const template: MenuItemConstructorOptions[] = params.isEditable
    ? [
        { role: 'cut', label: t('menu.cut'), enabled: editFlags.canCut },
        { role: 'copy', label: t('menu.copy'), enabled: editFlags.canCopy },
        { role: 'paste', label: t('menu.paste'), enabled: editFlags.canPaste },
        { type: 'separator' },
        { role: 'selectAll', label: t('menu.selectAll'), enabled: editFlags.canSelectAll }
      ]
    : params.selectionText.trim()
      ? [{ role: 'copy', label: t('menu.copy') }]
      : []
  if (template.length > 0) Menu.buildFromTemplate(template).popup({ window })
}

/** Runs a file operation and puts its known errors into the interface language. */
async function localized<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation()
  } catch (error) {
    if (error instanceof WorkspaceError) throw new Error(t(`error.${error.code}`))
    throw error
  }
}

/** Checks a run request from the page, which crosses a process boundary. */
function parseRunRequest(value: unknown): RunRequest {
  const input = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  const source = (typeof input.source === 'object' && input.source !== null
    ? input.source
    : {}) as Record<string, unknown>
  const language =
    input.language === 'java' || input.language === 'cpp' || input.language === 'c' || input.language === 'python' ? input.language : null
  const action = input.action === 'check' ? 'check' : input.action === 'run' ? 'run' : null
  if (!language || !action) throw new TypeError('Unknown language or action')
  if (source.kind === 'file') {
    const breakpoints = source.breakpoints === undefined ? undefined : breakpointLines(source.breakpoints)
    if (breakpoints === null || (breakpoints && (action !== 'run' || /\.jsh$/i.test(asString(source.path))))) {
      throw new TypeError('Invalid source breakpoints')
    }
    const javaRoot = language === 'java' && typeof input.javaRoot === 'string' ? input.javaRoot : undefined
    const path = asString(source.path)
    const cppProfile = language === 'cpp' ? parseProfile(path, input.cppProfile) : undefined
    return { language, action, source: { kind: 'file', path, breakpoints }, javaRoot, cppProfile }
  }
  if (source.kind === 'block' && typeof source.line === 'number') {
    return {
      language,
      action,
      source: {
        kind: 'block',
        note: asString(source.note),
        line: source.line,
        code: asString(source.code),
        ...(language === 'java' && Array.isArray(source.helpers)
          ? { helpers: source.helpers.map((item) => ({ code: asString(item.code), line: asNumber(item.line) })) } : {})
      }
    }
  }
  if (source.kind === 'draft') return { language, action, source: { kind: 'draft', code: asString(source.code) } }
  throw new TypeError('Unknown source')
}

function asNumber(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError('Expected a number')
  return value
}

function asString(value: unknown): string {
  if (typeof value !== 'string') throw new TypeError('Expected a string')
  return value
}

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------

/** The panels of the sidebar, in the order the sidebar shows them. */
const SIDEBAR_PANELS: [MenuCommand, MessageKey][] = [
  ['show-files', 'menu.showFiles'],
  ['show-outline', 'menu.outline'],
  ['show-links', 'menu.links'],
  ['show-formulas', 'menu.showFormulas'],
  ['show-constants', 'menu.showConstants'],
  ['show-chemistry', 'menu.showChemistry'],
  ['show-functions', 'menu.showFunctions'],
  ['show-variables', 'menu.showVariables'],
  ['show-problems', 'menu.showProblems'],
  ['show-timer', 'menu.showTimer'],
  ['show-tasks', 'menu.showTasks'],
  ['show-web', 'menu.showWeb'],
  ['show-samples', 'samples.title'],
  ['show-cards', 'cards.title'],
  ['show-tablet', 'ipad.title']
]

/** Sends a command of the menus to the page of `target`, or of the window in front. */
function sendMenuCommand(command: MenuCommand, target?: WindowState | null): void {
  const state = target ?? frontWindow()
  if (state) sendTo(state, IPC.menuCommand, command)
}

/** The Pythons found on this computer, once looked for, by the folder they were looked for in. */
const pythonsFound = new Map<string, PythonChoice[]>()
/** The searches under way, by folder. A search that is dropped meanwhile is not kept when it ends. */
const pythonSearches = new Map<string, Promise<PythonChoice[]>>()

/** The key of a folder in the Pythons found: a virtual environment of the folder is among them. */
function pythonKey(root: string | null): string {
  return root ?? ''
}

function asMenuContext(value: unknown): MenuContext {
  const input = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  return {
    language: MENU_LANGUAGES.find((language) => language === input.language) ?? null,
    mode: EDITING_MODES.find((mode) => mode === input.mode) ?? null,
    nativeNotebook: input.language === 'notebook' && (input.nativeNotebook === 'c' || input.nativeNotebook === 'cpp') ? input.nativeNotebook : undefined,
    jshellScript: input.language === 'java' && input.jshellScript === true,
    javaNotebook: input.language === 'notebook' && input.javaNotebook === true,
    onRunnableFence: input.language === 'markdown' && input.onRunnableFence === true,
    unknownKernel: input.language === 'notebook' && input.unknownKernel === true,
    cell: input.cell === 'markdown' || input.cell === 'raw' || input.cell === 'code' ? input.cell : undefined,
    cellStyle: EDITING_MODES.find((mode) => mode === input.cellStyle && !isReadingMode(mode)),
    target: typeof input.target === 'number' ? input.target : undefined,
    code: parseCodeContext(input.code)
  }
}

function lookForPythons(root: string | null): void {
  const key = pythonKey(root)
  if (pythonSearches.has(key)) return
  const search = findPythons(root).catch((error: unknown) => {
    console.error('Could not look for Pythons:', error)
    return [] as PythonChoice[]
  })
  pythonSearches.set(key, search)
  void search.then((found) => {
    // A new search was asked for meanwhile.
    if (pythonSearches.get(key) !== search) return
    pythonsFound.set(key, found)
    pythonSearches.delete(key)
    refreshMenu()
  })
}

/** A click from the title bar or palette, with the original window as the target. */
function chooseMenuItem(item: Electron.MenuItem, window: BrowserWindow): void {
  if (item.role && runRole(item.role, window, window.webContents)) return
  // A browser tab or sidebar web page owns its selection in a separate renderer.
  // Editing roles follow that page only when this window hosts it.
  const role = item.role?.toLowerCase()
  if (role === 'cut' || role === 'copy' || role === 'paste' || role === 'undo' || role === 'redo' || role === 'selectall') {
    const focused = webContents.getFocusedWebContents()
    if (focused?.hostWebContents === window.webContents) {
      window.webContents.send(BROWSER_IPC.key, focused.id, role === 'selectall' ? 'selectAll' : role)
      return
    }
  }
  item.click({ triggeredByAccelerator: false }, window, window.webContents)
}

/**
 * Carries out a role of the menus that the command palette lists, on a
 * window: what a click on the item in the menu bar does. False for a role
 * it does not know, which is left to the item.
 */
function runRole(role: string, window: BrowserWindow, contents: Electron.WebContents): boolean {
  switch (role.toLowerCase()) {
    case 'about':
      app.showAboutPanel()
      return true
    case 'quit':
      app.quit()
      return true
    case 'hide':
      if (isMac) app.hide()
      return true
    case 'hideothers':
      if (isMac) Menu.sendActionToFirstResponder('hideOtherApplications:')
      return true
    case 'unhide':
      if (isMac) Menu.sendActionToFirstResponder('unhideAllApplications:')
      return true
    case 'close':
      window.close()
      return true
    case 'minimize':
      window.minimize()
      return true
    case 'zoom':
      if (window.isMaximized()) window.unmaximize()
      else window.maximize()
      return true
    case 'togglefullscreen':
      window.setFullScreen(!window.isFullScreen())
      return true
    case 'resetzoom':
      contents.setZoomLevel(0)
      return true
    case 'zoomin':
      contents.setZoomLevel(contents.getZoomLevel() + 0.5)
      return true
    case 'zoomout':
      contents.setZoomLevel(contents.getZoomLevel() - 0.5)
      return true
    case 'reload':
      contents.reload()
      return true
    case 'toggledevtools':
      contents.toggleDevTools()
      return true
    default:
      return false
  }
}

/** The menu items the command palette of each page listed last, by the page's id and the item's place. */
const paletteItems = new Map<number, Map<string, MenuItemLike>>()

let menuRefresh: NodeJS.Immediate | null = null

/** A restored background window needs its own headings even before it first gets focus. */
function refreshWindowMenu(state: WindowState): void {
  if (state === frontWindow()) refreshMenu()
  else if (!isMac) sendTo(state, IPC.menuBar, titleMenu(buildMenu(state).items))
}

/** Builds the menu bar again, once for a burst of changes. */
function refreshMenu(): void {
  menuRefresh ??= setImmediate(() => {
    menuRefresh = null
    const menu = buildMenu()
    Menu.setApplicationMenu(menu)
    const front = frontWindow()
    // The palette follows availability changes too, including on macOS with its native title bar.
    if (front) sendTo(front, IPC.menuBar, isMac ? [] : titleMenu(menu.items))
  })
}

/** The language menu of a window: of the language of the file in front in it. */
function currentLanguageMenus(state: WindowState | null): ReturnType<typeof languageMenus> {
  return languageMenus({
    context: state?.menuContext ?? NO_MENU_CONTEXT,
    settings,
    t,
    locale,
    platform: process.platform,
    pythons: pythonsFound.get(pythonKey(state?.root ?? null)) ?? null
  })
}

const NO_MENU_CONTEXT: MenuContext = { language: null, mode: null }

/**
 * Turns the description of a language menu into Electron's menu items,
 * whose commands go to `target`, or else to the window in front.
 */
function menuTemplate(items: MenuSpec[], target?: WindowState): MenuItemConstructorOptions[] {
  const context = target?.menuContext
  return items.map((spec): MenuItemConstructorOptions => {
    if (spec.kind === 'separator') return { type: 'separator' }
    if (spec.kind === 'submenu') return { label: spec.label, submenu: menuTemplate(spec.items, target) }
    return {
      id: 'stemma:' + spec.command,
      label: spec.label,
      type: spec.type,
      checked: spec.checked,
      enabled: spec.enabled,
      accelerator: spec.accelerator,
      // The editor or another menu answers these keys already.
      registerAccelerator: spec.shownOnly ? false : undefined,
      click: () => {
        const state = target ?? frontWindow()
        if (target && (target.menuContext !== context || frontWindow() !== target)) return
        if (spec.command === 'lang:python-refresh') {
          const root = state?.root ?? null
          pythonsFound.delete(pythonKey(root))
          pythonSearches.delete(pythonKey(root))
          refreshMenu()
          lookForPythons(root)
          return
        }
        sendMenuCommand(spec.command as MenuCommand, state)
      }
    }
  })
}

/** The keys of a shortcut, from the table of shortcuts, for this computer. */
function keys(id: string, digit?: number): string {
  return accelerator(id, process.platform, digit)
}

/** The File menu's list of recent folders. */
function recentMenu(): MenuItemConstructorOptions[] {
  const items: MenuItemConstructorOptions[] = recentFolders.map((folder) => ({
    // An & would be taken for a mnemonic on Windows and Linux.
    label: `${path.basename(folder) || folder}  —  ${shortPath(folder)}`.replace(/&/g, '&&'),
    click: () => void requestFolder(folder)
  }))
  if (items.length === 0) items.push({ label: t('menu.noRecent'), enabled: false })
  items.push(
    { type: 'separator' },
    { label: t('menu.clearRecent'), enabled: recentFolders.length > 0, click: () => void forgetRecent(null) }
  )
  return items
}

/** A path as the menus show it, with the home folder as ~. */
function shortPath(folder: string): string {
  const home = app.getPath('home')
  return folder === home || folder.startsWith(home + path.sep) ? `~${folder.slice(home.length)}` : folder
}

function buildMenu(front = frontWindow()): Menu {
  const context = front?.menuContext ?? NO_MENU_CONTEXT
  const notebook = context.language === 'notebook'
  const note = context.language === 'markdown'
  const reading = (note || notebook) && context.mode !== null && isReadingMode(context.mode)
  const canRun = !reading && (!note || context.code?.scope === 'block' || context.onRunnableFence) && (!notebook || context.cell !== 'raw')
  const canFormat = context.code && !context.code.readOnly && context.code.scope !== 'example' && !reading
  const formatLabel = context.code?.scope === 'cell' ? 'codeMenu.formatCell' : 'codeMenu.formatBlock'
  const inSandbox = isSandbox(front?.root ?? null)
  const settingsItem: MenuItemConstructorOptions = {
    label: t('menu.settings'),
    accelerator: keys('settings'),
    click: () => sendMenuCommand('settings')
  }
  const name = app.name
  // The About panel names the copyright holder and the license, in the
  // interface's language; set again whenever the menu is, since that follows it.
  app.setAboutPanelOptions({
    copyright: `Copyright © 2026 Xiaocheng Zhu\n${t('about.license')}`,
    website: 'https://github.com/Driver066/stemma'
  })
  // On macOS, Settings belongs in the application menu.
  const appMenu: MenuItemConstructorOptions = {
    label: name,
    submenu: [
      { role: 'about', label: t('menu.about', { name }) },
      { type: 'separator' },
      settingsItem,
      { type: 'separator' },
      { role: 'services', label: t('menu.services') },
      { type: 'separator' },
      { role: 'hide', label: t('menu.hide', { name }) },
      { role: 'hideOthers', label: t('menu.hideOthers') },
      { role: 'unhide', label: t('menu.showAll') },
      { type: 'separator' },
      { role: 'quit', label: t('menu.quitApp', { name }) }
    ]
  }
  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [appMenu] : []),
    {
      label: t('menu.file'),
      submenu: [
        {
          label: t('menu.newFile'),
          accelerator: keys('new-file'),
          click: () => sendMenuCommand('new-file')
        },
        {
          label: t('menu.newWindow'),
          accelerator: keys('new-window'),
          click: () => createWindow(null)
        },
        {
          label: t('menu.quickCapture'),
          // Shown, but answered by the key registered with the system, from any app.
          accelerator: settings.quickCapture ? settings.quickCaptureKey : undefined,
          registerAccelerator: false,
          click: () => openQuickCapture()
        },
        {
          label: t('tasks.addHere'),
          enabled: !!front?.root,
          click: () => sendMenuCommand('add-task-here')
        },
        { type: 'separator' },
        {
          label: t('menu.openFolder'),
          accelerator: keys('open-folder'),
          click: () => {
            // With every window closed, as macOS allows, a new one picks the folder.
            if (frontWindow()) sendMenuCommand('open-folder')
            else createWindow(null, { command: 'open-folder' })
          }
        },
        {
          label: t('menu.openRecent'),
          submenu: recentMenu()
        },
        {
          label: t(inSandbox ? 'menu.sandboxHome' : 'menu.openSandbox'),
          click: () => sendMenuCommand('open-sandbox', front)
        },
        ...(inSandbox ? [
          { label: t('menu.sandboxPath'), click: () => sendMenuCommand('sandbox-learning-path', front) },
          { label: t('menu.copySandbox'), click: () => sendMenuCommand('copy-sandbox', front) },
          { label: t('menu.resetSandbox'), click: () => sendMenuCommand('reset-sandbox', front) }
        ] : []),
        {
          label: t('menu.goToFile'),
          accelerator: keys('quick-open'),
          click: () => sendMenuCommand('quick-open')
        },
        {
          label: t('menu.searchContents'),
          accelerator: keys('search-contents'),
          click: () => sendMenuCommand('search-contents')
        },
        {
          label: t('menu.replaceInFiles'),
          accelerator: keys('replace-in-files'),
          click: () => sendMenuCommand('replace-in-files')
        },
        {
          label: t('menu.newBrowserTab'),
          accelerator: keys('new-browser-tab'),
          click: () => sendMenuCommand('new-browser-tab')
        },
        {
          label: t('menu.clipPage'),
          click: () => sendMenuCommand('clip-web-page')
        },
        { type: 'separator' },
        {
          label: t('menu.save'),
          accelerator: keys('save'),
          click: () => sendMenuCommand('save')
        },
        {
          label: t('menu.saveAll'),
          click: () => sendMenuCommand('save-all')
        },
        {
          label: t('menu.exportPdf'),
          click: () => sendMenuCommand('export-pdf')
        },
        {
          label: t('menu.exportWord'),
          click: () => sendMenuCommand('export-word')
        },
        {
          label: t('menu.pdfTools'),
          click: () => sendMenuCommand('open-pdf-tools')
        },
        {
          label: t('menu.exportTex'),
          click: () => sendMenuCommand('export-tex')
        },
        {
          label: t('menu.exportTexBuild'),
          click: () => sendMenuCommand('export-tex-build')
        },
        {
          label: t('menu.exportNotebook'),
          click: () => sendMenuCommand('export-notebook')
        },
        {
          label: t('menu.fileHistory'),
          click: () => sendMenuCommand('file-history')
        },
        { type: 'separator' },
        ...(isMac ? [] : [settingsItem, { type: 'separator' } as MenuItemConstructorOptions]),
        { role: 'close', label: t('menu.closeWindow') },
        ...(isMac ? [] : [{ role: 'quit', label: t('menu.quit') } as MenuItemConstructorOptions])
      ]
    },
    {
      label: t('menu.edit'),
      submenu: [
        { role: 'undo', label: t('menu.undo') },
        { role: 'redo', label: t('menu.redo') },
        { type: 'separator' },
        { role: 'cut', label: t('menu.cut') },
        { role: 'copy', label: t('menu.copy') },
        { role: 'paste', label: t('menu.paste') },
        { role: 'selectAll', label: t('menu.selectAll') },
        { type: 'separator' },
        ...(!notebook && !note && !context.jshellScript || canFormat ? [{
          id: canFormat ? 'stemma:lang:code:format' : 'stemma:format-code',
          label: t(canFormat ? formatLabel : 'menu.formatCode'),
          enabled: !canFormat || context.code?.formatter === 'ready',
          accelerator: keys('format-code'),
          click: () => sendMenuCommand('format-code')
        }] : []),
        ...(!notebook && !reading ? [{ label: t('menu.cjkSpacing'), click: () => sendMenuCommand('cjk-spacing') }] : []),
        { type: 'separator' },
        { label: t('menu.lookUp'), accelerator: keys('look-up'), click: () => sendMenuCommand('look-up') },
        { label: t('menu.synonyms'), accelerator: keys('synonyms'), click: () => sendMenuCommand('show-synonyms') },
        { label: t('menu.readAloud'), accelerator: keys('read-aloud'), click: () => sendMenuCommand('read-aloud') },
        { type: 'separator' },
        {
          label: t('menu.evaluateMath'),
          accelerator: keys('evaluate-math'),
          click: () => sendMenuCommand('evaluate-math')
        },
        {
          label: t('menu.symbolic'),
          submenu: [
            { label: t('menu.symbolic.simplify'), accelerator: keys('symbolic-simplify'), click: () => sendMenuCommand('symbolic-simplify') },
            { label: t('menu.symbolic.expand'), click: () => sendMenuCommand('symbolic-expand') },
            { label: t('menu.symbolic.factor'), click: () => sendMenuCommand('symbolic-factor') },
            { type: 'separator' },
            { label: t('menu.symbolic.diff'), click: () => sendMenuCommand('symbolic-diff') },
            { label: t('menu.symbolic.integrate'), click: () => sendMenuCommand('symbolic-integrate') },
            { label: t('menu.symbolic.definite'), click: () => sendMenuCommand('symbolic-definite') },
            { label: t('menu.symbolic.series'), click: () => sendMenuCommand('symbolic-series') },
            { label: t('menu.symbolic.solve'), click: () => sendMenuCommand('symbolic-solve') },
            { label: t('menu.symbolic.analyze'), click: () => sendMenuCommand('symbolic-analyze') },
            { type: 'separator' },
            {
              label: t('menu.symbolic.matrix'),
              submenu: MATRIX_MENU.map((name): MenuItemConstructorOptions => {
                if (name === null) return { type: 'separator' }
                const entry = symbolicEntry(name)
                return { label: t(entry.label), click: () => sendMenuCommand(entry.command as MenuCommand) }
              })
            },
            { type: 'separator' },
            { label: t('menu.symbolic.lagrange'), click: () => sendMenuCommand('symbolic-lagrange') },
            { label: t('menu.symbolic.hamilton'), click: () => sendMenuCommand('symbolic-hamilton') },
            { type: 'separator' },
            { label: t('menu.symbolic.minpoly'), click: () => sendMenuCommand('symbolic-minpoly') },
            { label: t('menu.symbolic.galois'), click: () => sendMenuCommand('symbolic-galois') },
            { label: t('menu.cayleyTable'), click: () => sendMenuCommand('cayley-table') }
          ]
        },
        {
          label: t('menu.plotMath'),
          accelerator: keys('plot-math'),
          click: () => sendMenuCommand('plot-math')
        },
        {
          label: t('menu.ocr'),
          submenu: [
            { label: t('menu.ocr.screenshot'), accelerator: keys('ocr-screenshot'), click: () => sendMenuCommand('ocr-screenshot') },
            { label: t('menu.ocr.clipboard'), click: () => sendMenuCommand('ocr-clipboard') },
            { label: t('menu.ocr.open'), click: () => sendMenuCommand('ocr-open') }
          ]
        },
        ...(!notebook && !reading ? [{ label: t('menu.insertTemplate'), click: () => sendMenuCommand('insert-template') }] : [])
      ]
    },
    {
      label: t('menu.view'),
      submenu: [
        {
          label: t('menu.commandPalette'),
          accelerator: keys('command-palette'),
          click: () => sendMenuCommand('command-palette')
        },
        { type: 'separator' },
        {
          label: t('nav.back'),
          accelerator: keys('navigate-back'),
          click: () => sendMenuCommand('navigate-back')
        },
        {
          label: t('nav.forward'),
          accelerator: keys('navigate-forward'),
          click: () => sendMenuCommand('navigate-forward')
        },
        {
          label: t('nav.lastEdit'),
          accelerator: keys('navigate-last-edit'),
          click: () => sendMenuCommand('navigate-last-edit')
        },
        { type: 'separator' },
        {
          label: t('menu.toggleSidebar'),
          accelerator: keys('toggle-sidebar'),
          click: () => sendMenuCommand('toggle-sidebar')
        },
        { type: 'separator' },
        {
          label: t('menu.focusMode'),
          type: 'checkbox',
          checked: settings.focusMode,
          accelerator: keys('focus-mode'),
          click: () => void changeSettings({ focusMode: !settings.focusMode })
        },
        {
          label: t('menu.focusUnit'),
          submenu: FOCUS_UNITS.map(
            (unit): MenuItemConstructorOptions => ({
              label: t(`focus.unit.${unit}`),
              type: 'radio',
              checked: settings.focusUnit === unit,
              // Choosing what to focus on is choosing to focus.
              click: () => void changeSettings({ focusMode: true, focusUnit: unit })
            })
          )
        },
        {
          label: t('menu.focusUnitNext'),
          accelerator: keys('focus-unit'),
          // Turns focus mode on as it is when it is off, and goes to the next unit when it is on.
          click: () =>
            void changeSettings(settings.focusMode ? { focusUnit: nextFocusUnit(settings.focusUnit) } : { focusMode: true })
        },
        {
          label: t('menu.typewriterScroll'),
          type: 'checkbox',
          checked: settings.typewriterScroll,
          click: () => void changeSettings({ typewriterScroll: !settings.typewriterScroll })
        },
        { type: 'separator' },
        ...SIDEBAR_PANELS.map(
          ([command, label], index): MenuItemConstructorOptions => ({
            label: t(label),
            // The digits run out after nine.
            accelerator: index < 9 ? keys('sidebar-panel', index + 1) : undefined,
            click: () => sendMenuCommand(command)
          })
        ),
        {
          label: t('menu.searchFormulas'),
          accelerator: keys('formulas'),
          click: () => sendMenuCommand('formulas')
        },
        { type: 'separator' },
        {
          label: t('menu.toggleDrafts'),
          accelerator: keys('toggle-drafts'),
          click: () => sendMenuCommand('toggle-drafts')
        },
        ...DRAFT_IDS.map(
          (id): MenuItemConstructorOptions => ({
            label: t(DRAFT_LABELS[id]),
            accelerator: keys('draft-tab', draftDigit(id)),
            click: () => sendMenuCommand(`show-draft-${id}`)
          })
        ),
        { type: 'separator' },
        {
          label: t('menu.openView'),
          accelerator: keys('open-view'),
          click: () => sendMenuCommand('open-view')
        },
        { type: 'separator' },
        {
          label: t('menu.docs'),
          accelerator: keys('docs-open'),
          click: () => sendMenuCommand('docs-open')
        },
        { type: 'separator' },
        { role: 'resetZoom', label: t('menu.actualSize') },
        { role: 'zoomIn', label: t('menu.zoomIn') },
        { role: 'zoomOut', label: t('menu.zoomOut') },
        { type: 'separator' },
        { role: 'togglefullscreen', label: t('menu.fullScreen') },
        ...(app.isPackaged
          ? []
          : ([
              { type: 'separator' },
              { role: 'reload', label: t('menu.reload') },
              { role: 'toggleDevTools', label: t('menu.devTools') }
            ] as MenuItemConstructorOptions[]))
      ]
    },
    ...currentLanguageMenus(front).map((menu) => ({ label: menu.label, submenu: menuTemplate(menu.items, front ?? undefined) })),
    {
      label: t('menu.run'),
      submenu: [
        ...(!canRun ? [] : [{
          id: 'stemma:' + (notebook ? 'lang:nb:run' : note ? 'lang:code:run' : 'run'),
          label: t(context.jshellScript ? 'java.script' : notebook && context.cell === 'markdown' ? 'codeMenu.render' : runLabels(context.language).run),
          accelerator: keys('run'),
          click: () => sendMenuCommand('run')
        }]),
        ...(!canRun || notebook || context.jshellScript ? [] : [{
          id: 'stemma:' + (note ? 'lang:code:check' : 'check'),
          label: t(runLabels(context.language).check),
          accelerator: keys('check'),
          click: () => sendMenuCommand('check')
        }]),
        {
          label: t('menu.stopRun'),
          accelerator: keys('stop-run'),
          click: () => sendMenuCommand('stop-run')
        },
        { type: 'separator' },
        {
          label: t('menu.toggleOutput'),
          accelerator: keys('toggle-output'),
          click: () => sendMenuCommand('toggle-output')
        }
      ]
    },
    {
      label: t('menu.terminal'),
      submenu: [
        {
          label: t('menu.newTerminal'),
          accelerator: keys('new-terminal'),
          click: () => sendMenuCommand('new-terminal')
        },
        {
          label: t('menu.toggleTerminal'),
          accelerator: keys('toggle-terminal'),
          click: () => sendMenuCommand('toggle-terminal')
        }
      ]
    },
    {
      // The window role lets macOS add its own window list to this menu.
      role: 'window',
      label: t('menu.window'),
      submenu: [
        { role: 'minimize', label: t('menu.minimize') },
        { role: 'zoom', label: t('menu.zoomWindow') }
      ]
    },
    {
      // The help role gives macOS's search of the menus a place.
      role: 'help',
      label: t('menu.help'),
      submenu: [
        {
          label: t('menu.manual'),
          accelerator: keys('open-manual'),
          click: () => sendMenuCommand('open-manual')
        },
        {
          label: t('menu.checkEnvironment'),
          click: () => sendMenuCommand('check-environment')
        },
        { type: 'separator' },
        {
          label: t('menu.resetExercises'),
          click: () => sendMenuCommand('reset-exercises', front)
        }
      ]
    }
  ]
  return Menu.buildFromTemplate(tellShortcuts(template))
}

/**
 * Lets each item of the menu bar tell the window in front when it was
 * chosen by its key, so that the exercises can count the shortcut.
 */
function tellShortcuts(items: MenuItemConstructorOptions[]): MenuItemConstructorOptions[] {
  for (const item of items) {
    if (Array.isArray(item.submenu)) tellShortcuts(item.submenu)
    const { click } = item
    if (!click) continue
    item.click = (menuItem, window, event) => {
      // Tests and other code click items without an event.
      if (event?.triggeredByAccelerator && menuItem?.accelerator) {
        const id = shortcutOfAccelerator(menuItem.accelerator, process.platform)
        const state = frontWindow()
        if (id && state) sendTo(state, IPC.menuShortcut, id)
      }
      click(menuItem, window, event)
    }
  }
  return items
}

// ---------------------------------------------------------------------------
// Window
// ---------------------------------------------------------------------------

/**
 * Makes the app light or dark as the settings say. Electron passes this on to
 * every page as `prefers-color-scheme`, so styles, the terminal and web pages
 * in the browser all follow, as do the window's own controls and menus.
 */
function applyTheme(): void {
  nativeTheme.themeSource = settings.theme
  applyWindowColors()
}

/** Gives the windows, and the controls overlaid on their title bars, the colors of the theme and look. */
function applyWindowColors(): void {
  for (const state of windows.values()) {
    if (state.window.isDestroyed()) continue
    state.window.setBackgroundColor(windowBackground())
    if (!isMac) state.window.setTitleBarOverlay(titleBarOverlay())
  }
}

/** The height of the title bar at actual size, as styles.css has it. */
const TITLE_BAR_HEIGHT = 38

/** The traffic lights on macOS, about this tall in any version. */
const TRAFFIC_LIGHT_SIZE = 14

/**
 * The window controls that Windows and Linux overlay on the right of the
 * title bar, in the colors of the title bar rather than the system's.
 */
function titleBarOverlay(height?: number): Electron.TitleBarOverlayOptions {
  const look = nativeTheme.shouldUseDarkColors ? 'dark' : 'light'
  const text = lookColors(themesByLook(settings), look).text ?? (look === 'dark' ? '#e7e4dd' : '#24231f')
  return { color: windowBackground(), symbolColor: text, ...(height ? { height } : {}) }
}

/**
 * Lines the window's controls up with the title bar, which grows when the
 * page is zoomed in: the traffic lights stay centered in it, and the overlaid
 * buttons take its height.
 */
function fitWindowControls(window: BrowserWindow, height: number): void {
  if (isMac) window.setWindowButtonPosition({ x: 14, y: Math.round((height - TRAFFIC_LIGHT_SIZE) / 2) })
  else window.setTitleBarOverlay({ height })
}

function windowBackground(): string {
  const look = nativeTheme.shouldUseDarkColors ? 'dark' : 'light'
  return lookColors(themesByLook(settings), look).chrome ?? (look === 'dark' ? '#1c1b1a' : '#f6f5f2')
}

/** Asks whether to save the changes to `files` before they close: save, don't save, or cancel. */
async function askUnsaved(window: BrowserWindow, files: string[]): Promise<UnsavedChoice> {
  const { response } = await dialog.showMessageBox(window, {
    type: 'warning',
    buttons: [t('dialog.save'), t('dialog.dontSave'), t('dialog.cancel')],
    defaultId: 0,
    cancelId: 2,
    message:
      files.length === 1
        ? t('dialog.saveChanges.one', { name: path.basename(files[0]) })
        : t('dialog.saveChanges.many', { count: String(files.length) }),
    detail: files.length === 1 ? t('dialog.saveChanges.detail') : `${files.join('\n')}\n\n${t('dialog.saveChanges.detail')}`
  })
  return response === 0 ? 'save' : response === 1 ? 'discard' : 'cancel'
}

/** Asks whether to restore the unsaved edits of `files` that a crash left: restore, give them up, or ask again next time. */
async function askRecover(window: BrowserWindow, files: string[]): Promise<'restore' | 'discard' | 'later'> {
  const { response } = await dialog.showMessageBox(window, {
    type: 'warning',
    buttons: [t('recovery.restore'), t('recovery.discard'), t('recovery.later')],
    defaultId: 0,
    cancelId: 2,
    message:
      files.length === 1
        ? t('recovery.message.one', { name: path.basename(files[0]) })
        : t('recovery.message.many', { count: String(files.length) }),
    detail: `${files.join('\n')}\n\n${t('recovery.detail')}`
  })
  return response === 0 ? 'restore' : response === 1 ? 'discard' : 'later'
}

/** Asks whether to close although some documents could not be saved. */
function confirmDiscard(window: BrowserWindow, files: string[]): boolean {
  const choice = dialog.showMessageBoxSync(window, {
    type: 'warning',
    buttons: [t('dialog.cancel'), t('dialog.closeAnyway')],
    defaultId: 0,
    cancelId: 0,
    message: t('dialog.unsaved.message'),
    detail: `${files.join('\n')}\n\n${t('dialog.unsaved.detail')}`
  })
  return choice === 1
}

const WEB_PREFERENCES: Electron.WebPreferences = {
  preload: path.join(__dirname, '../preload/index.js'),
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false
}

/** Loads the app's page into a window, optionally with a `#hash` that asks for a special view. */
function loadPage(window: BrowserWindow, hash?: string): Promise<void> {
  const devServerUrl = process.env.ELECTRON_RENDERER_URL
  const page = hash === 'quick-capture' ? 'capture.html' : hash?.startsWith('print=') ? 'print.html' : 'index.html'
  if (!app.isPackaged && devServerUrl) {
    const url = new URL(page, devServerUrl)
    if (hash) url.hash = hash
    return window.loadURL(url.href)
  }
  return window.loadFile(path.join(__dirname, '../renderer', page), hash ? { hash } : undefined)
}

/**
 * Opens a new window that shows `root`, or the welcome page. A command,
 * such as picking a folder, goes to its page once the page has loaded.
 */
function createWindow(root: string | null, options: { command?: MenuCommand } = {}): WindowState {
  // A new window steps down and right from the one in front, so that it does not hide it exactly.
  const front = frontWindow()
  const bounds = front && !front.window.isDestroyed() && !front.window.isFullScreen() ? front.window.getBounds() : null
  const window = new BrowserWindow({
    width: bounds?.width ?? 1280,
    height: bounds?.height ?? 820,
    ...(bounds ? { x: bounds.x + 28, y: bounds.y + 28 } : {}),
    minWidth: 720,
    minHeight: 480,
    show: false,
    backgroundColor: windowBackground(),
    // The renderer draws its own top bar. On macOS the traffic lights sit
    // inside it; on other platforms the native window controls are overlaid.
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    ...(isMac
      ? { trafficLightPosition: { x: 14, y: (TITLE_BAR_HEIGHT - TRAFFIC_LIGHT_SIZE) / 2 } }
      : { titleBarOverlay: titleBarOverlay(TITLE_BAR_HEIGHT) }),
    ...(!isMac && WINDOW_ICON ? { icon: WINDOW_ICON } : {}),
    // The browser's tabs are <webview> elements; guardWebviews limits them.
    webPreferences: { ...WEB_PREFERENCES, webviewTag: true }
  })
  const page = window.webContents.id
  const state: WindowState = {
    window,
    page,
    root: null,
    stopWatching: null,
    beforeSandbox: null,
    menuContext: NO_MENU_CONTEXT,
    kernels: new Set(),
    recoverySession: randomUUID(),
    recoveryOffered: []
  }
  windows.set(page, state)
  lastFocused = state
  if (root !== null) setWorkspace(state, root)
  else rememberOpenWindows()

  window.once('ready-to-show', () => window.show())
  // Without the traffic lights in full screen, the title bar's buttons move into their room.
  window.on('enter-full-screen', () => sendTo(state, IPC.frameFullScreenChanged, true))
  window.on('leave-full-screen', () => sendTo(state, IPC.frameFullScreenChanged, false))
  window.on('focus', () => {
    lastFocused = state
    if (state.menuContext.language === 'python' && !pythonsFound.has(pythonKey(state.root))) lookForPythons(state.root)
    // The menu bar shows the language menu and the run labels of the window in front.
    refreshMenu()
  })
  if (options.command) {
    const command = options.command
    window.webContents.once('did-finish-load', () => sendTo(state, IPC.menuCommand, command))
  }

  // The app is a single local page: never navigate away, never open child windows.
  // Web links open in a tab of the built-in browser, or in the system's browser.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (opensInBrowser(url)) openInBrowser(url, window)
    else if (url.startsWith('https://') || url.startsWith('http://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  guardWebviews(window)
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  // The documentation shows in a frame that may follow its own links, and opens others in the browser.
  window.webContents.on('will-frame-navigate', (event) => {
    if (event.isMainFrame) return
    if (event.url.startsWith(`${FILE_SCHEME}://docs/`)) return
    event.preventDefault()
    if (event.url.startsWith('https://') || event.url.startsWith('http://')) void shell.openExternal(event.url)
  })
  window.webContents.on('context-menu', (_event, params) => showEditMenu(window, params))

  // Give the renderer a chance to save unsaved documents before closing, and
  // ask before throwing away anything that could not be saved.
  let readyToClose = false
  let closing = false
  window.on('close', (event) => {
    if (readyToClose || window.webContents.isDestroyed()) return
    event.preventDefault()
    if (closing) return
    closing = true

    const settle = (): void => {
      closing = false
      ipcMain.removeListener(IPC.readyToClose, onReady)
      clearTimeout(timer)
      state.holdClose = undefined
    }
    const finish = (): void => {
      settle()
      readyToClose = true
      window.close()
      // Holding the window open also cancelled a pending quit. Finish it now.
      if (quitting) app.quit()
    }
    /** The page saved what was to be kept and gave up the rest: the edits it kept for a crash go. */
    const finishSettled = (): void => {
      // Nothing more is kept, and the window waits for what was kept to be gone, so that a quit cannot leave it behind.
      state.recoveryEnded = true
      state.holdClose?.()
      // Closing the last window can quit the app while a timer action is still being saved.
      void Promise.all([endRecovery(state), timers?.flush(), tasks?.flush()]).then(() => {
        if (window.isDestroyed()) return
        finish()
      })
    }
    const cancel = (): void => {
      settle()
      if (quitting) {
        // The quit stops here; the windows it closed already are no longer kept for the next start.
        quitting = false
        rememberOpenWindows()
      }
    }
    const onReady = (ipcEvent: Electron.IpcMainEvent, unsaved: unknown): void => {
      if (ipcEvent.sender !== window.webContents) return
      // The user chose to keep the window, when asked about unsaved changes.
      if (unsaved === null) return cancel()
      const files = Array.isArray(unsaved)
        ? unsaved.filter((item): item is string => typeof item === 'string')
        : []
      if (files.length === 0 || confirmDiscard(window, files)) {
        finishSettled()
      } else {
        cancel()
      }
    }
    // If the page does not answer, do not keep the window open forever; unless it asks the user.
    const timer = setTimeout(finish, 3000)
    state.holdClose = () => clearTimeout(timer)
    ipcMain.on(IPC.readyToClose, onReady)
    window.webContents.send(IPC.beforeClose)
  })

  window.webContents.on('render-process-gone', () => {
    state.sampleRun?.controller.abort()
    stopIpad(page)
  })

  // A reload starts the page afresh, without the terminals it showed.
  window.webContents.on('did-navigate', () => {
    state.sampleRun?.controller.abort()
    killTerminalsOf(page)
    stopIpad(page)
    stopServers(page)
    // What the page before kept is left over, for the new page to offer back.
    state.recoverySession = randomUUID()
    state.recoveryOffered = []
  })

  window.on('closed', () => {
    // The page that showed the terminals, runs and notebooks is gone, so they end too.
    state.sampleRun?.controller.abort()
    killTerminalsOf(page)
    stopIpad(page)
    forgetServers(page)
    stopRunsOf(page)
    stopTexBuildsOf(page)
    for (const session of state.kernels) stopKernel(session)
    state.stopWatching?.()
    state.stopWatching = null
    state.formulaIndex = undefined
    windows.delete(page)
    paletteItems.delete(page)
    if (lastFocused === state) lastFocused = null
    const left = state.root
    // The last window's folder stays kept, to show again when the app is opened.
    if (windows.size > 0) rememberOpenWindows()
    leaveSandbox(left)
    refreshMenu()
  })

  void loadPage(window)
  return state
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

/**
 * The folders to open windows for at the start: the one tests ask for, the
 * windows open at the last quit, or the folder opened last. An empty list
 * means one window on the welcome page.
 */
async function startFolders(): Promise<string[]> {
  const fromEnv = process.env.STEMMA_WORKSPACE
  if (fromEnv !== undefined) return (await isDirectory(fromEnv)) ? [fromEnv] : []
  const state = await stateStore().load()
  const folders: string[] = []
  for (const folder of state.openWorkspaces ?? []) {
    if (isSandbox(folder) || folders.some((other) => folderKey(other) === folderKey(folder))) continue
    if (await isDirectory(folder)) folders.push(folder)
  }
  if (folders.length === 0 && state.lastWorkspace && (await isDirectory(state.lastWorkspace))) {
    folders.push(state.lastWorkspace)
  }
  return folders
}

let started = false

/** The Dock's menu on macOS: a new window, and the recent folders, each opening in a window of its own. */
function dockMenu(): Menu {
  return Menu.buildFromTemplate([
    { label: t('menu.newWindow'), click: () => createWindow(null) },
    ...(recentFolders.length > 0 ? [{ type: 'separator' } as MenuItemConstructorOptions] : []),
    ...recentFolders.slice(0, 8).map(
      (folder): MenuItemConstructorOptions => ({
        label: path.basename(folder) || folder,
        click: () => void requestFolder(folder, { newWindow: true })
      })
    )
  ])
}

// The page loads the workspace's files, such as pictures in notes, from
// stemma-file://workspace/<path>, and the data the PDF viewer needs, such
// as character maps and fonts, from stemma-file://pdfjs/<path>, and the
// spelling checker's WebAssembly from stemma-file://harper/. Streaming
// lets a large PDF load in parts.
protocol.registerSchemesAsPrivileged([
  {
    scheme: FILE_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true }
  }
])

/** The folders of pdf.js that its viewer loads data from. */
const PDFJS_FOLDERS = new Set(['cmaps', 'standard_fonts', 'wasm', 'iccs'])

/** Excalidraw's fonts in node_modules, where it is installed: not in the packaged app, which has them beside the page. */
function excalidrawFonts(): string | null {
  try {
    return path.join(path.dirname(require.resolve('@excalidraw/excalidraw/package.json')), 'dist/prod/fonts')
  } catch {
    return null
  }
}

/** The WebAssembly of Harper, the English spelling and grammar checker. */
const HARPER_WASM = 'harper_wasm_bg.wasm'

/** Harper's WebAssembly in node_modules, where it is installed: not in the packaged app, which has it beside the page. */
function harperWasm(): string {
  // Its package exports neither its package.json nor anything require() can find.
  return path.join(app.getAppPath(), 'node_modules/harper.js/dist', HARPER_WASM)
}

/** Where a stemma-file:// address leads on disk, or null if it leads nowhere it may. */
async function fileForUrl(url: URL): Promise<string | null> {
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent)
  // workspace-<id> is the folder of the page <id>; plain workspace, the window's in front.
  const page = /^workspace(?:-(\d+))?$/.exec(url.host)
  if (page) {
    const id = page[1] === undefined ? null : Number(page[1])
    const root = id === null ? (frontWindow()?.root ?? null) : (windows.get(id)?.root ?? exportPages.get(id) ?? null)
    return root ? resolveInside(root, parts.join('/')) : null
  }
  if (url.host === 'docs' && parts.length > 1) return docsFile(docsHost(), parts[0], parts.slice(1))
  if (url.host === 'excalidraw' && parts[0] === 'fonts') {
    // The drawing editor's fonts: copied beside the page when it is built, in node_modules while it is developed.
    for (const folder of [path.join(__dirname, '../renderer/excalidraw/fonts'), excalidrawFonts()]) {
      if (folder === null) continue
      const file = path.resolve(folder, ...parts.slice(1))
      if (file.startsWith(folder + path.sep) && existsSync(file)) return file
    }
    return null
  }
  if (url.host === 'harper' && parts.length === 1 && parts[0] === HARPER_WASM) {
    // The spelling checker's WebAssembly: copied beside the page when it is built, in node_modules while it is developed.
    for (const file of [path.join(__dirname, '../renderer/harper', HARPER_WASM), harperWasm()]) {
      if (existsSync(file)) return file
    }
    return null
  }
  if (url.host === 'pdfjs' && PDFJS_FOLDERS.has(parts[0])) {
    // Checked after decoding, since an encoded slash would hide a `..`.
    const folder = path.join(path.dirname(require.resolve('pdfjs-dist/package.json')), parts[0])
    const file = path.resolve(folder, ...parts.slice(1))
    return file.startsWith(folder + path.sep) ? file : null
  }
  return null
}

/** Serves files to the page: the workspace's, never one outside it, and pdf.js's data. */
function serveFiles(): void {
  protocol.handle(FILE_SCHEME, async (request) => {
    try {
      const file = await fileForUrl(new URL(request.url))
      if (file === null) return new Response(null, { status: 404 })
      const response = await net.fetch(pathToFileURL(file).toString(), { headers: request.headers })
      const headers = new Headers(response.headers)
      // The page and the PDF viewer's worker fetch these from another origin.
      headers.set('Access-Control-Allow-Origin', '*')
      // Documentation pages are read, not run: their scripts stay off.
      if (new URL(request.url).host === 'docs') {
        headers.set('Content-Security-Policy', "script-src 'none'; object-src 'none'")
        // Both sets are written in UTF-8, which a page without a charset would not say.
        if (/\.html?$/i.test(file)) headers.set('Content-Type', 'text/html; charset=utf-8')
      }
      return new Response(response.body, { status: response.status, headers })
    } catch {
      return new Response(null, { status: 404 })
    }
  })
}

void app.whenReady().then(async () => {
  if (isMac && DEV_ICON) app.dock?.setIcon(DEV_ICON)
  void recoveryStore()
    .prune()
    .catch((error: unknown) => console.error('Could not delete old unsaved edits', error))
  for (const root of removeLeftSandboxes()) {
    try {
      historyStore().forget(root)
    } catch (error) {
      console.error('Could not delete the history of a sandbox left behind', error)
    }
  }
  settings = await loadSettings(settingsFile())
  nativeTheme.themeSource = settings.theme
  // The system turning light or dark changes the window colors of a look that follows it.
  nativeTheme.on('updated', applyWindowColors)
  locale = chooseLocale(settings)
  t = createTranslator(locale)
  snippetStore = await openSnippetStore(app.getPath('userData'))
  recentFolders = (await stateStore().load()).recentWorkspaces ?? []
  const folders = await startFolders()
  started = true
  serveFiles()
  await taskService().load()
  await timerService().load()
  registerQuickCapture()
  registerIpc()
  setUpBrowser({ window: () => frontWindow()?.window ?? null, settings: () => settings, t: () => t })
  Menu.setApplicationMenu(buildMenu())
  if (isMac) app.dock?.setMenu(dockMenu())
  if (folders.length === 0) createWindow(null)
  for (const folder of folders) createWindow(folder)

  app.on('activate', () => void reopenWindow())
})

// Starting the app again, as from the Start menu, opens a new window of the running one.
app.on('second-instance', () => {
  if (started) createWindow(null)
})

app.on('before-quit', () => {
  quitting = true
})

app.on('will-quit', () => {
  stopDictionary()
  timers?.dispose()
  globalShortcut.unregisterAll()
  for (const state of windows.values()) {
    state.sampleRun?.controller.abort()
    state.stopWatching?.()
  }
  stopAllRuns()
  stopAllKernels()
  stopSymbolic()
  stopFormulaOcr()
  stopAllTexBuilds()
  killAllTerminals()
  stopServers()
  const sandboxes = [...windows.values()].flatMap((state) => (state.root && isSandbox(state.root) ? [state.root] : []))
  windows.clear()
  for (const root of sandboxes) leaveSandbox(root)
})

app.on('window-all-closed', () => {
  if (!isMac) app.quit()
})
