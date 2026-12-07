import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, net, protocol, shell } from 'electron'
import type { MenuItemConstructorOptions } from 'electron'
import { chemDrawOnClipboard } from './chemdraw'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { FILE_SCHEME, IPC } from '../shared/api'
import type { ContextMenuItem, MenuCommand, WorkspaceInfo } from '../shared/api'
import { languageMenu, MATRIX_MENU, MENU_LANGUAGES, runLabels, symbolicEntry } from '../shared/languageMenu'
import { accelerator } from '../shared/shortcuts'
import type { MenuContext, MenuSpec, PythonChoice } from '../shared/languageMenu'
import { EDITING_MODES } from '../shared/settings'
import { findPythons, formatCode, openTexdoc } from './codeTools'
import type { RunEvent, RunRequest } from '../shared/run'
import { LANGUAGE_NAMES } from '../shared/run'
import { createTranslator, pickLocale } from '../shared/i18n'
import type { Locale, MessageKey, Translate } from '../shared/i18n'
import { baseName } from '../shared/paths'
import { DEFAULT_SETTINGS } from '../shared/settings'
import type { Settings } from '../shared/settings'
import { environment, findTools, sendInput, startRun, stopAllRuns, stopRun, stopRunsIn } from './runner'
import {
  executeCell,
  interruptKernel,
  kernelSpecs,
  restartKernel,
  sendKernelInput,
  startKernel,
  stopAllKernels,
  stopKernel,
  stopKernelsIn
} from './kernels'
import type { KernelEvent } from '../shared/kernel'
import { buildTex, findTexTool, stopAllTexBuilds, stopTexBuild, stopTexBuildsIn, texToPdf, texToSource } from './latex'
import type { TexContext } from './latex'
import type { TexEvent } from '../shared/latex'
import { scanFormulas } from './formulas'
import { SEARCH_KINDS } from '../shared/fileSearch'
import { scanFunctions } from './functionIndex'
import { toolChoices } from './toolChoices'
import { docsFile, inspectPackage, installDocs, listDocs, removeDocs, searchAllDocs, stopDocs } from './docs'
import type { DocsHost } from './docs'
import { DOCS_IDS, docsLanguageFor } from '../shared/docs'
import type { DocsId } from '../shared/docs'
import { listFiles, searchText } from './search'
import { applyChange, createSettingsWriter, loadSettings } from './settings'
import { ImportError, openSnippetStore, readImport, describeSnippets } from './userSnippets'
import type { SnippetStore } from './userSnippets'
import {
  acknowledgeTerminal,
  createTerminal,
  killAllTerminals,
  killTerminal,
  killTerminalsIn,
  resizeTerminal,
  writeTerminal
} from './terminal'
import { findServer, sendToServer, startServer, stopServer, stopServers } from './languageServers'
import type { ServerStatus } from '../shared/languageServer'
import { watchWorkspace } from './watcher'
import { BacklinkIndex } from './backlinks'
import { DEFAULT_HISTORY, FileHistory } from './history'
import { createSandbox, isSandbox, removeLeftSandboxes, removeSandbox, sandboxLanguage, START_NOTE } from './sandbox'
import { exportNoteToPdf, renderNotePdf } from './pdfExport'
import { DraftStore, saveDraftAs } from './drafts'
import { DRAFT_IDS, DRAFT_LABELS, draftDigit } from '../shared/drafts'
import { browserSettingsChanged, guardWebviews, openInBrowser, opensInBrowser, setUpBrowser } from './browser'
import { stopSymbolic, symbolic } from './symbolic'
import type { SymbolicRequest } from '../shared/symbolic'
import {
  createBinaryFile,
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
const DEV_ICON = app.isPackaged ? null : path.join(__dirname, '../../build/icon.png')

/** The window icon outside macOS. Linux takes it from the window, packaged or not. */
const WINDOW_ICON = app.isPackaged ? path.join(process.resourcesPath, 'icon.png') : DEV_ICON

// Tests point these at temporary folders so they never touch real user data.
if (process.env.STEMMA_USER_DATA) {
  app.setPath('userData', process.env.STEMMA_USER_DATA)
}

let workspaceRoot: string | null = null
let stopWatching: (() => void) | null = null
let mainWindow: BrowserWindow | null = null
let quitting = false
let settings: Settings = DEFAULT_SETTINGS
let snippetStore: SnippetStore | null = null
const backlinkIndex = new BacklinkIndex()
let history: FileHistory | null = null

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

interface AppState {
  lastWorkspace?: string
}

function settingsFile(): string {
  return path.join(app.getPath('userData'), 'settings.json')
}

function stateFile(): string {
  return path.join(app.getPath('userData'), 'state.json')
}

async function loadState(): Promise<AppState> {
  try {
    return JSON.parse(await fs.readFile(stateFile(), 'utf8')) as AppState
  } catch {
    return {}
  }
}

async function saveState(state: AppState): Promise<void> {
  await fs.mkdir(path.dirname(stateFile()), { recursive: true })
  await fs.writeFile(stateFile(), JSON.stringify(state, null, 2), 'utf8')
}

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
 * Deletes the sandbox at `root`, if it is one, with its file history. What
 * runs in it is stopped first, since Windows does not delete a folder that
 * a program works in; what runs elsewhere, such as a terminal of the folder
 * open before, goes on.
 */
function leaveSandbox(root: string | null): void {
  if (root === null || !isSandbox(root)) return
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

/** Closes the open workspace, leaving none open. */
function clearWorkspace(): void {
  stopWatching?.()
  stopWatching = null
  stopServers()
  const left = workspaceRoot
  workspaceRoot = null
  leaveSandbox(left)
}

/** Makes `root` the open workspace and reports changes on disk inside it to the page. */
function setWorkspace(root: string): void {
  stopWatching?.()
  const changed = root !== workspaceRoot
  if (changed) stopServers()
  const left = workspaceRoot
  workspaceRoot = root
  if (changed) leaveSandbox(left)
  // A virtual environment of the folder is among the Pythons, so they are looked for again.
  if (changed && (pythons !== null || pythonSearch !== null)) {
    pythons = null
    pythonSearch = null
    if (menuContext.language === 'python') lookForPythons()
  }
  stopWatching = watchWorkspace(root, (paths) => {
    mainWindow?.webContents.send(IPC.fsChanged, paths)
  })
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
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(IPC.localeChanged, locale)
  }
}

/** Where the documentation sets are kept, and how they reach the page. */
function docsHost(): DocsHost {
  return {
    root: path.join(app.getPath('userData'), 'docs'),
    language: () => docsLanguageFor(locale),
    python: async () => (await findTools(settings)).python.path,
    fetch: (url, signal) => net.fetch(url, { headers: { 'User-Agent': `Stemma/${app.getVersion()}` }, signal }),
    send: (event) => mainWindow?.webContents.send(IPC.docsEvent, event)
  }
}

function requireWorkspace(): string {
  if (!workspaceRoot) throw new Error(t('error.noFolder'))
  return workspaceRoot
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------

function registerIpc(): void {
  ipcMain.handle(IPC.workspaceCurrent, () => (workspaceRoot ? workspaceInfo(workspaceRoot) : null))

  ipcMain.handle(IPC.workspacePick, async () => {
    if (!mainWindow) return null
    const result = await dialog.showOpenDialog(mainWindow, {
      title: t('dialog.openFolder'),
      properties: ['openDirectory', 'createDirectory']
    })
    const picked = result.filePaths[0]
    if (result.canceled || !picked) return null
    // Leaving the sandbox deletes it, and with it a folder picked inside it.
    if (workspaceRoot && isSandbox(workspaceRoot) && isInsideFolder(path.dirname(workspaceRoot), picked)) {
      throw new Error(t('sandbox.insideSandbox'))
    }
    setWorkspace(picked)
    await saveState({ lastWorkspace: picked })
    return workspaceInfo(picked)
  })

  // The sandbox is never remembered as the last workspace, so that leaving
  // it, or the next start, returns to the folder that was open before.
  ipcMain.handle(IPC.workspaceSandbox, async () => {
    const language = sandboxLanguage(locale)
    const root = await createSandbox(language, { source: SANDBOX_SOURCE })
    setWorkspace(root)
    return { ...workspaceInfo(root), startFile: START_NOTE[language] }
  })

  ipcMain.handle(IPC.workspaceLeaveSandbox, async () => {
    const before = process.env.STEMMA_WORKSPACE ?? (await loadState()).lastWorkspace
    if (before && !isSandbox(before) && (await isDirectory(before))) {
      setWorkspace(before)
      return workspaceInfo(before)
    }
    clearWorkspace()
    return null
  })

  ipcMain.on(IPC.locale, (event) => {
    event.returnValue = locale
  })

  ipcMain.on(IPC.settingsGet, (event) => {
    event.returnValue = settings
  })

  ipcMain.handle(IPC.chemDrawClipboard, () => chemDrawOnClipboard())

  const storeSettings = createSettingsWriter(settingsFile())
  ipcMain.handle(IPC.settingsUpdate, async (_event, change: unknown) => {
    // Applied before anything is awaited, so that two changes arriving close
    // together build on each other instead of one undoing the other.
    const before = settings
    settings = applyChange(settings, change)
    const stored = settings
    // A server reads these when it starts, so it starts again with the new ones.
    if (stored.pythonPath !== before.pythonPath) stopServer('python')
    if (stored.cppFlags !== before.cppFlags || stored.cFlags !== before.cFlags) stopServer('cpp')
    if (stored.autoImport !== before.autoImport) stopServers()
    browserSettingsChanged(before, stored)
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send(IPC.settingsChanged, stored)
    }
    followLocale()
    if (stored.theme !== before.theme) applyTheme()
    refreshMenu()
    await storeSettings(stored).catch((error: unknown) => {
      console.error('Could not store the settings:', error)
    })
    return stored
  })

  ipcMain.handle(IPC.fsList, (_event, dir: unknown) =>
    localized(() => listDir(requireWorkspace(), asString(dir)))
  )

  ipcMain.handle(IPC.fsRead, (_event, file: unknown) =>
    localized(() => readTextFile(requireWorkspace(), asString(file)))
  )

  ipcMain.handle(IPC.fsWrite, (_event, file: unknown, content: unknown, expected: unknown) =>
    localized(async () => {
      const root = requireWorkspace()
      const relPath = asString(file)
      const text = asString(content)
      const keep = settings.fileHistory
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

  ipcMain.handle(IPC.historyList, (_event, file: unknown) => localized(() => historyStore().list(requireWorkspace(), asString(file))))
  ipcMain.handle(IPC.historyFiles, () => localized(() => historyStore().files(requireWorkspace())))
  ipcMain.handle(IPC.historyRead, (_event, file: unknown, time: unknown) =>
    localized(() => historyStore().read(requireWorkspace(), asString(file), typeof time === 'number' ? time : -1))
  )

  let backlinkQuery = 0
  ipcMain.handle(IPC.linksBacklinks, (_event, file: unknown) =>
    localized(async () => {
      const root = requireWorkspace()
      // A newer question makes an older one stop.
      const query = ++backlinkQuery
      const files = await listFiles(root)
      return backlinkIndex.find(root, asString(file), files, () => query !== backlinkQuery)
    })
  )

  ipcMain.handle(IPC.fsWriteBinary, (_event, file: unknown, data: unknown, expected: unknown) =>
    localized(() => {
      if (!(data instanceof Uint8Array)) throw new TypeError('Expected bytes')
      return writeTextFile(requireWorkspace(), asString(file), data, typeof expected === 'number' ? expected : undefined)
    })
  )

  ipcMain.handle(IPC.fsMtime, (_event, file: unknown) =>
    localized(() => fileMtime(requireWorkspace(), asString(file)))
  )

  ipcMain.handle(IPC.fsCreate, (_event, target: unknown, kind: unknown) =>
    localized(() =>
      createEntry(requireWorkspace(), asString(target), kind === 'dir' ? 'dir' : 'file')
    )
  )

  ipcMain.handle(IPC.fsCreateBinary, (_event, target: unknown, data: unknown) =>
    localized(() => {
      if (!(data instanceof Uint8Array)) throw new TypeError('Expected bytes')
      return createBinaryFile(requireWorkspace(), asString(target), data)
    })
  )

  const exportContext = (note: unknown, choices: unknown) => ({
    root: requireWorkspace(),
    note: asString(note),
    choices,
    date: new Date().toLocaleDateString(locale),
    loadPage,
    webPreferences: WEB_PREFERENCES
  })

  ipcMain.handle(IPC.pdfExport, (event, note: unknown, choices: unknown) =>
    localized(() =>
      exportNoteToPdf({
        ...exportContext(note, choices),
        owner: BrowserWindow.fromWebContents(event.sender),
        dialogTitle: t('export.dialogTitle')
      })
    )
  )

  const drafts = new DraftStore(path.join(app.getPath('userData'), 'drafts'))
  ipcMain.handle(IPC.draftsRead, (_event, id: unknown) => drafts.read(id))
  ipcMain.handle(IPC.draftsWrite, (_event, id: unknown, text: unknown) => drafts.write(id, text))
  ipcMain.handle(IPC.draftsSaveAs, (event, name: unknown, content: unknown) =>
    localized(() =>
      saveDraftAs({
        owner: BrowserWindow.fromWebContents(event.sender),
        root: workspaceRoot,
        title: t('drafts.saveAsTitle'),
        name,
        content
      })
    )
  )

  ipcMain.handle(IPC.pdfPreview, (_event, note: unknown, choices: unknown) =>
    localized(async () => new Uint8Array(await renderNotePdf(exportContext(note, choices))))
  )

  ipcMain.handle(IPC.fsMove, (_event, from: unknown, to: unknown) =>
    localized(async () => {
      const root = requireWorkspace()
      await moveEntry(root, asString(from), asString(to))
      // The history goes with a file; a folder's files start a new one.
      await historyStore().move(root, asString(from), asString(to)).catch(() => undefined)
    })
  )

  ipcMain.handle(IPC.fsTrash, (_event, target: unknown) =>
    localized(async () => {
      const relPath = asString(target)
      const absolute = await resolveExistingEntry(requireWorkspace(), relPath)
      if (!mainWindow) return false
      const { response } = await dialog.showMessageBox(mainWindow, {
        type: 'question',
        buttons: [t('dialog.cancel'), t('dialog.trash.confirm')],
        defaultId: 1,
        cancelId: 0,
        message: t('dialog.trash.message', { name: baseName(relPath) }),
        detail: t('dialog.trash.detail')
      })
      if (response !== 1) return false
      await shell.trashItem(absolute)
      return true
    })
  )

  ipcMain.handle(IPC.fsReveal, (_event, target: unknown) =>
    localized(async () => {
      shell.showItemInFolder(await resolveExistingEntry(requireWorkspace(), asString(target)))
    })
  )

  ipcMain.handle(IPC.fsFiles, () => localized(() => listFiles(requireWorkspace())))

  // Each search replaces the one before it, which stops at its next file.
  let searchRun = 0
  ipcMain.handle(IPC.fsSearch, (_event, query: unknown, scope: unknown) =>
    localized(() => {
      const run = ++searchRun
      const given = (typeof scope === 'object' && scope !== null ? scope : {}) as { exclude?: unknown; kind?: unknown }
      const exclude = Array.isArray(given.exclude) ? given.exclude.filter((item): item is string => typeof item === 'string') : []
      const kind = SEARCH_KINDS.find((candidate) => candidate === given.kind) ?? 'all'
      return searchText(requireWorkspace(), asString(query), () => run !== searchRun, { exclude, kind })
    })
  )

  ipcMain.handle(IPC.formulasSymbolic, (_event, request: unknown) => symbolic(request as SymbolicRequest, settings))

  let formulaScan = 0
  ipcMain.handle(IPC.formulasScan, () =>
    localized(() => {
      const run = ++formulaScan
      return scanFormulas(requireWorkspace(), () => run !== formulaScan)
    })
  )

  const asDocsId = (value: unknown): DocsId => {
    if (typeof value === 'string' && (DOCS_IDS as readonly string[]).includes(value)) return value as DocsId
    throw new Error('Unknown documentation.')
  }
  ipcMain.handle(IPC.docsList, () => listDocs(docsHost()))
  ipcMain.handle(IPC.docsInstall, (_event, id: unknown, language: unknown) => {
    void installDocs(docsHost(), asDocsId(id), undefined, language === 'en' || language === 'zh' ? language : undefined)
  })
  ipcMain.handle(IPC.docsInstallFromFile, async (event, id: unknown) => {
    const which = asDocsId(id)
    const window = BrowserWindow.fromWebContents(event.sender)
    const options = { properties: ['openFile' as const], filters: [{ name: 'Zip', extensions: ['zip'] }] }
    const picked = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
    if (picked.canceled || picked.filePaths.length === 0) return false
    void installDocs(docsHost(), which, picked.filePaths[0])
    return true
  })
  ipcMain.handle(IPC.docsStop, (_event, id: unknown) => stopDocs(asDocsId(id)))
  ipcMain.handle(IPC.docsRemove, (_event, id: unknown) => removeDocs(docsHost(), asDocsId(id)))
  ipcMain.handle(IPC.docsSearch, (_event, query: unknown, only: unknown) =>
    searchAllDocs(docsHost(), asString(query).slice(0, 200), only === undefined || only === null ? undefined : asDocsId(only))
  )
  ipcMain.handle(IPC.docsInspect, async (_event, name: unknown) =>
    inspectPackage((await findTools(settings)).python.path, asString(name), await environment())
  )

  let functionScan = 0
  ipcMain.handle(IPC.functionsScan, () =>
    localized(() => {
      const run = ++functionScan
      return scanFunctions(requireWorkspace(), () => run !== functionScan)
    })
  )

  ipcMain.handle(IPC.runStart, (event, request: unknown) => {
    const valid = parseRunRequest(request)
    const root = requireWorkspace()
    const sender = event.sender
    return startRun(valid, {
      root,
      resolve: (relPath) => localized(() => resolveExistingEntry(root, relPath)),
      settings,
      messages: {
        notFound: (language, command) =>
          t('run.notFound', { command, language: LANGUAGE_NAMES[language] }),
        compiling: t('run.compiling'),
        checkPassed: t('run.checkPassed'),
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

  ipcMain.handle(IPC.runInput, (_event, id: unknown, text: unknown) => {
    if (typeof id === 'number') sendInput(id, typeof text === 'string' ? text : null)
  })

  ipcMain.handle(IPC.runTools, () => findTools(settings))
  ipcMain.handle(IPC.runChoices, (_event, language: unknown) =>
    language === 'python' || language === 'cpp' || language === 'c' ? toolChoices(language, workspaceRoot) : []
  )

  ipcMain.handle(IPC.kernelSpecs, () => kernelSpecs(settings))
  ipcMain.handle(IPC.kernelStart, (event, request: unknown) => {
    const { session, path: relPath, kernelName, python, inFolder } = (request ?? {}) as Record<string, unknown>
    const root = requireWorkspace()
    const sender = event.sender
    return startKernel(
      {
        session: asString(session),
        path: inFolder === true ? '' : asString(relPath),
        inFolder: inFolder === true,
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
    const root = requireWorkspace()
    return {
      root,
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

  ipcMain.handle(IPC.texStop, async (_event, root: unknown) => {
    if (typeof root !== 'string') return
    const workspace = requireWorkspace()
    const absolute = await localized(() => resolveInside(workspace, root)).catch(() => null)
    if (absolute) stopTexBuild(absolute)
  })

  ipcMain.handle(IPC.texTool, () => findTexTool(settings))

  ipcMain.handle(IPC.terminalCreate, async (event, cols: unknown, rows: unknown, dir: unknown) => {
    // The terminals live in the panel of an open folder.
    if (workspaceRoot === null) throw new Error('No folder is open.')
    const cwd =
      typeof dir === 'string' && dir !== ''
        ? await localized(() => resolveInside(requireWorkspace(), dir)).catch(() => workspaceRoot)
        : workspaceRoot
    return createTerminal({
      cwd,
      cols: typeof cols === 'number' ? cols : 80,
      rows: typeof rows === 'number' ? rows : 24,
      send: (terminalEvent) => {
        if (!event.sender.isDestroyed()) event.sender.send(IPC.terminalEvent, terminalEvent)
      }
    })
  })
  ipcMain.handle(IPC.lspStart, (event, language: unknown): Promise<ServerStatus> => {
    if (language !== 'python' && language !== 'cpp') return Promise.resolve({ available: false, missing: '' })
    if (workspaceRoot === null) return Promise.resolve({ available: false, missing: '' })
    const page = event.sender
    return startServer(language, {
      root: workspaceRoot,
      settings,
      send: (which, message) => {
        if (!page.isDestroyed()) page.send(IPC.lspMessage, which, message)
      },
      exited: (which, crashed) => {
        if (!page.isDestroyed()) page.send(IPC.lspExit, which, crashed)
      }
    })
  })
  ipcMain.handle(IPC.lspFind, (_event, language: unknown) =>
    language === 'python' || language === 'cpp' ? findServer(language) : null
  )
  ipcMain.on(IPC.lspSend, (_event, language: unknown, message: unknown) => {
    if ((language === 'python' || language === 'cpp') && typeof message === 'string') sendToServer(language, message)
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
  ipcMain.handle(IPC.snippetsImport, async () => {
    if (!mainWindow) return null
    const result = await dialog.showOpenDialog(mainWindow, {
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

  ipcMain.on(IPC.menuContext, (_event, context: unknown) => {
    const next = asMenuContext(context)
    if (next.language === menuContext.language && next.mode === menuContext.mode) return
    menuContext = next
    if (next.language === 'python' && pythons === null) lookForPythons()
    refreshMenu()
  })
  ipcMain.on(IPC.menuPopupLanguage, (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    const menu = currentLanguageMenu()
    if (window && menu) Menu.buildFromTemplate(menuTemplate(menu.items)).popup({ window })
  })
  ipcMain.handle(IPC.codeFormat, async (_event, language: unknown, text: unknown, file: unknown) => {
    if (language !== 'python' && language !== 'cpp') throw new TypeError('Unknown language')
    const absolute = await localized(() => resolveInside(requireWorkspace(), asString(file)))
    return formatCode(language, asString(text), absolute, settings)
  })
  ipcMain.handle(IPC.codeTexdoc, (_event, name: unknown) => openTexdoc(asString(name)))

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
    input.language === 'cpp' || input.language === 'c' || input.language === 'python' ? input.language : null
  const action = input.action === 'check' ? 'check' : input.action === 'run' ? 'run' : null
  if (!language || !action) throw new TypeError('Unknown language or action')
  if (source.kind === 'file') {
    return { language, action, source: { kind: 'file', path: asString(source.path) } }
  }
  if (source.kind === 'block' && typeof source.line === 'number') {
    return {
      language,
      action,
      source: {
        kind: 'block',
        note: asString(source.note),
        line: source.line,
        code: asString(source.code)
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
  ['show-functions', 'menu.showFunctions']
]

function sendMenuCommand(command: MenuCommand): void {
  mainWindow?.webContents.send(IPC.menuCommand, command)
}

/** What the page last said is in front, which decides the language menu. */
let menuContext: MenuContext = { language: null, mode: null }
/** The Pythons found on this computer, once looked for. */
let pythons: PythonChoice[] | null = null
/** The search under way, if any. A search for another folder is dropped when it ends. */
let pythonSearch: Promise<PythonChoice[]> | null = null

function asMenuContext(value: unknown): MenuContext {
  const input = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  return {
    language: MENU_LANGUAGES.find((language) => language === input.language) ?? null,
    mode: EDITING_MODES.find((mode) => mode === input.mode) ?? null
  }
}

function lookForPythons(): void {
  if (pythonSearch) return
  const search = findPythons(workspaceRoot).catch((error: unknown) => {
    console.error('Could not look for Pythons:', error)
    return [] as PythonChoice[]
  })
  pythonSearch = search
  void search.then((found) => {
    // Another folder was opened, or a new search asked for, meanwhile.
    if (pythonSearch !== search) return
    pythons = found
    pythonSearch = null
    refreshMenu()
  })
}

let menuRefresh: NodeJS.Immediate | null = null

/** Builds the menu bar again, once for a burst of changes. */
function refreshMenu(): void {
  menuRefresh ??= setImmediate(() => {
    menuRefresh = null
    Menu.setApplicationMenu(buildMenu())
  })
}

function currentLanguageMenu(): ReturnType<typeof languageMenu> {
  return languageMenu({
    context: menuContext,
    settings,
    t,
    locale,
    platform: process.platform,
    pythons
  })
}

/** Turns the description of a language menu into Electron's menu items. */
function menuTemplate(items: MenuSpec[]): MenuItemConstructorOptions[] {
  return items.map((spec): MenuItemConstructorOptions => {
    if (spec.kind === 'separator') return { type: 'separator' }
    if (spec.kind === 'submenu') return { label: spec.label, submenu: menuTemplate(spec.items) }
    return {
      label: spec.label,
      type: spec.type,
      checked: spec.checked,
      enabled: spec.enabled,
      accelerator: spec.accelerator,
      // The editor or another menu answers these keys already.
      registerAccelerator: spec.shownOnly ? false : undefined,
      click: () => {
        if (spec.command === 'lang:python-refresh') {
          pythons = null
          pythonSearch = null
          refreshMenu()
          lookForPythons()
          return
        }
        sendMenuCommand(spec.command as MenuCommand)
      }
    }
  })
}

/** The keys of a shortcut, from the table of shortcuts, for this computer. */
function keys(id: string, digit?: number): string {
  return accelerator(id, process.platform, digit)
}

function buildMenu(): Menu {
  const settingsItem: MenuItemConstructorOptions = {
    label: t('menu.settings'),
    accelerator: keys('settings'),
    click: () => sendMenuCommand('settings')
  }
  const name = app.name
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
          label: t('menu.openFolder'),
          accelerator: keys('open-folder'),
          click: () => sendMenuCommand('open-folder')
        },
        {
          label: t('menu.openSandbox'),
          click: () => sendMenuCommand('open-sandbox')
        },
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
          label: t('menu.newBrowserTab'),
          accelerator: keys('new-browser-tab'),
          click: () => sendMenuCommand('new-browser-tab')
        },
        { type: 'separator' },
        {
          label: t('menu.save'),
          accelerator: keys('save'),
          click: () => sendMenuCommand('save')
        },
        {
          label: t('menu.exportPdf'),
          click: () => sendMenuCommand('export-pdf')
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
        isMac
          ? { role: 'close', label: t('menu.closeWindow') }
          : { role: 'quit', label: t('menu.quit') }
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
          label: t('menu.insertTemplate'),
          click: () => sendMenuCommand('insert-template')
        }
      ]
    },
    {
      label: t('menu.view'),
      submenu: [
        {
          label: t('menu.toggleSidebar'),
          accelerator: keys('toggle-sidebar'),
          click: () => sendMenuCommand('toggle-sidebar')
        },
        { type: 'separator' },
        ...SIDEBAR_PANELS.map(
          ([command, label], index): MenuItemConstructorOptions => ({
            label: t(label),
            accelerator: keys('sidebar-panel', index + 1),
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
    ...((): MenuItemConstructorOptions[] => {
      const menu = currentLanguageMenu()
      return menu ? [{ label: menu.label, submenu: menuTemplate(menu.items) }] : []
    })(),
    {
      label: t('menu.run'),
      submenu: [
        {
          label: t(runLabels(menuContext.language).run),
          accelerator: keys('run'),
          click: () => sendMenuCommand('run')
        },
        {
          label: t(runLabels(menuContext.language).check),
          accelerator: keys('check'),
          click: () => sendMenuCommand('check')
        },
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
        }
      ]
    }
  ]
  return Menu.buildFromTemplate(template)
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
  mainWindow?.setBackgroundColor(windowBackground())
}

function windowBackground(): string {
  return nativeTheme.shouldUseDarkColors ? '#1c1b1a' : '#f6f5f2'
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
  if (!app.isPackaged && devServerUrl) return window.loadURL(hash ? `${devServerUrl}#${hash}` : devServerUrl)
  return window.loadFile(path.join(__dirname, '../renderer/index.html'), hash ? { hash } : undefined)
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 720,
    minHeight: 480,
    show: false,
    backgroundColor: windowBackground(),
    // The renderer draws its own top bar. On macOS the traffic lights sit
    // inside it; on other platforms the native window controls are overlaid.
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    ...(isMac ? { trafficLightPosition: { x: 14, y: 12 } } : { titleBarOverlay: true }),
    ...(!isMac && WINDOW_ICON ? { icon: WINDOW_ICON } : {}),
    // The browser's tabs are <webview> elements; guardWebviews limits them.
    webPreferences: { ...WEB_PREFERENCES, webviewTag: true }
  })
  mainWindow = window

  window.once('ready-to-show', () => window.show())

  // The app is a single local page: never navigate away, never open child windows.
  // Web links open in a tab of the built-in browser, or in the system's browser.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (opensInBrowser(url)) openInBrowser(url)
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
    }
    const finish = (): void => {
      settle()
      readyToClose = true
      window.close()
      // Holding the window open also cancelled a pending quit. Finish it now.
      if (quitting) app.quit()
    }
    const onReady = (ipcEvent: Electron.IpcMainEvent, unsaved: unknown): void => {
      if (ipcEvent.sender !== window.webContents) return
      const files = Array.isArray(unsaved)
        ? unsaved.filter((item): item is string => typeof item === 'string')
        : []
      if (files.length === 0 || confirmDiscard(window, files)) {
        finish()
      } else {
        settle()
        quitting = false
      }
    }
    // If the page does not answer, do not keep the window open forever.
    const timer = setTimeout(finish, 3000)
    ipcMain.on(IPC.readyToClose, onReady)
    window.webContents.send(IPC.beforeClose)
  })

  // A reload starts the page afresh, without the terminals it showed.
  window.webContents.on('did-navigate', () => {
    killAllTerminals()
    stopServers()
  })

  window.on('closed', () => {
    // The page that showed the terminals is gone, so their shells end too.
    killAllTerminals()
    stopServers()
    if (mainWindow === window) mainWindow = null
  })

  void loadPage(window)
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

async function restoreWorkspace(): Promise<void> {
  const fromEnv = process.env.STEMMA_WORKSPACE
  const candidate = fromEnv ?? (await loadState()).lastWorkspace
  if (candidate && (await isDirectory(candidate))) {
    setWorkspace(candidate)
  }
}

// The page loads the workspace's files, such as pictures in notes, from
// stemma-file://workspace/<path>, and the data the PDF viewer needs, such
// as character maps and fonts, from stemma-file://pdfjs/<path>. Streaming
// lets a large PDF load in parts.
protocol.registerSchemesAsPrivileged([
  {
    scheme: FILE_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true }
  }
])

/** The folders of pdf.js that its viewer loads data from. */
const PDFJS_FOLDERS = new Set(['cmaps', 'standard_fonts', 'wasm', 'iccs'])

/** Where a stemma-file:// address leads on disk, or null if it leads nowhere it may. */
async function fileForUrl(url: URL): Promise<string | null> {
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent)
  if (url.host === 'workspace') {
    return workspaceRoot ? resolveInside(workspaceRoot, parts.join('/')) : null
  }
  if (url.host === 'docs' && parts.length > 1) return docsFile(docsHost(), parts[0], parts.slice(1))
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
  for (const root of removeLeftSandboxes()) {
    try {
      historyStore().forget(root)
    } catch (error) {
      console.error('Could not delete the history of a sandbox left behind', error)
    }
  }
  settings = await loadSettings(settingsFile())
  nativeTheme.themeSource = settings.theme
  locale = chooseLocale(settings)
  t = createTranslator(locale)
  snippetStore = await openSnippetStore(app.getPath('userData'))
  await restoreWorkspace()
  serveFiles()
  registerIpc()
  setUpBrowser({ window: () => mainWindow, settings: () => settings, t: () => t })
  Menu.setApplicationMenu(buildMenu())
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  quitting = true
})

app.on('will-quit', () => {
  stopWatching?.()
  stopAllRuns()
  stopAllKernels()
  stopSymbolic()
  stopAllTexBuilds()
  killAllTerminals()
  stopServers()
  leaveSandbox(workspaceRoot)
})

app.on('window-all-closed', () => {
  if (!isMac) app.quit()
})
