/**
 * The contract between the main process and the renderer.
 *
 * All paths that cross this boundary are relative to the workspace root and
 * use forward slashes. The renderer never sees or supplies absolute paths.
 */

export interface WorkspaceInfo {
  /** Absolute path of the workspace folder, for display only. */
  root: string
  /** The folder name, shown in the title bar. */
  name: string
}

export interface DirEntry {
  name: string
  /** Path relative to the workspace root, with forward slashes. */
  path: string
  kind: 'file' | 'dir'
}

export interface FileContent {
  content: string
  /** Modification time on disk when the file was read. */
  mtimeMs: number
}

export type WriteResult =
  | { ok: true; mtimeMs: number }
  /** The file changed on disk since it was last read, so nothing was written. */
  | { ok: false; reason: 'conflict'; mtimeMs: number }

export type MenuCommand = 'save' | 'open-folder' | 'toggle-sidebar'

export interface StemmaApi {
  platform: string
  /** The interface language tag chosen by the main process, such as "zh-CN". */
  locale: string
  workspace: {
    /** The workspace restored from the last session, if it still exists. */
    current(): Promise<WorkspaceInfo | null>
    /** Shows the folder picker. Resolves to null if the user cancels. */
    pick(): Promise<WorkspaceInfo | null>
  }
  fs: {
    list(dir: string): Promise<DirEntry[]>
    read(path: string): Promise<FileContent>
    /**
     * Writes a file. When `expectedMtimeMs` is given and the file on disk is
     * newer, the write is refused with a conflict instead of overwriting.
     */
    write(path: string, content: string, expectedMtimeMs?: number): Promise<WriteResult>
  }
  /** Subscribes to application menu commands. Returns an unsubscribe function. */
  onMenuCommand(listener: (command: MenuCommand) => void): () => void
  /**
   * Registers the handler that saves all unsaved documents before the window
   * closes. It resolves to the paths that could not be saved; if there are
   * any, the user is asked before the window closes.
   */
  onBeforeClose(handler: () => Promise<string[]>): () => void
}

export const IPC = {
  workspaceCurrent: 'workspace:current',
  workspacePick: 'workspace:pick',
  fsList: 'fs:list',
  fsRead: 'fs:read',
  fsWrite: 'fs:write',
  menuCommand: 'menu:command',
  beforeClose: 'app:before-close',
  readyToClose: 'app:ready-to-close',
  locale: 'app:locale'
} as const
