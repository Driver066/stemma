/**
 * The settings of an Obsidian vault that decide where Stemma puts new
 * files, read from `.obsidian/app.json` when the workspace is a vault.
 */
export interface VaultConfig {
  /** Where a note made by following a link goes: the vault's root, the linking note's folder, or `newFileFolderPath`. */
  newFileLocation: 'root' | 'current' | 'folder'
  newFileFolderPath: string
  /**
   * Where pasted and dropped pictures go: a folder from the root, `/` for
   * the root, `./` for the note's folder, or `./name` for a folder beside it.
   */
  attachmentFolderPath: string
  /** Whether new links are written as Markdown links rather than wiki links. */
  useMarkdownLinks: boolean
  /** Obsidian's "Excluded files": paths and regular expressions that searches leave out. */
  userIgnoreFilters: string[]
}

const DEFAULTS: VaultConfig = {
  newFileLocation: 'root',
  newFileFolderPath: '',
  attachmentFolderPath: '/',
  useMarkdownLinks: false,
  userIgnoreFilters: []
}

/** The vault's settings, or the defaults if it has none or they cannot be read. */
export async function vaultConfig(): Promise<VaultConfig> {
  let raw: unknown
  try {
    raw = JSON.parse((await window.stemma.fs.read('.obsidian/app.json')).content)
  } catch {
    return DEFAULTS
  }
  if (typeof raw !== 'object' || raw === null) return DEFAULTS
  const input = raw as Record<string, unknown>
  const text = (value: unknown, fallback: string): string => (typeof value === 'string' ? value : fallback)
  const location = input.newFileLocation
  return {
    newFileLocation: location === 'current' || location === 'folder' ? location : 'root',
    newFileFolderPath: text(input.newFileFolderPath, '').replace(/^\/+|\/+$/g, ''),
    attachmentFolderPath: text(input.attachmentFolderPath, '/'),
    useMarkdownLinks: input.useMarkdownLinks === true,
    userIgnoreFilters: Array.isArray(input.userIgnoreFilters)
      ? input.userIgnoreFilters.filter((filter): filter is string => typeof filter === 'string')
      : []
  }
}
