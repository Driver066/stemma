import { isolateHistory } from '@codemirror/commands'
import type { EditorView } from '@codemirror/view'
import { isTextNote } from '../../../shared/drawing'
import { MARKDOWN_DRAFT_PATH } from '../../../shared/drafts'
import { attachmentName, freePath, withImagePath } from '../../../shared/links'
import { baseName, splitExtension } from '../../../shared/paths'
import type { Action } from '../actions'
import { createChannel } from '../events'
import { recognizeFormula } from '../formulaOcr/request'
import { t } from '../i18n'
import { workspaceFiles } from '../links/fileIndex'
import { saveAttachments } from './attachments'
import { embedAt } from './imageResize'
import { noteCell, notePath } from './notePath'
import { isReading } from './reading'

export interface ImageEdit {
  url: string
  file: string
  recognize(data: Uint8Array): void
  save(data: Uint8Array, reshape: boolean): Promise<void>
}

export const imageEdits = createChannel<ImageEdit>()

/** Keep the exact occurrence the user clicked, including when the same image appears twice. */
export function imageEditAction(editor: EditorView, wrap: HTMLElement, path: string, url: string): Action {
  if (!/\.(png|jpe?g)$/i.test(path)) return null
  const cell = editor.state.facet(noteCell)
  const view = cell?.main ?? editor
  const { state } = view
  const note = state.facet(notePath)()
  if (!isTextNote(note) || note === MARKDOWN_DRAFT_PATH || state.readOnly || isReading(state)) return null
  const node = embedAt(editor, wrap)
  if (!node) return null
  const offset = cell?.start() ?? 0
  const from = node.from + offset
  const to = node.to + offset
  const source = state.sliceDoc(from, to)
  const link = (target: string, reshape: boolean): string | null =>
    withImagePath(source, target, note, workspaceFiles(), reshape)
  if (!link(path, false)) return null
  const check = (): void => {
    // A reload or an edit in a second view can invalidate both offsets, even during a save.
    if (!view.dom.isConnected || view.state.doc !== state.doc || view.state.facet(notePath)() !== note ||
        view.state.readOnly || isReading(view.state)) throw new Error(t('imageEdit.stale'))
  }
  const file = baseName(path)
  const recognize = (data: Uint8Array): void => {
    check()
    // If the cursor is in the image source, Insert must not break or replace the embed.
    const selection = view.state.selection.main
    if (selection.from < to && selection.to > from) view.dispatch({ selection: { anchor: to } })
    recognizeFormula({ kind: 'picture', data, type: 'image/png', mode: 'formula' }, note)
  }
  const save = async (data: Uint8Array, reshape: boolean): Promise<void> => {
    check()
    // A new basename must not shadow a short wiki link to a picture in a different folder.
    const name = freePath('', attachmentName(splitExtension(file).stem + '-edited.png'), workspaceFiles().map(baseName))
    const [copy] = await saveAttachments([{ name, data }], note)
    if (!copy) throw new Error(t('imageEdit.failed'))
    check()
    const insert = link(copy.path, reshape)
    if (!insert) throw new Error(t('imageEdit.failed'))
    view.dispatch({ changes: { from, to, insert }, userEvent: 'input.image', annotations: isolateHistory.of('full') })
  }
  return {
    label: t('imageEdit.menu'),
    run() {
      check()
      imageEdits.publish({ url, file, recognize, save })
    }
  }
}
