import { calloutLook, defaultTitle } from '../editor/callouts'
import { markRenderedBold } from '../editor/boldHan'
import { fileVersion, workspaceFiles } from '../links/fileIndex'
import { fillStructures } from '../chemistry/structurePictures'
import { attachmentUrl } from '../../../shared/notebook'
import { renderNote } from '../print/renderNote'
import { t } from '../i18n'

/**
 * The Markdown of a notebook cell or output as HTML, read as a note is:
 * math, callouts, and pictures from the workspace, named from `notePath`.
 */
export function renderMarkdown(text: string, notePath = '', attachments?: unknown): string {
  return renderNote(text, {
    notePath,
    files: workspaceFiles(),
    calloutLook,
    calloutTitle: defaultTitle,
    translate: t,
    // A cell's own pictures, which only a Markdown cell has.
    attachment: attachments === undefined ? undefined : (name) => attachmentUrl(attachments, name)
  })
}

/**
 * Finishes a rendered cell in the DOM. Markdown cells use the note fonts.
 * Structure files and SMILES blocks in cells and outputs need their pictures.
 */
export function drawStructures(element: HTMLElement | null): void {
  if (!element) return
  if (element.classList.contains('nb-markdown')) markRenderedBold(element)
  void fillStructures(element, fileVersion)
}
