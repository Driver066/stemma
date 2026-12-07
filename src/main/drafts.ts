import { dialog } from 'electron'
import type { BrowserWindow } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { isDraftId } from '../shared/drafts'
import type { DraftSaved } from '../shared/drafts'

/**
 * Where the scratchpad keeps its larger drafts, such as a structure or a
 * notebook: one file each in the app's own folder, so that they outlive a
 * quit or a crash. Each is written whole to a file beside it and then moved
 * over it, so that a crash while writing leaves the one before.
 */

export class DraftStore {
  constructor(private readonly folder: string) {}

  private file(id: unknown): string {
    if (!isDraftId(id)) throw new TypeError('Unknown draft')
    return path.join(this.folder, `${id}.json`)
  }

  async read(id: unknown): Promise<string | null> {
    try {
      return await fs.readFile(this.file(id), 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  }

  /** Keeps `text` as the draft, or forgets the draft when `text` is empty. */
  async write(id: unknown, text: unknown): Promise<void> {
    if (typeof text !== 'string') throw new TypeError('Expected a string')
    const file = this.file(id)
    if (text === '') {
      await fs.rm(file, { force: true })
      return
    }
    await fs.mkdir(this.folder, { recursive: true })
    const temporary = `${file}.${process.pid}.tmp`
    await fs.writeFile(temporary, text, 'utf8')
    await fs.rename(temporary, file)
  }
}

export interface SaveAsOptions {
  owner: BrowserWindow | null
  /** The open folder, where the dialog starts, if any. */
  root: string | null
  title: string
  name: unknown
  content: unknown
}

/** The extension of a file name, for the dialog's filter. */
function extensionOf(name: string): string | null {
  return /\.([A-Za-z0-9]+)$/.exec(name)?.[1] ?? null
}

/**
 * Asks where to save a draft as a file of its own, and writes it there.
 * Resolves to where it went, or null if the user cancelled.
 */
export async function saveDraftAs(options: SaveAsOptions): Promise<DraftSaved | null> {
  const { owner, root, title } = options
  if (typeof options.name !== 'string') throw new TypeError('Expected a string')
  // A name only, never a path somewhere else.
  const name = path.basename(options.name.replace(/[\\/]/g, '-')) || 'Draft'
  const content = options.content
  if (typeof content !== 'string' && !(content instanceof Uint8Array)) throw new TypeError('Expected text or bytes')
  const extension = extensionOf(name)
  const dialogOptions: Electron.SaveDialogOptions = {
    title,
    defaultPath: root ? path.join(root, name) : name,
    filters: extension ? [{ name: extension.toUpperCase(), extensions: [extension] }] : undefined
  }
  const choice = owner ? await dialog.showSaveDialog(owner, dialogOptions) : await dialog.showSaveDialog(dialogOptions)
  if (choice.canceled || !choice.filePath) return null
  await fs.writeFile(choice.filePath, content)
  if (!root) return { path: choice.filePath, inWorkspace: null }
  const relative = path.relative(root, choice.filePath)
  const inside = relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
  return { path: choice.filePath, inWorkspace: inside ? relative.split(path.sep).join('/') : null }
}
