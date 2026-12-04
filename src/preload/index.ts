import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/api'
import type { MenuCommand, StemmaApi } from '../shared/api'

const api: StemmaApi = {
  platform: process.platform,
  locale: ipcRenderer.sendSync(IPC.locale) as string,
  workspace: {
    current: () => ipcRenderer.invoke(IPC.workspaceCurrent),
    pick: () => ipcRenderer.invoke(IPC.workspacePick)
  },
  fs: {
    list: (dir) => ipcRenderer.invoke(IPC.fsList, dir),
    read: (file) => ipcRenderer.invoke(IPC.fsRead, file),
    write: (file, content, expectedMtimeMs) =>
      ipcRenderer.invoke(IPC.fsWrite, file, content, expectedMtimeMs)
  },
  onMenuCommand(listener) {
    const handler = (_event: Electron.IpcRendererEvent, command: MenuCommand): void =>
      listener(command)
    ipcRenderer.on(IPC.menuCommand, handler)
    return () => ipcRenderer.removeListener(IPC.menuCommand, handler)
  },
  onBeforeClose(handler) {
    const listener = (): void => {
      void handler()
        .catch(() => [] as string[])
        .then((unsaved) => ipcRenderer.send(IPC.readyToClose, unsaved))
    }
    ipcRenderer.on(IPC.beforeClose, listener)
    return () => ipcRenderer.removeListener(IPC.beforeClose, listener)
  }
}

contextBridge.exposeInMainWorld('stemma', api)
