import { drawingName, isEmptyScene, isTextNote, serializeScene } from '../../../shared/drawing'
import type { DrawingScene } from '../../../shared/drawing'
import { attachmentEdit, holdAttachmentSelection, saveAttachments } from '../editor/attachments'
import { focusedEditorAt, isRegistered } from '../editor/registry'

/** Save a standalone, editable copy of a drawing and embed it at the cursor. */
export async function insertDrawing(activePath: string, scene: DrawingScene): Promise<boolean> {
  if (!isTextNote(activePath) || isEmptyScene(scene)) return false
  const document = focusedEditorAt(activePath)
  const view = document?.view?.()
  if (!document || !view) return false
  const target = holdAttachmentSelection(view)
  if (!target) return false
  try {
    const data = new TextEncoder().encode(serializeScene(scene))
    const [saved] = await saveAttachments([{ name: drawingName(new Date()), data }], activePath)
    if (!saved || !isRegistered(document) || document.path !== activePath || document.view?.() !== view) return false
    const place = target.current()
    if (!place) return false
    const line = view.state.doc.lineAt(place.from)
    const text = `${place.from === line.from ? '' : '\n'}${saved.link}\n`
    view.dispatch({ ...attachmentEdit(place, text), userEvent: 'input.command' })
    if (!place.edited && document.active?.()) view.focus()
    return true
  } finally {
    target.release()
  }
}
