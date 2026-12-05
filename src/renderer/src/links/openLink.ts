import { isNote, lineOfSubpath, resolveMarkdownAddress, resolveWikiTarget } from '../../../shared/links'
import { baseName, parentDir } from '../../../shared/paths'
import { documentText } from '../editor/registry'
import { describeError } from '../errors'
import { diskChanges, notices, openPath } from '../fileOps'
import { t } from '../i18n'
import { refreshFiles, workspaceFiles } from './fileIndex'
import { vaultConfig } from './obsidianConfig'

/**
 * Following links: opening the note or file a link names, at the heading
 * or block it names. A wiki link to a note that does not exist yet creates
 * the note, as in Obsidian.
 */

/** Opens `path`, at the place `subpath` names if it is found. */
async function openAt(path: string, subpath: string | null): Promise<void> {
  if (subpath && isNote(path)) {
    let text = documentText(path)
    if (text === null) text = await window.stemma.fs.read(path).then((file) => file.content, () => null)
    const line = text === null ? null : lineOfSubpath(text, subpath)
    if (line !== null) {
      openPath(path, { line })
      return
    }
  }
  openPath(path)
}

/** Where a new note for an unresolved link goes. */
async function newNotePath(target: string, from: string): Promise<string> {
  const name = /\.[A-Za-z0-9]+$/.test(baseName(target)) ? target : `${target}.md`
  // A link with a folder in it names the note's place from the root.
  if (name.includes('/')) return name.replace(/^\/+/, '')
  const config = await vaultConfig()
  const folder =
    config.newFileLocation === 'current'
      ? parentDir(from)
      : config.newFileLocation === 'folder'
        ? config.newFileFolderPath
        : ''
  return folder === '' ? name : `${folder}/${name}`
}

/** Creates an empty note, with the folders it needs. Resolves to an error message, or null. */
async function createNote(path: string): Promise<string | null> {
  const folders = parentDir(path).split('/').filter(Boolean)
  for (let depth = 1; depth <= folders.length; depth++) {
    // Folders that are already there are fine.
    await window.stemma.fs.create(folders.slice(0, depth).join('/'), 'dir').catch(() => undefined)
  }
  try {
    await window.stemma.fs.create(path, 'file')
  } catch (error) {
    return describeError(error)
  }
  diskChanges.publish([path])
  return null
}

/** Follows `[[target#subpath]]` written in the note at `from`. */
export async function openWikiLink(target: string, subpath: string | null, from: string): Promise<void> {
  let path = resolveWikiTarget(target, from, workspaceFiles())
  if (path === null) {
    // The list may lag behind a file that was just made.
    await refreshFiles()
    path = resolveWikiTarget(target, from, workspaceFiles())
  }
  if (path === null) {
    const wanted = target.trim().replace(/\\/g, '/')
    if (wanted === '' || wanted.startsWith('.')) return
    path = await newNotePath(wanted, from)
    const error = await createNote(path)
    if (error !== null) {
      notices.publish(t('links.cannotCreate', { file: path, reason: error }))
      return
    }
    await refreshFiles()
  }
  await openAt(path, subpath)
}

/** Follows a Markdown link to a file of the workspace. False if it does not lead to one. */
export async function openMarkdownLink(address: string, from: string): Promise<boolean> {
  let path = resolveMarkdownAddress(address, from, workspaceFiles())
  if (path === null) {
    await refreshFiles()
    path = resolveMarkdownAddress(address, from, workspaceFiles())
  }
  if (path === null) return false
  const hash = address.indexOf('#')
  await openAt(path, hash === -1 ? null : decodeURIComponentSafe(address.slice(hash + 1)))
  return true
}

function decodeURIComponentSafe(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
