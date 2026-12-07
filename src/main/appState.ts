import { promises as fs } from 'node:fs'
import path from 'node:path'

/**
 * What the app remembers between starts, apart from the settings: the
 * folders opened lately, and the folders that windows showed when it quit.
 */
export interface AppState {
  /** The folder opened last, in any window. */
  lastWorkspace?: string
  /** Folders opened lately, the latest first. */
  recentWorkspaces?: string[]
  /** The folders of the windows open at the last quit, to open again at the next start. */
  openWorkspaces?: string[]
}

/** How many folders the list of recent folders keeps. */
export const RECENT_LIMIT = 12

/** The list of recent folders with `folder` put first. */
export function withRecent(list: readonly string[] | undefined, folder: string, limit = RECENT_LIMIT): string[] {
  const key = folderKey(folder)
  return [folder, ...(list ?? []).filter((item) => folderKey(item) !== key)].slice(0, limit)
}

/** The list of recent folders without `folder`. */
export function withoutRecent(list: readonly string[] | undefined, folder: string): string[] {
  const key = folderKey(folder)
  return (list ?? []).filter((item) => folderKey(item) !== key)
}

/**
 * What tells two paths of a folder apart: none of a trailing separator,
 * and, on macOS and Windows, whose disks ignore it, no case either.
 */
export function folderKey(folder: string, platform: NodeJS.Platform = process.platform): string {
  const trimmed = folder.length > 1 ? folder.replace(/[\\/]+$/, '') : folder
  return platform === 'darwin' || platform === 'win32' ? trimmed.toLowerCase() : trimmed
}

/** Reads and writes the state file. */
export class AppStateStore {
  private state: AppState | null = null
  private writing: Promise<void> = Promise.resolve()

  constructor(private readonly file: string) {}

  async load(): Promise<AppState> {
    if (this.state) return this.state
    try {
      const read = JSON.parse(await fs.readFile(this.file, 'utf8')) as unknown
      this.state = typeof read === 'object' && read !== null ? sanitize(read as Record<string, unknown>) : {}
    } catch {
      this.state = {}
    }
    return this.state
  }

  /**
   * Changes the state and writes it. Changes take turns, each building on
   * the one before, so that no change undoes another. Resolves to the new
   * state once it is written.
   */
  update(change: (state: AppState) => AppState): Promise<AppState> {
    const next = this.writing.then(async () => {
      const state = change(await this.load())
      this.state = state
      await fs.mkdir(path.dirname(this.file), { recursive: true })
      await fs.writeFile(this.file, JSON.stringify(state, null, 2), 'utf8')
      return state
    })
    this.writing = next.then(
      () => undefined,
      (error: unknown) => console.error('Could not store the app state:', error)
    )
    return next.catch(() => this.state ?? {})
  }
}

function sanitize(input: Record<string, unknown>): AppState {
  const strings = (value: unknown): string[] | undefined =>
    Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item !== '') : undefined
  return {
    ...(typeof input.lastWorkspace === 'string' ? { lastWorkspace: input.lastWorkspace } : {}),
    ...(strings(input.recentWorkspaces) ? { recentWorkspaces: strings(input.recentWorkspaces) } : {}),
    ...(strings(input.openWorkspaces) ? { openWorkspaces: strings(input.openWorkspaces) } : {})
  }
}
