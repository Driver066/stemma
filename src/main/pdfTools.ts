import { BrowserWindow, dialog } from 'electron'
import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileStem, nameError, nameKey, numberedStem } from '../shared/splitNames'
import type { PdfToolsSaved } from '../shared/api'

/** Where a file is in the workspace, or null if it is outside it. */
function inWorkspace(root: string | null, file: string): string | null {
  if (!root) return null
  const relative = path.relative(root, file)
  const inside = relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
  return inside ? relative.split(path.sep).join('/') : null
}

/** A file name only, never a path somewhere else, ending in .pdf. */
function pdfName(name: unknown, fallback: string): string {
  const base = typeof name === 'string' ? path.basename(name.replace(/[\\/]/g, '-')).trim() : ''
  const stem = (base || fallback).replace(/\.pdf$/i, '')
  return `${stem}.pdf`
}

function bytes(data: unknown): Uint8Array {
  if (!(data instanceof Uint8Array)) throw new TypeError('Expected bytes')
  return data
}

/** Where to suggest saving: the folder `near` is in, inside the workspace, else the workspace itself. */
function suggestedFolder(root: string | null, near: unknown): string | undefined {
  if (!root) return undefined
  if (typeof near !== 'string' || near === '') return root
  const folder = path.resolve(root, near)
  return inWorkspace(root, folder) !== null || folder === root ? folder : root
}

/** Asks where to save a PDF made in the toolbox, suggesting `name` in the folder `near`, and writes it. */
export async function savePdf(options: {
  owner: BrowserWindow | null
  root: string | null
  title: string
  near: unknown
  name: unknown
  data: unknown
}): Promise<PdfToolsSaved | null> {
  const data = bytes(options.data)
  const folder = suggestedFolder(options.root, options.near)
  const name = pdfName(options.name, 'Document')
  const dialogOptions: Electron.SaveDialogOptions = {
    title: options.title,
    defaultPath: folder ? path.join(folder, name) : name,
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  }
  const choice = options.owner
    ? await dialog.showSaveDialog(options.owner, dialogOptions)
    : await dialog.showSaveDialog(dialogOptions)
  if (choice.canceled || !choice.filePath) return null
  const target = /\.pdf$/i.test(choice.filePath) ? choice.filePath : `${choice.filePath}.pdf`
  await fs.writeFile(target, data)
  return { files: [{ path: target, inWorkspace: inWorkspace(options.root, target) }] }
}

/**
 * Asks for a folder and writes the PDFs split off in the toolbox into it.
 * A name that is taken gets a number, so that nothing there is replaced.
 */
export async function savePdfs(options: {
  owner: BrowserWindow | null
  root: string | null
  title: string
  near: unknown
  files: unknown
  conflict: string
  buttons: string[]
}): Promise<PdfToolsSaved | null> {
  if (!Array.isArray(options.files) || options.files.length === 0) throw new TypeError('Expected files')
  const files = options.files.map((file: unknown) => {
    const entry = (typeof file === 'object' && file !== null ? file : {}) as { name?: unknown; data?: unknown }
    const stem = typeof entry.name === 'string' ? fileStem(entry.name) : ''
    if (nameError(stem)) throw new TypeError('Invalid PDF name')
    return { stem, data: bytes(entry.data) }
  })
  const dialogOptions: Electron.OpenDialogOptions = {
    title: options.title,
    defaultPath: suggestedFolder(options.root, options.near),
    properties: ['openDirectory', 'createDirectory']
  }
  const choice = options.owner
    ? await dialog.showOpenDialog(options.owner, dialogOptions)
    : await dialog.showOpenDialog(dialogOptions)
  const folder = choice.filePaths[0]
  if (choice.canceled || !folder) return null
  // Reserve all requested names first so numbering a collision cannot take another row's name.
  const taken = new Set((await fs.readdir(folder)).map(nameKey))
  const reserved = new Set(files.map(file => nameKey(file.stem + '.pdf')))
  const changes: string[] = []
  const planned = files.map(file => {
    let stem = file.stem
    if (taken.has(nameKey(stem + '.pdf'))) {
      let number = 2
      do {
        stem = numberedStem(file.stem, number++)
      } while (taken.has(nameKey(stem + '.pdf')) || reserved.has(nameKey(stem + '.pdf')))
      changes.push(file.stem + '.pdf → ' + stem + '.pdf')
    }
    taken.add(nameKey(stem + '.pdf'))
    return { file, stem }
  })
  if (changes.length) {
    const prompt: Electron.MessageBoxOptions = {
      message: options.conflict, detail: changes.join('\n'), buttons: options.buttons, defaultId: 1, cancelId: 0
    }
    const reply = options.owner ? await dialog.showMessageBox(options.owner, prompt) : await dialog.showMessageBox(prompt)
    if (reply.response !== 1) return null
  }
  const written: PdfToolsSaved['files'] = []
  for (const { file, stem } of planned) {
    const target = path.join(folder, stem + '.pdf')
    let data = file.data
    if (stem !== file.stem) {
      const { PDFDocument } = await import('pdf-lib')
      const pdf = await PDFDocument.load(data)
      pdf.setTitle(stem)
      data = await pdf.save()
    }
    await fs.writeFile(target, data, { flag: 'wx' })
    written.push({ path: target, inWorkspace: inWorkspace(options.root, target) })
  }
  return { files: written }
}

/**
 * A HEIC photo, as an iPhone takes them, as JPEG bytes. The page cannot
 * show HEIC, so macOS's own `sips` converts it; elsewhere it is refused.
 */
export async function convertPhoto(data: unknown, notOnMac: string): Promise<Uint8Array> {
  const input = bytes(data)
  if (process.platform !== 'darwin') throw new Error(notOnMac)
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-photo-'))
  try {
    const from = path.join(folder, 'photo.heic')
    const to = path.join(folder, 'photo.jpg')
    await fs.writeFile(from, input)
    await new Promise<void>((resolve, reject) => {
      execFile('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '90', from, '--out', to], { timeout: 60_000 }, (error) =>
        error ? reject(error) : resolve()
      )
    })
    return new Uint8Array(await fs.readFile(to))
  } finally {
    await fs.rm(folder, { recursive: true, force: true }).catch(() => undefined)
  }
}
