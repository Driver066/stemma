import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/api'
import type { MenuCommand, StemmaApi } from '../shared/api'
import type { KernelEvent } from '../shared/kernel'
import type { DocsEvent } from '../shared/docs'
import type { RunEvent } from '../shared/run'
import type { TexEvent } from '../shared/latex'
import type { Settings } from '../shared/settings'
import type { ServerLanguage } from '../shared/languageServer'
import type { TerminalEvent } from '../shared/terminal'
import type { UserSnippets } from '../shared/userSnippets'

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
    pick: () => ipcRenderer.invoke(IPC.workspacePick)
  },
  fs: {
    list: (dir) => ipcRenderer.invoke(IPC.fsList, dir),
    read: (file) => ipcRenderer.invoke(IPC.fsRead, file),
    write: (file, content, expectedMtimeMs) =>
      ipcRenderer.invoke(IPC.fsWrite, file, content, expectedMtimeMs),
    writeBinary: (file, data, expectedMtimeMs) =>
      ipcRenderer.invoke(IPC.fsWriteBinary, file, data, expectedMtimeMs),
    mtime: (file) => ipcRenderer.invoke(IPC.fsMtime, file),
    create: (file, kind) => ipcRenderer.invoke(IPC.fsCreate, file, kind),
    createBinary: (file, data) => ipcRenderer.invoke(IPC.fsCreateBinary, file, data),
    move: (from, to) => ipcRenderer.invoke(IPC.fsMove, from, to),
    trash: (file) => ipcRenderer.invoke(IPC.fsTrash, file),
    reveal: (file) => ipcRenderer.invoke(IPC.fsReveal, file),
    files: () => ipcRenderer.invoke(IPC.fsFiles),
    search: (query, scope) => ipcRenderer.invoke(IPC.fsSearch, query, scope)
  },
  onFilesChanged(listener) {
    const handler = (_event: Electron.IpcRendererEvent, paths: string[]): void => listener(paths)
    ipcRenderer.on(IPC.fsChanged, handler)
    return () => ipcRenderer.removeListener(IPC.fsChanged, handler)
  },
  showContextMenu: (items) => ipcRenderer.invoke(IPC.contextMenu, items),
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
    create: (cols, rows, cwd) => ipcRenderer.invoke(IPC.terminalCreate, cols, rows, cwd),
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
    input: (id, text) => ipcRenderer.invoke(IPC.runInput, id, text),
    tools: () => ipcRenderer.invoke(IPC.runTools),
    choices: (language) => ipcRenderer.invoke(IPC.runChoices, language),
    onEvent(listener) {
      const handler = (_event: Electron.IpcRendererEvent, runEvent: RunEvent): void =>
        listener(runEvent)
      ipcRenderer.on(IPC.runEvent, handler)
      return () => ipcRenderer.removeListener(IPC.runEvent, handler)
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
    onEvent(listener) {
      const handler = (_event: Electron.IpcRendererEvent, kernelEvent: KernelEvent): void => listener(kernelEvent)
      ipcRenderer.on(IPC.kernelEvent, handler)
      return () => ipcRenderer.removeListener(IPC.kernelEvent, handler)
    }
  },
  formulas: {
    scan: () => ipcRenderer.invoke(IPC.formulasScan)
  },
  functions: {
    scan: () => ipcRenderer.invoke(IPC.functionsScan)
  },
  docs: {
    list: () => ipcRenderer.invoke(IPC.docsList),
    install: (id) => ipcRenderer.invoke(IPC.docsInstall, id),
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
  menu: {
    setContext: (context) => ipcRenderer.send(IPC.menuContext, context),
    popupLanguage: () => ipcRenderer.send(IPC.menuPopupLanguage)
  },
  code: {
    format: (language, text, file) => ipcRenderer.invoke(IPC.codeFormat, language, text, file),
    texdoc: (name) => ipcRenderer.invoke(IPC.codeTexdoc, name)
  },
  onBeforeClose(handler) {
    const listener = (): void => {
      void handler()
        .catch(() => [] as string[])
        .then((unsaved) => ipcRenderer.send(IPC.readyToClose, unsaved))
    }
    ipcRenderer.on(IPC.beforeClose, listener)
    return () => ipcRenderer.removeListener(IPC.beforeClose, listener)
  },
  pdf: {
    exportNote: (file, options) => ipcRenderer.invoke(IPC.pdfExport, file, options),
    preview: (file, options) => ipcRenderer.invoke(IPC.pdfPreview, file, options),
    ready: (error) => ipcRenderer.send(IPC.pdfReady, typeof error === 'string' ? error : null)
  }
}

contextBridge.exposeInMainWorld('stemma', api)
