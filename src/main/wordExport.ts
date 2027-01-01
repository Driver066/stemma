import { dialog, nativeImage } from 'electron'
import type { BrowserWindow } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { EditorColors } from '../shared/exportColors'
import { isTextNote } from '../shared/drawing'
import { DEFAULT_PDF_EXPORT, normalizePdfExport } from '../shared/pdfExport'
import { listFiles } from './search'
import { readTextFile, resolveInside } from './workspace'

export async function exportNoteToWord(
  root: string, note: string, settings: unknown, owner: BrowserWindow | null, title: string, editor: EditorColors
) {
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
  const [source, context, { wordDocument }] = await Promise.all([
    readTextFile(root, note), wordContext(root, note), import('./wordDocument')
  ])
  const result = await wordDocument(source.content, normalizePdfExport(settings), { ...context, editor })
  // When adding an extension the dialog did not confirm overwriting that other path.
  await fs.writeFile(destination, result.data, { flag: destination === chosen.filePath ? 'w' : 'wx' })
  return { path: destination, warnings: result.warnings }
}

export async function checkWordNote(root: string, note: string, source: string | null) {
  if (!isTextNote(note)) throw new Error('Expected a Markdown note')
  await resolveInside(root, note)
  const text = source ?? (await readTextFile(root, note)).content
  const [context, { wordIssues }] = await Promise.all([wordContext(root, note, true), import('./wordDocument')])
  return wordIssues(text, DEFAULT_PDF_EXPORT, context)
}

async function wordContext(root: string, note: string, checking = false) {
  return {
    note, files: await listFiles(root),
    picture: async (relative: string) => {
      // Resolve through the same workspace boundary as the editor. Never fetch web images.
      const imagePath = await resolveInside(root, relative)
      if ((await fs.stat(imagePath)).size > 32 * 1024 * 1024) return null
      const image = nativeImage.createFromBuffer(await fs.readFile(imagePath))
      if (image.isEmpty()) return null
      return { ...image.getSize(), data: checking ? Buffer.alloc(0) : image.toPNG() }
    }
  }
}
