import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, shell } from 'electron'
import type { MenuItemConstructorOptions } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { IPC } from '../shared/api'
import type { MenuCommand, WorkspaceInfo } from '../shared/api'
import { createTranslator, pickLocale } from '../shared/i18n'
import type { Locale, Translate } from '../shared/i18n'
import { listDir, readTextFile, WorkspaceError, writeTextFile } from './workspace'

const isMac = process.platform === 'darwin'

// Tests point these at temporary folders so they never touch real user data.
if (process.env.STEMMA_USER_DATA) {
  app.setPath('userData', process.env.STEMMA_USER_DATA)
}

let workspaceRoot: string | null = null
let mainWindow: BrowserWindow | null = null
let quitting = false

// Set once the app is ready, when the system language is known.
let locale: Locale = 'en'
let t: Translate = createTranslator(locale)

// ---------------------------------------------------------------------------
// Persisted state
// ---------------------------------------------------------------------------

interface AppState {
  lastWorkspace?: string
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
  return { root, name: path.basename(root) }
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
    workspaceRoot = picked
    await saveState({ lastWorkspace: picked })
    return workspaceInfo(picked)
  })

  ipcMain.on(IPC.locale, (event) => {
    event.returnValue = locale
  })

  ipcMain.handle(IPC.fsList, (_event, dir: unknown) =>
    localized(() => listDir(requireWorkspace(), asString(dir)))
  )

  ipcMain.handle(IPC.fsRead, (_event, file: unknown) =>
    localized(() => readTextFile(requireWorkspace(), asString(file)))
  )

  ipcMain.handle(IPC.fsWrite, (_event, file: unknown, content: unknown, expected: unknown) =>
    localized(() =>
      writeTextFile(
        requireWorkspace(),
        asString(file),
        asString(content),
        typeof expected === 'number' ? expected : undefined
      )
    )
  )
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

function asString(value: unknown): string {
  if (typeof value !== 'string') throw new TypeError('Expected a string')
  return value
}

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------

function sendMenuCommand(command: MenuCommand): void {
  mainWindow?.webContents.send(IPC.menuCommand, command)
}

function buildMenu(): Menu {
  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' } as MenuItemConstructorOptions] : []),
    {
      label: t('menu.file'),
      submenu: [
        {
          label: t('menu.openFolder'),
          accelerator: 'CmdOrCtrl+O',
          click: () => sendMenuCommand('open-folder')
        },
        { type: 'separator' },
        {
          label: t('menu.save'),
          accelerator: 'CmdOrCtrl+S',
          click: () => sendMenuCommand('save')
        },
        { type: 'separator' },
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
        { role: 'selectAll', label: t('menu.selectAll') }
      ]
    },
    {
      label: t('menu.view'),
      submenu: [
        {
          label: t('menu.toggleSidebar'),
          accelerator: 'CmdOrCtrl+B',
          click: () => sendMenuCommand('toggle-sidebar')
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
    {
      // The window role lets macOS add its own window list to this menu.
      role: 'window',
      label: t('menu.window'),
      submenu: [
        { role: 'minimize', label: t('menu.minimize') },
        { role: 'zoom', label: t('menu.zoomWindow') }
      ]
    }
  ]
  return Menu.buildFromTemplate(template)
}

// ---------------------------------------------------------------------------
// Window
// ---------------------------------------------------------------------------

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
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  })
  mainWindow = window

  window.once('ready-to-show', () => window.show())

  // The app is a single local page: never navigate away, never open child windows.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event) => event.preventDefault())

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

  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null
  })

  const devServerUrl = process.env.ELECTRON_RENDERER_URL
  if (!app.isPackaged && devServerUrl) {
    void window.loadURL(devServerUrl)
  } else {
    void window.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

async function restoreWorkspace(): Promise<void> {
  const fromEnv = process.env.STEMMA_WORKSPACE
  const candidate = fromEnv ?? (await loadState()).lastWorkspace
  if (candidate && (await isDirectory(candidate))) {
    workspaceRoot = candidate
  }
}

void app.whenReady().then(async () => {
  // The first preferred system language decides; STEMMA_LOCALE overrides it for tests.
  locale = pickLocale(
    process.env.STEMMA_LOCALE ?? app.getPreferredSystemLanguages()[0] ?? app.getLocale()
  )
  t = createTranslator(locale)
  await restoreWorkspace()
  registerIpc()
  Menu.setApplicationMenu(buildMenu())
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  quitting = true
})

app.on('window-all-closed', () => {
  if (!isMac) app.quit()
})
