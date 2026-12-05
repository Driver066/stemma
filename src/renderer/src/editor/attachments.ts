import type { Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import {
  attachmentFolder,
  freePath,
  isImage,
  markdownAddressFor,
  pastedImageName,
  wikiTargetFor
} from '../../../shared/links'
import { describeError } from '../errors'
import { diskChanges, notices } from '../fileOps'
import { t } from '../i18n'
import { refreshFiles, workspaceFiles } from '../links/fileIndex'
import { vaultConfig } from '../links/obsidianConfig'
import type { VaultConfig } from '../links/obsidianConfig'
import { notePath } from './notePath'

/**
 * Pictures and other files pasted or dropped into a note are saved in the
 * vault's attachment folder and linked where they were put, as Obsidian
 * does. A file dragged from the file tree into a note becomes a link to it.
 */

/** The drag data that carries a workspace file's path out of the file tree. */
export const WORKSPACE_PATH_TYPE = 'application/x-stemma-path'

/** Extensions for the picture types a clipboard holds. */
const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp'
}

/** How a link to `path` is written in the note at `from`, embedded or not. */
function linkTo(path: string, from: string, config: VaultConfig): string {
  const embed = isImage(path) || /\.pdf$/i.test(path)
  if (config.useMarkdownLinks) {
    return `${embed ? '!' : ''}[](${markdownAddressFor(path, from)})`
  }
  return `${embed ? '!' : ''}[[${wikiTargetFor(path, workspaceFiles())}]]`
}

/** Saves files in the attachment folder. Resolves to the paths they were saved at. */
async function saveFiles(files: { name: string; data: Uint8Array }[], from: string, config: VaultConfig): Promise<string[]> {
  await refreshFiles()
  const folder = attachmentFolder(config.attachmentFolderPath, from)
  const saved: string[] = []
  for (const file of files) {
    const taken = [...workspaceFiles(), ...saved]
    let path = freePath(folder, file.name, taken)
    try {
      try {
        await window.stemma.fs.createBinary(path, file.data)
      } catch {
        // Made by someone else meanwhile: once more, with the next free name.
        path = freePath(folder, file.name, [...taken, path])
        await window.stemma.fs.createBinary(path, file.data)
      }
      saved.push(path)
    } catch (error) {
      notices.publish(t('links.cannotCreate', { file: path, reason: describeError(error) }))
    }
  }
  if (saved.length > 0) {
    diskChanges.publish(saved)
    await refreshFiles()
  }
  return saved
}

/** Writes links to `paths` at `pos`, or in place of the selection, and puts the cursor after them. */
function insertLinks(view: EditorView, paths: string[], config: VaultConfig, pos?: number): void {
  if (paths.length === 0) return
  const from = view.state.facet(notePath)()
  const text = paths.map((path) => linkTo(path, from, config)).join('\n')
  // The text may have changed while the files were saved.
  const at = pos === undefined ? undefined : Math.min(pos, view.state.doc.length)
  const range = at === undefined ? view.state.selection.main : { from: at, to: at }
  view.dispatch({
    changes: { from: range.from, to: range.to, insert: text },
    selection: { anchor: range.from + text.length },
    userEvent: 'input.paste',
    scrollIntoView: true
  })
  view.focus()
}

async function read(file: File, name: string): Promise<{ name: string; data: Uint8Array }> {
  return { name, data: new Uint8Array(await file.arrayBuffer()) }
}

function onPaste(event: ClipboardEvent, view: EditorView): boolean {
  const pictures = [...(event.clipboardData?.files ?? [])].filter((file) => file.type in IMAGE_EXTENSIONS)
  if (pictures.length === 0) return false
  event.preventDefault()
  const from = view.state.facet(notePath)()
  const now = new Date()
  void (async () => {
    const config = await vaultConfig()
    // A copied picture file keeps its name; a screenshot gets a dated one.
    const files = await Promise.all(
      pictures.map((file) =>
        read(file, file.name && file.name !== 'image.png' ? file.name : pastedImageName(now, IMAGE_EXTENSIONS[file.type]))
      )
    )
    insertLinks(view, await saveFiles(files, from, config), config)
  })()
  return true
}

function onDrop(event: DragEvent, view: EditorView): boolean {
  const transfer = event.dataTransfer
  if (!transfer) return false
  const pos = view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? view.state.selection.main.head
  const workspacePath = transfer.getData(WORKSPACE_PATH_TYPE)
  if (workspacePath) {
    event.preventDefault()
    void vaultConfig().then((config) => insertLinks(view, [workspacePath], config, pos))
    return true
  }
  const dropped = [...transfer.files]
  if (dropped.length === 0) return false
  event.preventDefault()
  const from = view.state.facet(notePath)()
  void (async () => {
    const config = await vaultConfig()
    const files = await Promise.all(dropped.map((file) => read(file, file.name || 'file')))
    insertLinks(view, await saveFiles(files, from, config), config, pos)
  })()
  return true
}

/** Pasting and dropping files into a note. */
export const attachments: Extension = EditorView.domEventHandlers({
  paste: onPaste,
  drop: onDrop,
  dragover(event) {
    const types = event.dataTransfer?.types ?? []
    if (!types.includes('Files') && !types.includes(WORKSPACE_PATH_TYPE)) return false
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    return false
  }
})
