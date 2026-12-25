import { dialog, nativeImage } from 'electron'
import type { BrowserWindow } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { isTextNote } from '../shared/drawing'
import { normalizePdfExport } from '../shared/pdfExport'
import { listFiles } from './search'
import { readTextFile, resolveInside } from './workspace'
import { wordDocument } from './wordDocument'

export async function exportNoteToWord(root: string, note: string, settings: unknown, owner: BrowserWindow | null, title: string) {
  if (!isTextNote(note)) throw new Error('Expected a Markdown note')
  const file = await resolveInside(root, note)
  const options = {
    title,
    defaultPath: file.replace(/\.(md|markdown)$/i, '.docx'),
    filters: [{ name: 'Word', extensions: ['docx'] }]
  }
  const chosen = owner ? await dialog.showSaveDialog(owner, options) : await dialog.showSaveDialog(options)
  if (chosen.canceled || !chosen.filePath) return null
  const destination = path.extname(chosen.filePath).toLowerCase() === '.docx' ? chosen.filePath : chosen.filePath + '.docx'
  const [source, files] = await Promise.all([readTextFile(root, note), listFiles(root)])
  const result = await wordDocument(source.content, normalizePdfExport(settings), {
    note, files,
    picture: async (relative) => {
      // Resolve through the same workspace boundary as the editor. Never fetch web images.
      const imagePath = await resolveInside(root, relative)
      if ((await fs.stat(imagePath)).size > 32 * 1024 * 1024) return null
      const image = nativeImage.createFromBuffer(await fs.readFile(imagePath))
      if (image.isEmpty()) return null
      return { ...image.getSize(), data: image.toPNG() }
    }
  })
  // When adding an extension the dialog did not confirm overwriting that other path.
  await fs.writeFile(destination, result.data, { flag: destination === chosen.filePath ? 'w' : 'wx' })
  return { path: destination, warnings: result.warnings }
}
