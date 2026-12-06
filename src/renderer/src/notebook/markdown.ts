import { calloutLook, defaultTitle } from '../editor/callouts'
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
 * Draws the structures of Markdown rendered by `renderMarkdown`: structure
 * files and SMILES blocks come as pictures without a source until then.
 * For the `ref` of the element the HTML is put in.
 */
export function drawStructures(element: HTMLElement | null): void {
  if (element) void fillStructures(element, fileVersion)
}
