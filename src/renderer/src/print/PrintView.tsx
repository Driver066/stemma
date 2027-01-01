import 'katex/dist/katex.min.css'
import { useEffect, useRef, useState } from 'react'
import { editorColors, exportColors, paperLook } from '../../../shared/exportColors'
import { hasMatchingTitle } from '../../../shared/noteTitle'
import { normalizePdfExport } from '../../../shared/pdfExport'
import type { PdfExportOptions } from '../../../shared/pdfExport'
import { splitExtension, baseName } from '../../../shared/paths'
import { calloutLook, defaultTitle } from '../editor/callouts'
import { loadCalloutKinds } from '../editor/calloutSources'
import { describeError } from '../errors'
import { getSettings } from '../settings'
import { isDarkTheme } from '../theme'
import './print.css'
import { paginateFootnotes } from './pageFootnotes'
import { layoutDiagrams } from '../diagramLayout'
import { fillStructures } from '../chemistry/structurePictures'
import { takeFileList } from '../links/fileIndex'
import { notePlotValues, valuesInOrder } from './plotValues'
import { propertiesTable, renderNote } from './renderNote'
import { coverHtml, layoutHomework } from './homework'
import { readHomeworkInfo } from '../../../shared/homework'
import { t } from '../i18n'
import { createTranslator } from '../../../shared/i18n'

/** The fonts of the text, by the choice in the export dialog. KaTeX keeps its own. */
const FONTS = {
  sans: "system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif",
  serif: "'Times New Roman', Times, 'Songti SC', STSong, SimSun, 'Noto Serif CJK SC', serif"
} as const

function applyPrintColors(note: HTMLElement, choices: PdfExportOptions): void {
  const palette = exportColors(choices.colorTheme, editorColors(getSettings(), isDarkTheme()), choices.paperAppearance)
  // The hidden window may have opened in the opposite look. Base icon
  // colors and the pictures of structures follow the paper instead.
  const root = document.documentElement
  root.dataset.theme = paperLook(choices.paperAppearance)
  if (!palette) return

  const { paper, pattern, headings, named, ...colors } = palette
  root.style.setProperty('--print-paper', paper)
  if (choices.paperPattern && pattern) {
    if (pattern.ticks) {
      // Keep drafting marks out of the text and optional running header.
      root.style.setProperty('--print-ticks', '""')
      root.style.setProperty('--print-side-ticks', pattern.ticks.side)
      if (!choices.header.trim()) root.style.setProperty('--print-top-ticks', pattern.ticks.top)
    } else Object.assign(root.style, pattern.background)
  }
  // Keep the ink on the article. Custom CSS still gets the last word.
  note.dataset.themed = ''
  headings.forEach((color, i) => note.style.setProperty(`--print-h${i + 1}`, color))
  for (const [key, color] of Object.entries(colors)) {
    if (color) note.style.setProperty('--print-' + key, color)
  }
  for (const [key, color] of Object.entries(named)) {
    note.style.setProperty('--' + key, color)
  }
}

/**
 * The hidden page that lays out a note for export to PDF, with the choices
 * of the export dialog (`options`, as JSON). When the note, its pictures and
 * its fonts are in place, it tells the main process, which prints the page.
 */
export function PrintView({ path, options }: { path: string; options: string | null }) {
  const body = useRef<HTMLElement>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    document.documentElement.classList.add('print-page')
    void (async () => {
      try {
        const choices = normalizePdfExport(options ? JSON.parse(options) : {})
        // The titles the app writes: in English if asked, as for a course taught in English.
        const labels = choices.englishLabels ? createTranslator('en') : t
        // The vault's own kinds of callout, as the editor shows them.
        await loadCalloutKinds()
        const [file, files] = await Promise.all([window.stemma.fs.read(path), window.stemma.fs.files()])
        // Drawings find the vault's pictures they show in the list.
        takeFileList(files)
        const plotValues = valuesInOrder(await notePlotValues(file.content, getSettings().valueScope))
        const html = renderNote(file.content, {
          notePath: path,
          files,
          calloutLook,
          calloutTitle: (kind) => defaultTitle(kind, labels),
          plotValues,
          translate: labels
        })
        const stem = splitExtension(baseName(path)).stem
        // The PDF's title in its document properties.
        document.title = stem
        // Homework: the cover, with the assignment, takes the place of the title.
        const info = readHomeworkInfo(file.content)
        const cover = choices.homework
          ? coverHtml(
              { ...info, name: info.name ?? (choices.studentName.trim() || undefined), assignment: info.assignment ?? stem },
              choices.cover
            )
          : ''
        const duplicate = choices.mergeMatchingTitle && hasMatchingTitle(file.content, stem)
        const title = choices.title && !cover && !duplicate ? `<h1 class="print-title">${escapeHtml(stem)}</h1>` : ''
        const properties = choices.properties ? propertiesTable(file.content) : ''
        const note = body.current
        let problems: string[] | undefined
        if (note) {
          note.innerHTML = cover + title + properties + html
          if (choices.homework) problems = layoutHomework(note, choices.problemSplit)
          applyPrintColors(note, choices)
          note.style.setProperty('--print-font', FONTS[choices.font])
          note.style.setProperty('--print-size', `${choices.fontSize}pt`)
          note.style.setProperty('--print-line', String(choices.lineHeight))
          note.dataset.pageBreak = choices.pageBreak
          note.toggleAttribute('data-rule-breaks', choices.ruleBreaks)
        }
        if (choices.css.trim()) {
          const style = document.createElement('style')
          style.textContent = choices.css
          document.head.append(style)
        }
        // Structures are drawn in a worker, then waited for with the pictures.
        if (note) await fillStructures(note)
        // Wait for the pictures and the math fonts, so that the PDF has them.
        const pictures = [...(note?.querySelectorAll('img') ?? [])]
        // A picture from the web may be slow to come, or never come.
        const giveUp = new Promise<void>((resolve) => setTimeout(resolve, 15000))
        await Promise.race([Promise.all(pictures.map((picture) => picture.decode().catch(() => undefined))), giveUp])
        await document.fonts.ready
        if (note && !choices.endnotes) paginateFootnotes(note, choices)
        // Arrows of diagrams go where the math they join was laid out.
        if (note) layoutDiagrams(note)
        window.stemma.pdf.ready(undefined, problems)
      } catch (cause) {
        const reason = describeError(cause)
        setError(reason)
        window.stemma.pdf.ready(reason)
      }
    })()
  }, [path, options])

  return (
    <article className="print-note" ref={body}>
      {error}
    </article>
  )
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)
}
