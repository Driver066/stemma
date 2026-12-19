import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useEffect, useRef, useState } from 'react'
import { BookOpenText } from 'lucide-react'
import { t } from '../i18n'
import { suggestTitles } from './suggestions'
import type { Suggestion } from './suggestions'

export interface DocumentPage {
  pdf: Promise<PDFDocumentProxy>
  number: number
}

interface Props {
  rows: { id: string; part: number[]; range: string }[]
  names: string[]
  edits: Map<string, string>
  setEdits: (edits: Map<string, string>) => void
  documentPage: (n: number) => DocumentPage | null
}

export function SuggestNames({ rows, names, edits, setEdits, documentPage }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const request = useRef<AbortController | null>(null)
  const [results, setResults] = useState<Map<string, Suggestion> | null>(null)
  const [checked, setChecked] = useState(new Set<string>())
  useEffect(() => () => request.current?.abort(), [])

  async function read() {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setResults(null)
    setChecked(new Set())
    dialog.current?.showModal()
    const sources = new Map<Promise<PDFDocumentProxy>, Map<string, number>>()
    for (const row of rows) {
      if (edits.has(row.id)) continue
      const page = documentPage(row.part[0])
      if (!page) continue
      const groups = sources.get(page.pdf) ?? new Map<string, number>()
      groups.set(row.id, page.number)
      sources.set(page.pdf, groups)
    }
    const found = new Map<string, Suggestion>()
    for (const [pdf, groups] of sources) {
      if (controller.signal.aborted) return
      try {
        const titles = await suggestTitles(await pdf, new Set(groups.values()), controller.signal)
        for (const [id, number] of groups) {
          const title = titles.get(number)
          if (title) found.set(id, title)
        }
      } catch {
        // Other source PDFs may still have usable titles.
      }
    }
    if (controller.signal.aborted) return
    setResults(found)
    setChecked(new Set(found.keys()))
  }

  function apply() {
    const next = new Map(edits)
    for (const row of rows) {
      const suggestion = results?.get(row.id)
      if (suggestion && checked.has(row.id) && !next.has(row.id)) next.set(row.id, suggestion.name)
    }
    setEdits(next)
    dialog.current?.close()
  }

  const title = t('pdfTools.names.suggest')
  if (!rows.some(row => documentPage(row.part[0]))) return null
  return (
    <>
      <button className="pdf-toolbox-button" disabled={rows.every(row => edits.has(row.id))} onClick={() => void read()}>
        <BookOpenText size={15} />{title}
      </button>
      <dialog className="split-dialog split-paste split-suggestions" aria-label={title} ref={dialog}
        onClose={() => request.current?.abort()}>
        <strong>{title}</strong>
        <p>{t('pdfTools.names.suggestHint')}</p>
        {!results ? <p role="status">{t('pdfTools.names.reading')}</p> :
          results.size === 0 ? <p role="status">{t('pdfTools.names.noneFound')}</p> :
            <div className="split-choices">
              {rows.map(({ id, range }, i) => {
                const suggestion = results.get(id)
                const selected = checked.has(id)
                return (
                  <label key={id}>
                    <input type="checkbox" checked={selected} disabled={!suggestion} onChange={() => {
                      const next = new Set(checked)
                      if (selected) next.delete(id)
                      else next.add(id)
                      setChecked(next)
                    }} />
                    <span>{t('pdfTools.names.pages', { range })}</span>
                    <span>{suggestion?.name ?? names[i]}.pdf</span>
                    <span className="muted">{suggestion ? t(`pdfTools.names.${suggestion.source}`) :
                      t(edits.has(id) ? 'pdfTools.names.manual' : 'pdfTools.names.unchanged')}</span>
                  </label>
                )
              })}
            </div>}
        <div className="split-actions">
          <button className="dialog-button split-reset" onClick={() => dialog.current?.close()}>{t('dialog.cancel')}</button>
          <button className="dialog-button" data-primary="true" disabled={!checked.size} onClick={apply}>
            {t('pdfTools.names.applySelected', { count: String(checked.size) })}
          </button>
        </div>
      </dialog>
    </>
  )
}
