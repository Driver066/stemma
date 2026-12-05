import 'katex/dist/katex.min.css'
import { useEffect, useRef, useState } from 'react'
import { splitExtension, baseName } from '../../../shared/paths'
import { calloutLook, defaultTitle } from '../editor/callouts'
import { describeError } from '../errors'
import { getSettings } from '../settings'
import './print.css'
import { renderNote } from './renderNote'

/**
 * The hidden page that lays out a note for export to PDF. When the note,
 * its pictures and its fonts are in place, it tells the main process,
 * which prints the page.
 */
export function PrintView({ path }: { path: string }) {
  const body = useRef<HTMLElement>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    document.documentElement.classList.add('print-page')
    void (async () => {
      try {
        const [file, files] = await Promise.all([window.stemma.fs.read(path), window.stemma.fs.files()])
        const html = renderNote(file.content, {
          notePath: path,
          files,
          calloutLook,
          calloutTitle: defaultTitle
        })
        const title = getSettings().inlineTitle
          ? `<h1 class="print-title">${escapeHtml(splitExtension(baseName(path)).stem)}</h1>`
          : ''
        if (body.current) body.current.innerHTML = title + html
        // Wait for the pictures and the math fonts, so that the PDF has them.
        const pictures = [...(body.current?.querySelectorAll('img') ?? [])]
        // A picture from the web may be slow to come, or never come.
        const giveUp = new Promise<void>((resolve) => setTimeout(resolve, 15000))
        await Promise.race([Promise.all(pictures.map((picture) => picture.decode().catch(() => undefined))), giveUp])
        await document.fonts.ready
        window.stemma.pdf.ready()
      } catch (cause) {
        const reason = describeError(cause)
        setError(reason)
        window.stemma.pdf.ready(reason)
      }
    })()
  }, [path])

  return (
    <article className="print-note" ref={body}>
      {error}
    </article>
  )
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)
}
