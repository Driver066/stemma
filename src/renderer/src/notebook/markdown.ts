import { calloutLook, defaultTitle } from '../editor/callouts'
import { workspaceFiles } from '../links/fileIndex'
import { renderNote } from '../print/renderNote'

/**
 * The Markdown of a notebook cell or output as HTML, read as a note is:
 * math, callouts, and pictures from the workspace, named from `notePath`.
 */
export function renderMarkdown(text: string, notePath = ''): string {
  return renderNote(text, { notePath, files: workspaceFiles(), calloutLook, calloutTitle: defaultTitle })
}
