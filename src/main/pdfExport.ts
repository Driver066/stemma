import { BrowserWindow, dialog, ipcMain } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { IPC } from '../shared/api'

/** How long the hidden page may take to lay out a note before the export gives up. */
const LAYOUT_TIMEOUT_MS = 30_000

/** The page numbers at the foot of each page. */
const FOOTER =
  '<div style="width:100%;font-size:8px;color:#888;text-align:center;font-family:sans-serif">' +
  '<span class="pageNumber"></span> / <span class="totalPages"></span></div>'

export interface ExportOptions {
  /** The window the save dialog belongs to. */
  owner: BrowserWindow | null
  /** The workspace folder and the note in it. */
  root: string
  note: string
  dialogTitle: string
  /** Loads the app's page into a window, with `hash` after its address. */
  loadPage(window: BrowserWindow, hash: string): Promise<void>
  webPreferences: Electron.WebPreferences
}

/**
 * Asks where to save, lays the note out in a hidden page as it reads in
 * the editor, and prints that page to a PDF. Resolves to the file written,
 * or null if the user cancelled.
 */
export async function exportNoteToPdf(options: ExportOptions): Promise<string | null> {
  const { owner, root, note } = options
  const stem = path.posix.basename(note).replace(/\.(md|markdown)$/i, '')
  const dialogOptions: Electron.SaveDialogOptions = {
    title: options.dialogTitle,
    defaultPath: path.join(root, path.posix.dirname(note), `${stem}.pdf`),
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  }
  const choice = owner ? await dialog.showSaveDialog(owner, dialogOptions) : await dialog.showSaveDialog(dialogOptions)
  if (choice.canceled || !choice.filePath) return null

  const page = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: options.webPreferences })
  page.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  page.webContents.on('will-navigate', (event) => event.preventDefault())
  try {
    const ready = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        ipcMain.removeListener(IPC.pdfReady, onReady)
        reject(new Error('The note took too long to lay out'))
      }, LAYOUT_TIMEOUT_MS)
      function onReady(event: Electron.IpcMainEvent, error?: unknown): void {
        if (event.sender !== page.webContents) return
        clearTimeout(timer)
        ipcMain.removeListener(IPC.pdfReady, onReady)
        if (typeof error === 'string') reject(new Error(error))
        else resolve()
      }
      ipcMain.on(IPC.pdfReady, onReady)
    })
    await options.loadPage(page, `print=${encodeURIComponent(note)}`)
    await ready
    const data = await page.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: FOOTER
    })
    await fs.writeFile(choice.filePath, data)
    return choice.filePath
  } finally {
    page.destroy()
  }
}
