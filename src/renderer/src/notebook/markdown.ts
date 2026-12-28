import { calloutLook, defaultTitle } from '../editor/callouts'
import { markRenderedBold } from '../editor/boldHan'
import { fileVersion, workspaceFiles } from '../links/fileIndex'
import { fillStructures } from '../chemistry/structurePictures'
import { attachmentUrl } from '../../../shared/notebook'
import { renderNote } from '../print/renderNote'
import type { RenderContext } from '../print/renderNote'
import { watchDiagram } from '../diagramLayout'
import { t } from '../i18n'
import './markdown.css'

/**
 * The Markdown of a notebook cell or output as HTML, read as a note is:
 * math, callouts, and pictures from the workspace, named from `notePath`.
 */
export function renderMarkdown(text: string, notePath = '', attachments?: unknown, context?: Partial<RenderContext>): string {
  return renderNote(text, {
    ...context,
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
export function drawStructures(element: HTMLElement | null): void | (() => void) {
  if (!element) return
  if (element.classList.contains('nb-markdown')) markRenderedBold(element)
  void fillStructures(element, fileVersion)
  // Arrows join the typeset nodes, even after a font loads or a hidden answer opens.
  if (!element.matches('.nb-markdown, .nb-text-markdown')) return
  const diagrams = element.querySelectorAll<HTMLElement>('.diagram[data-arrows]')
  if (diagrams.length) {
    const stops = Array.from(diagrams, watchDiagram)
    return () => stops.forEach((stop) => stop())
  }
}
