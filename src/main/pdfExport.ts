import { BrowserWindow, dialog, ipcMain } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { IPC } from '../shared/api'
import type { PdfExportResult, PdfPreview } from '../shared/api'
import { marginsOf, marginTemplate, normalizePdfExport, printLayout } from '../shared/pdfExport'
import type { PdfExportOptions } from '../shared/pdfExport'

/** How long the hidden page may take to lay out a note before the export gives up. */
const LAYOUT_TIMEOUT_MS = 30_000

export interface RenderOptions {
  /** The workspace folder and the note in it. */
  root: string
  note: string
  /** The choices of the export dialog; anything invalid falls back to the defaults. */
  choices: unknown
  /** The print date, as `{date}` in the header and footer shows it. */
  date: string
  /** Loads the app's page into a window, with `hash` after its address. */
  loadPage(window: BrowserWindow, hash: string): Promise<void>
  webPreferences: Electron.WebPreferences
}

export interface ExportOptions extends RenderOptions {
  /** The window the save dialog belongs to. */
  owner: BrowserWindow | null
  dialogTitle: string
}

function noteStem(note: string): string {
  return path.posix.basename(note).replace(/\.(md|markdown)$/i, '')
}

/**
 * Lays the note out in a hidden page as it reads in the editor, with the
 * choices of the export dialog, and prints that page to PDF.
 */
export async function renderNotePdf(options: RenderOptions): Promise<PdfPreview> {
  const { note } = options
  const choices: PdfExportOptions = normalizePdfExport(options.choices)
  const page = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: options.webPreferences })
  page.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  page.webContents.on('will-navigate', (event) => event.preventDefault())
  try {
    // In homework mode, the titles of the problems, as the page found them.
    let titles: string[] | null = null
    const ready = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        ipcMain.removeListener(IPC.pdfReady, onReady)
        reject(new Error('The note took too long to lay out'))
      }, LAYOUT_TIMEOUT_MS)
      function onReady(event: Electron.IpcMainEvent, error?: unknown, problems?: unknown): void {
        if (event.sender !== page.webContents) return
        clearTimeout(timer)
        ipcMain.removeListener(IPC.pdfReady, onReady)
        if (Array.isArray(problems)) titles = problems.map((title) => String(title))
        if (typeof error === 'string') reject(new Error(error))
        else resolve()
      }
      ipcMain.on(IPC.pdfReady, onReady)
    })
    const hash = new URLSearchParams({ print: note, options: JSON.stringify(choices) }).toString()
    await options.loadPage(page, hash)
    await ready
    const fill = { title: noteStem(note), date: options.date }
    const margins = marginsOf(choices)
    const header = marginTemplate(choices.header, fill, margins)
    const footer = marginTemplate(choices.footer, fill, margins)
    const printed = await page.webContents.printToPDF({
      ...printLayout(choices),
      printBackground: true,
      preferCSSPageSize: false,
      displayHeaderFooter: header !== null || footer !== null,
      headerTemplate: header ?? '<span></span>',
      footerTemplate: footer ?? '<span></span>',
      // Chromium builds the outline from the tags of the page, so it needs them.
      generateDocumentOutline: choices.outline,
      generateTaggedPDF: choices.outline
    })
    if (!choices.homework) return { data: new Uint8Array(printed), problems: null }
    const { problemRanges, takeProblemMarks } = await import('../shared/homework')
    const marked = await takeProblemMarks(new Uint8Array(printed))
    return { data: marked.data, problems: problemRanges(titles ?? [], marked.starts, marked.pages) }
  } finally {
    page.destroy()
  }
}

/**
 * Asks where to save and writes the note as a PDF. Resolves to the file
 * written, or null if the user cancelled.
 */
export async function exportNoteToPdf(options: ExportOptions): Promise<PdfExportResult | null> {
  const { owner, root, note } = options
  const dialogOptions: Electron.SaveDialogOptions = {
    title: options.dialogTitle,
    defaultPath: path.join(root, path.posix.dirname(note), `${noteStem(note)}.pdf`),
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  }
  const choice = owner ? await dialog.showSaveDialog(owner, dialogOptions) : await dialog.showSaveDialog(dialogOptions)
  if (choice.canceled || !choice.filePath) return null
  const { data, problems } = await renderNotePdf(options)
  await fs.writeFile(choice.filePath, data)
  const relative = path.relative(root, choice.filePath)
  const inside = relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
  return { path: choice.filePath, inWorkspace: inside ? relative.split(path.sep).join('/') : null, problems }
}
