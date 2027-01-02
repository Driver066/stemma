import { contextBridge, ipcRenderer, webFrame } from 'electron'
import { IPC } from '../shared/api'
import { BROWSER_IPC, BROWSER_PARTITION, EXTENSION_ACTION_IPC } from '../shared/browser'
import type { AdBlockStatus, BrowserAction, BrowserExtension, BrowserKey } from '../shared/browser'
import type { MenuCommand, StemmaApi, TitleMenuItem } from '../shared/api'
import type { IpadUpdate } from '../shared/ipad'
import type { KernelEvent } from '../shared/kernel'
import type { DocsEvent } from '../shared/docs'
import type { RunEvent } from '../shared/run'
import type { SampleEvent } from '../shared/samples'
import type { TexEvent } from '../shared/latex'
import type { Settings } from '../shared/settings'
import type { ServerLanguage } from '../shared/languageServer'
import type { TerminalEvent } from '../shared/terminal'
import type { UserSnippets } from '../shared/userSnippets'
import type { TimerAlarm, TimerKind, TimerState } from '../shared/timer'
import type { OcrProgress } from '../shared/formulaOcr'
import type { TaskSource, TaskState } from '../shared/tasks'

/** Subscribes to a message from the main process. Returns an unsubscribe function. */
function listen<Args extends unknown[]>(channel: string, listener: (...args: Args) => void): () => void {
  const handler = (_event: Electron.IpcRendererEvent, ...args: unknown[]): void => listener(...(args as Args))
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

/** How many tabs listen for changes of the extensions' toolbar buttons. */
let actionObservers = 0

const api: StemmaApi = {
  platform: process.platform,
  locale: ipcRenderer.sendSync(IPC.locale) as string,
  onLocaleChange: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, locale: string): void => listener(locale)
    ipcRenderer.on(IPC.localeChanged, handler)
    return () => ipcRenderer.removeListener(IPC.localeChanged, handler)
  },
  workspace: {
    current: () => ipcRenderer.invoke(IPC.workspaceCurrent),
    pick: () => ipcRenderer.invoke(IPC.workspacePick),
    openSandbox: (start?: 'guide' | 'learning-path') => ipcRenderer.invoke(IPC.workspaceSandbox, start),
    resetSandbox: () => ipcRenderer.invoke(IPC.workspaceResetSandbox),
    copySandbox: () => ipcRenderer.invoke(IPC.workspaceCopySandbox),
    leaveSandbox: () => ipcRenderer.invoke(IPC.workspaceLeaveSandbox),
    recent: () => ipcRenderer.invoke(IPC.workspaceRecent),
    openRecent: (path, newWindow) => ipcRenderer.invoke(IPC.workspaceOpenRecent, path, newWindow === true),
    forgetRecent: (path) => ipcRenderer.invoke(IPC.workspaceForgetRecent, path),
    newWindow: () => ipcRenderer.invoke(IPC.workspaceNewWindow),
    onRecentChange: (listener) => listen(IPC.workspaceRecentChanged, listener),
    onOpenRequest: (listener) => listen<[string]>(IPC.workspaceOpenRequest, listener)
  },
  pageId: ipcRenderer.sendSync(IPC.pageId) as number,
  frame: {
    isFullScreen: () => ipcRenderer.sendSync(IPC.frameFullScreen) === true,
    onFullScreenChange: (listener) => listen<[boolean]>(IPC.frameFullScreenChanged, listener),
    zoomFactor: () => webFrame.getZoomFactor(),
    setTitleBarHeight: (height) => ipcRenderer.send(IPC.frameTitleBarHeight, height)
  },
  readAnki: (bytes) => ipcRenderer.invoke(IPC.ankiRead, bytes),
  fs: {
    list: (dir) => ipcRenderer.invoke(IPC.fsList, dir),
    read: (file) => ipcRenderer.invoke(IPC.fsRead, file),
    write: (file, content, expectedMtimeMs) =>
      ipcRenderer.invoke(IPC.fsWrite, file, content, expectedMtimeMs),
    writeBinary: (file, data, expectedMtimeMs) =>
      ipcRenderer.invoke(IPC.fsWriteBinary, file, data, expectedMtimeMs),
    mtime: (file) => ipcRenderer.invoke(IPC.fsMtime, file),
    create: (file, kind) => ipcRenderer.invoke(IPC.fsCreate, file, kind),
    duplicate: (file) => ipcRenderer.invoke(IPC.fsDuplicate, file),
    createBinary: (file, data) => ipcRenderer.invoke(IPC.fsCreateBinary, file, data),
    move: (from, to) => ipcRenderer.invoke(IPC.fsMove, from, to),
    confirmTrash: (paths, unsaved) => ipcRenderer.invoke(IPC.fsConfirmTrash, paths, unsaved),
    trash: (token) => ipcRenderer.invoke(IPC.fsTrash, token),
    reveal: (file) => ipcRenderer.invoke(IPC.fsReveal, file),
    files: () => ipcRenderer.invoke(IPC.fsFiles),
    folders: () => ipcRenderer.invoke(IPC.fsFolders),
    search: (query, scope) => ipcRenderer.invoke(IPC.fsSearch, query, scope),
    tags: (exclude) => ipcRenderer.invoke(IPC.fsTags, exclude),
    findText: (text, query, options, replacement) => ipcRenderer.invoke(IPC.fsFindText, text, query, options, replacement)
  },
  onFilesChanged(listener) {
    const handler = (_event: Electron.IpcRendererEvent, paths: string[]): void => listener(paths)
    ipcRenderer.on(IPC.fsChanged, handler)
    return () => ipcRenderer.removeListener(IPC.fsChanged, handler)
  },
  showContextMenu: (items) => ipcRenderer.invoke(IPC.contextMenu, items),
  askUnsaved: (files) => ipcRenderer.invoke(IPC.askUnsaved, files),
  checkEnvironment: () => ipcRenderer.invoke(IPC.environmentCheck),
  chemDrawClipboard: () => ipcRenderer.invoke(IPC.chemDrawClipboard),
  settings: {
    initial: ipcRenderer.sendSync(IPC.settingsGet) as Settings,
    update: (change) => ipcRenderer.invoke(IPC.settingsUpdate, change),
    onChange(listener) {
      const handler = (_event: Electron.IpcRendererEvent, settings: Settings): void =>
        listener(settings)
      ipcRenderer.on(IPC.settingsChanged, handler)
      return () => ipcRenderer.removeListener(IPC.settingsChanged, handler)
    }
  },
  snippets: {
    initial: ipcRenderer.sendSync(IPC.snippetsGet) as UserSnippets,
    save: (source, variables) => ipcRenderer.invoke(IPC.snippetsSave, source, variables),
    check: (source, variables) => ipcRenderer.invoke(IPC.snippetsCheck, source, variables),
    pickImport: () => ipcRenderer.invoke(IPC.snippetsImport),
    call: (index, args) => ipcRenderer.sendSync(IPC.snippetsCall, index, args) as string | false | null,
    onChange(listener) {
      const handler = (_event: Electron.IpcRendererEvent, snippets: UserSnippets): void => listener(snippets)
      ipcRenderer.on(IPC.snippetsChanged, handler)
      return () => ipcRenderer.removeListener(IPC.snippetsChanged, handler)
    }
  },
  languageServer: {
    installJava: () => ipcRenderer.invoke(IPC.javaInstall),
    start: (language) => ipcRenderer.invoke(IPC.lspStart, language),
    find: (language) => ipcRenderer.invoke(IPC.lspFind, language),
    send: (language, message) => ipcRenderer.send(IPC.lspSend, language, message),
    onMessage: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, language: ServerLanguage, message: string): void =>
        listener(language, message)
      ipcRenderer.on(IPC.lspMessage, handler)
      return () => ipcRenderer.removeListener(IPC.lspMessage, handler)
    },
    onExit: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, language: ServerLanguage, crashed: boolean): void =>
        listener(language, crashed === true)
      ipcRenderer.on(IPC.lspExit, handler)
      return () => ipcRenderer.removeListener(IPC.lspExit, handler)
    }
  },
  terminal: {
    create: (cols, rows, cwd, mode) => ipcRenderer.invoke(IPC.terminalCreate, cols, rows, cwd, mode),
    write: (id, data) => ipcRenderer.send(IPC.terminalWrite, id, data),
    resize: (id, cols, rows) => ipcRenderer.send(IPC.terminalResize, id, cols, rows),
    kill: (id) => ipcRenderer.send(IPC.terminalKill, id),
    ack: (id, length) => ipcRenderer.send(IPC.terminalAck, id, length),
    onEvent(listener) {
      const handler = (_event: Electron.IpcRendererEvent, terminalEvent: TerminalEvent): void => listener(terminalEvent)
      ipcRenderer.on(IPC.terminalEvent, handler)
      return () => ipcRenderer.removeListener(IPC.terminalEvent, handler)
    }
  },
  run: {
    start: (request) => ipcRenderer.invoke(IPC.runStart, request),
    stop: (id) => ipcRenderer.invoke(IPC.runStop, id),
    input: (id, text, control) => ipcRenderer.invoke(IPC.runInput, id, text, control),
    tools: () => ipcRenderer.invoke(IPC.runTools),
    choices: (language) => ipcRenderer.invoke(IPC.runChoices, language),
    onEvent(listener) {
      const handler = (_event: Electron.IpcRendererEvent, runEvent: RunEvent): void =>
        listener(runEvent)
      ipcRenderer.on(IPC.runEvent, handler)
      return () => ipcRenderer.removeListener(IPC.runEvent, handler)
    }
  },
  samples: {
    load: (path) => ipcRenderer.invoke(IPC.samplesLoad, path),
    save: (path, set, revision) => ipcRenderer.invoke(IPC.samplesSave, path, set, revision),
    async run(request) {
      // Keep the result listener alive through the last event, even for a very short program.
      let finish: () => void
      const delivered = new Promise<void>((resolve) => { finish = resolve })
      const done = (_event: Electron.IpcRendererEvent, token: string): void => {
        if (token === request.token) finish()
      }
      ipcRenderer.on(IPC.samplesFinished, done)
      try {
        await ipcRenderer.invoke(IPC.samplesRun, request)
        await delivered
      } finally {
        ipcRenderer.removeListener(IPC.samplesFinished, done)
      }
    },
    stop: (token) => ipcRenderer.invoke(IPC.samplesStop, token),
    onEvent(listener) {
      const handler = (_event: Electron.IpcRendererEvent, message: SampleEvent): void => listener(message)
      ipcRenderer.on(IPC.samplesEvent, handler)
      return () => ipcRenderer.removeListener(IPC.samplesEvent, handler)
    }
  },
  tex: {
    build: (path, manual) => ipcRenderer.invoke(IPC.texBuild, path, manual),
    stop: (root) => ipcRenderer.invoke(IPC.texStop, root),
    tool: () => ipcRenderer.invoke(IPC.texTool),
    toPdf: (path, line) => ipcRenderer.invoke(IPC.texToPdf, path, line),
    toSource: (pdf, page, x, y) => ipcRenderer.invoke(IPC.texToSource, pdf, page, x, y),
    onEvent(listener) {
      const handler = (_event: Electron.IpcRendererEvent, texEvent: TexEvent): void => listener(texEvent)
      ipcRenderer.on(IPC.texEvent, handler)
      return () => ipcRenderer.removeListener(IPC.texEvent, handler)
    }
  },
  kernel: {
    start: (request) => ipcRenderer.invoke(IPC.kernelStart, request),
    execute: (session, id, code) => ipcRenderer.invoke(IPC.kernelExecute, session, id, code),
    input: (session, value) => ipcRenderer.invoke(IPC.kernelInput, session, value),
    interrupt: (session) => ipcRenderer.invoke(IPC.kernelInterrupt, session),
    restart: (session) => ipcRenderer.invoke(IPC.kernelRestart, session),
    stop: (session) => ipcRenderer.invoke(IPC.kernelStop, session),
    specs: () => ipcRenderer.invoke(IPC.kernelSpecs),
    nativeStatus: () => ipcRenderer.invoke(IPC.kernelNativeStatus),
    onEvent(listener) {
      const handler = (_event: Electron.IpcRendererEvent, kernelEvent: KernelEvent): void => listener(kernelEvent)
      ipcRenderer.on(IPC.kernelEvent, handler)
      return () => ipcRenderer.removeListener(IPC.kernelEvent, handler)
    }
  },
  formulas: {
    scan: () => ipcRenderer.invoke(IPC.formulasScan),
    symbolic: (request) => ipcRenderer.invoke(IPC.formulasSymbolic, request),
    ocrStatus: () => ipcRenderer.invoke(IPC.formulasOcrStatus),
    recognize: (png, mode) => ipcRenderer.invoke(IPC.formulasRecognize, png, mode),
    cancelRecognize: () => ipcRenderer.send(IPC.formulasRecognizeCancel),
    onRecognizeProgress: (listener) => listen(IPC.formulasRecognizeProgress, (progress: OcrProgress) => listener(progress)),
    screenshot: () => ipcRenderer.invoke(IPC.formulasScreenshot),
    clipboardPicture: () => ipcRenderer.invoke(IPC.formulasClipboardPicture)
  },
  functions: {
    scan: () => ipcRenderer.invoke(IPC.functionsScan)
  },
  docs: {
    list: () => ipcRenderer.invoke(IPC.docsList),
    install: (id, language) => ipcRenderer.invoke(IPC.docsInstall, id, language),
    installFromFile: (id) => ipcRenderer.invoke(IPC.docsInstallFromFile, id),
    stop: (id) => ipcRenderer.invoke(IPC.docsStop, id),
    remove: (id) => ipcRenderer.invoke(IPC.docsRemove, id),
    search: (query, only) => ipcRenderer.invoke(IPC.docsSearch, query, only),
    inspect: (name) => ipcRenderer.invoke(IPC.docsInspect, name),
    onEvent(listener) {
      const handler = (_event: Electron.IpcRendererEvent, docsEvent: DocsEvent): void => listener(docsEvent)
      ipcRenderer.on(IPC.docsEvent, handler)
      return () => ipcRenderer.removeListener(IPC.docsEvent, handler)
    }
  },
  onMenuCommand(listener) {
    const handler = (_event: Electron.IpcRendererEvent, command: MenuCommand): void =>
      listener(command)
    ipcRenderer.on(IPC.menuCommand, handler)
    return () => ipcRenderer.removeListener(IPC.menuCommand, handler)
  },
  onMenuShortcut(listener) {
    const handler = (_event: Electron.IpcRendererEvent, id: string): void => listener(id)
    ipcRenderer.on(IPC.menuShortcut, handler)
    return () => ipcRenderer.removeListener(IPC.menuShortcut, handler)
  },
  menu: {
    setContext: (context) => ipcRenderer.send(IPC.menuContext, context),
    popupLanguage: () => ipcRenderer.send(IPC.menuPopupLanguage),
    onBar(listener) {
      const handler = (_event: Electron.IpcRendererEvent, items: TitleMenuItem[]): void => listener(items)
      ipcRenderer.on(IPC.menuBar, handler)
      ipcRenderer.send(IPC.menuBar)
      return () => ipcRenderer.removeListener(IPC.menuBar, handler)
    },
    choose: (id) => ipcRenderer.send(IPC.menuChoose, id),
    entries: () => ipcRenderer.invoke(IPC.menuEntries),
    run: (id) => ipcRenderer.send(IPC.menuRun, id)
  },
  dictionary: {
    lookUp: (word) => ipcRenderer.invoke(IPC.dictionaryLookUp, word),
    showDefinition: () => ipcRenderer.invoke(IPC.dictionaryShowDefinition)
  },
  code: {
    formatterAvailable: (language) => ipcRenderer.invoke(IPC.formatterAvailable, language),
    format: (language, text, file) => ipcRenderer.invoke(IPC.codeFormat, language, text, file),
    texdoc: (name) => ipcRenderer.invoke(IPC.codeTexdoc, name)
  },
  onBeforeClose(handler) {
    const listener = (): void => {
      void handler()
        .catch((): string[] => [])
        .then((unsaved) => ipcRenderer.send(IPC.readyToClose, unsaved))
    }
    ipcRenderer.on(IPC.beforeClose, listener)
    return () => ipcRenderer.removeListener(IPC.beforeClose, listener)
  },
  browser: {
    prepare: () => ipcRenderer.invoke(BROWSER_IPC.prepare),
    attach: (id, request) => ipcRenderer.invoke(BROWSER_IPC.attach, id, request),
    select: (id) => ipcRenderer.send(BROWSER_IPC.select, id),
    onOpen: (listener) => listen(BROWSER_IPC.open, (url: string, request: string | null) => listener(url, request)),
    onClose: (listener) => listen(BROWSER_IPC.close, (id: number) => listener(id)),
    onFocus: (listener) => listen(BROWSER_IPC.focus, (id: number) => listener(id)),
    onHistory: (listener) =>
      listen(BROWSER_IPC.history, (id: number, back: boolean, forward: boolean) => listener(id, back, forward)),
    navigate: (id, direction) => ipcRenderer.send(BROWSER_IPC.navigate, id, direction),
    onKey: (listener) => listen(BROWSER_IPC.key, (id: number, key: BrowserKey) => listener(id, key)),
    openExternal: (url) => ipcRenderer.invoke(BROWSER_IPC.openExternal, url),
    onBlocked: (listener) => listen(BROWSER_IPC.blocked, (id: number, count: number) => listener(id, count)),
    adBlock: () => ipcRenderer.invoke(BROWSER_IPC.adBlock),
    onAdBlockChange: (listener) => listen(BROWSER_IPC.adBlockChanged, (status: AdBlockStatus) => listener(status)),
    clearData: () => ipcRenderer.invoke(BROWSER_IPC.clearData),
    fetchResources: (urls, referrer) => ipcRenderer.invoke(BROWSER_IPC.fetchResources, urls, referrer),
    onClip: (listener) => listen(BROWSER_IPC.clip, (id: number) => listener(id)),
    onRecognizePicture: (listener) =>
      listen(BROWSER_IPC.recognizePicture, (id: number, data: Uint8Array, type: string) => listener(id, data, type)),
    extensions: {
      list: () => ipcRenderer.invoke(BROWSER_IPC.extensionsList),
      installFromStore: (input) => ipcRenderer.invoke(BROWSER_IPC.extensionsInstallStore, input),
      installFromDisk: (kind) => ipcRenderer.invoke(BROWSER_IPC.extensionsInstallDisk, kind),
      remove: (id) => ipcRenderer.invoke(BROWSER_IPC.extensionsRemove, id),
      onChange: (listener) =>
        listen(BROWSER_IPC.extensionsChanged, (extensions: BrowserExtension[]) => listener(extensions)),
      // electron-chrome-extensions answers these for the page itself.
      async actions(id) {
        const state = (await ipcRenderer.invoke(
          EXTENSION_ACTION_IPC.channel,
          BROWSER_PARTITION,
          EXTENSION_ACTION_IPC.getState
        )) as { actions?: Array<Record<string, unknown> & { tabs?: Record<string, Record<string, unknown>> }> } | undefined
        return (state?.actions ?? []).map((action): BrowserAction => {
          const forTab = { ...action, ...(action.tabs?.[String(id)] ?? {}) }
          return {
            id: String(action.id),
            title: typeof forTab.title === 'string' ? forTab.title : '',
            text: typeof forTab.text === 'string' ? forTab.text : '',
            color: typeof forTab.color === 'string' ? forTab.color : '#666',
            iconModified: typeof forTab.iconModified === 'number' ? forTab.iconModified : null
          }
        })
      },
      press: (press) =>
        ipcRenderer.invoke(EXTENSION_ACTION_IPC.channel, BROWSER_PARTITION, EXTENSION_ACTION_IPC.activate, press),
      onActionsChange(listener) {
        const handler = (): void => listener()
        ipcRenderer.on(EXTENSION_ACTION_IPC.update, handler)
        // The main process keeps one registration for the whole page, so it
        // is made by the first subscriber and taken back by the last.
        if (actionObservers++ === 0) {
          void ipcRenderer.invoke(EXTENSION_ACTION_IPC.channel, BROWSER_PARTITION, EXTENSION_ACTION_IPC.addObserver)
        }
        let subscribed = true
        return () => {
          if (!subscribed) return
          subscribed = false
          ipcRenderer.removeListener(EXTENSION_ACTION_IPC.update, handler)
          if (--actionObservers === 0) {
            void ipcRenderer.invoke(EXTENSION_ACTION_IPC.channel, BROWSER_PARTITION, EXTENSION_ACTION_IPC.removeObserver)
          }
        }
      }
    }
  },
  links: {
    backlinks: (file) => ipcRenderer.invoke(IPC.linksBacklinks, file)
  },
  history: {
    list: (file) => ipcRenderer.invoke(IPC.historyList, file),
    read: (file, time) => ipcRenderer.invoke(IPC.historyRead, file, time),
    files: () => ipcRenderer.invoke(IPC.historyFiles)
  },
  recovery: {
    keep: (root, files) => ipcRenderer.invoke(IPC.recoveryKeep, root, files),
    offer: () => ipcRenderer.invoke(IPC.recoveryOffer),
    restored: () => ipcRenderer.invoke(IPC.recoveryRestored)
  },
  ipad: {
    addresses: () => ipcRenderer.invoke(IPC.ipadAddresses),
    start: (address) => ipcRenderer.invoke(IPC.ipadStart, address),
    approve: () => ipcRenderer.invoke(IPC.ipadApprove),
    finish: () => ipcRenderer.invoke(IPC.ipadFinish),
    stop: () => ipcRenderer.invoke(IPC.ipadStop),
    onChange: (listener) => listen<[IpadUpdate]>(IPC.ipadChanged, listener)
  },
  drafts: {
    read: (id) => ipcRenderer.invoke(IPC.draftsRead, id),
    write: (id, text) => ipcRenderer.invoke(IPC.draftsWrite, id, text),
    onChange: (listener) => listen<[string, string]>(IPC.draftsChanged, listener),
    saveAs: (name, content) => ipcRenderer.invoke(IPC.draftsSaveAs, name, content)
  },
  timer: {
    get: () => ipcRenderer.invoke(IPC.timerGet),
    act: (action) => ipcRenderer.invoke(IPC.timerAct, action),
    onChange: (listener) => listen<[TimerState]>(IPC.timerChanged, listener),
    onAlarm: (listener) => listen<[TimerAlarm, TimerState]>(IPC.timerAlarm, listener),
    onShow: (listener) => listen<[TimerKind]>(IPC.timerShow, listener)
  },
  tasks: {
    get: () => ipcRenderer.invoke(IPC.tasksGet),
    act: (action) => ipcRenderer.invoke(IPC.tasksAct, action),
    openSource: (id) => ipcRenderer.invoke(IPC.tasksOpenSource, id),
    onOpenSource: (listener) => listen<[TaskSource]>(IPC.tasksOpenSource, listener),
    onChange: (listener) => listen<[TaskState]>(IPC.tasksChanged, listener),
    capture: (line) => ipcRenderer.invoke(IPC.tasksCapture, line),
    closeCapture: () => ipcRenderer.send(IPC.tasksCloseCapture),
    onCaptured: (listener) => listen<[]>(IPC.tasksCaptured, listener)
  },
  word: {
    check: (file, source) => ipcRenderer.invoke(IPC.wordCheck, file, source),
    exportNote: (file, options) => ipcRenderer.invoke(IPC.wordExport, file, options)
  },
  pdf: {
    exportNote: (file, options) => ipcRenderer.invoke(IPC.pdfExport, file, options),
    preview: (file, options) => ipcRenderer.invoke(IPC.pdfPreview, file, options),
    ready: (error, problems) =>
      ipcRenderer.send(IPC.pdfReady, typeof error === 'string' ? error : null, Array.isArray(problems) ? problems : null)
  },
  pdfTools: {
    save: (near, name, data) => ipcRenderer.invoke(IPC.pdfToolsSave, near, name, data),
    saveMany: (near, files) => ipcRenderer.invoke(IPC.pdfToolsSaveMany, near, files),
    convertPhoto: (data) => ipcRenderer.invoke(IPC.pdfToolsConvertPhoto, data),
    confirmDiscard: (count) => ipcRenderer.invoke(IPC.pdfToolsConfirmDiscard, count)
  }
}

contextBridge.exposeInMainWorld('stemma', api)
