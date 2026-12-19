import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, RotateCcw, X } from 'lucide-react'
import { SuggestNames } from './SuggestNames'
import type { DocumentPage } from './SuggestNames'
import { BatchNames } from './BatchNames'
import { defaultRule, fileStem, numberDuplicates } from '../../../shared/splitNames'
import type { checkNames, NamingRule, splitRows } from '../../../shared/splitNames'
import { t } from '../i18n'

interface Props {
  documentPage: (n: number) => DocumentPage | null
  rows: ReturnType<typeof splitRows>
  names: string[]
  errors: ReturnType<typeof checkNames>
  rule: NamingRule
  setRule: (rule: NamingRule) => void
  edits: Map<string, string>
  setEdits: (edits: Map<string, string>) => void
  thumbnail: (n: number, side: number) => ReactNode
}

export function SplitNames(props: Props) {
  const { rows, names, errors, edits, setEdits, thumbnail, rule, setRule } = props
  const [open, setOpen] = useState(true)
  const [preview, setPreview] = useState<{ part: number[]; index: number } | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const expanded = open
  const update = (id: string, value: string) => setEdits(new Map(edits).set(id, value))

  function fixDuplicates() {
    const next = new Map(edits)
    numberDuplicates(names).forEach((value, i) => {
      if (value !== names[i]) next.set(rows[i].id, value)
    })
    setEdits(next)
  }

  return (
    <section className="split-names" onKeyDown={event => event.stopPropagation()}>
      <div className="split-actions">
        <button type="button" className="pdf-toolbox-button" aria-expanded={expanded}
          onClick={() => setOpen(!expanded)}>
          {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          {t('pdfTools.names.title')}
        </button>
        {!expanded && errors.some(Boolean) && <span className="split-error">{t(`pdfTools.names.${errors.find(Boolean)!}`)}</span>}
        {!expanded && <span className="muted">{fileStem(names[0])}.pdf{rows.length > 1 && ' …'}</span>}
        {errors.includes('duplicate') &&
          <button className="dialog-button" onClick={fixDuplicates}>{t('pdfTools.names.number')}</button>}
        {expanded && <BatchNames {...props} />}
        {expanded && <SuggestNames {...props} />}
        {expanded && <button className="pdf-toolbox-button split-reset" disabled={!edits.size && rule === defaultRule}
          onClick={() => {
            setEdits(new Map())
            setRule(defaultRule)
          }}>
          <RotateCcw size={13} />{t('pdfTools.names.reset')}
        </button>}
      </div>
      {expanded && <div className="split-list" ref={list}>
        {rows.map(({ id, range, part }, i) => {
          const error = errors[i]
          return (
            <div className="split-row" key={id}>
              <button className="split-preview" aria-label={t('pdfTools.names.preview', { range })}
                onClick={() => {
                  setPreview({ part, index: 0 })
                  dialog.current?.showModal()
                }}>
                {thumbnail(part[0], 34)}
                {t('pdfTools.names.pages', { range })}
              </button>
              <input value={names[i]} spellCheck={false} aria-label={t('pdfTools.names.name', { range })}
                aria-invalid={!!error} onFocus={event => event.target.select()}
                onChange={event => update(id, event.target.value)}
                onBlur={() => {
                  const value = fileStem(names[i])
                  if (value !== names[i]) update(id, value)
                }}
                onKeyDown={event => {
                  if (event.nativeEvent.isComposing || !['Enter', 'Tab'].includes(event.key)) return
                  const next = list.current?.querySelectorAll('input')[i + (event.shiftKey ? -1 : 1)]
                  if (next) {
                    event.preventDefault()
                    next.focus()
                  }
                }}
              />
              <span className="muted">.pdf</span>
              {error && <span className="split-error">{t(`pdfTools.names.${error}`)}</span>}
            </div>
          )
        })}
      </div>}
      <dialog className="split-dialog" ref={dialog} onClose={() => setPreview(null)}>
        {preview && <>
        {thumbnail(preview.part[preview.index], Math.floor(Math.min(540, window.innerHeight * 0.68, window.innerWidth * 0.8)))}
        <div className="split-actions">
          <button className="pdf-toolbox-button" aria-label={t('pdfTools.names.previous')} disabled={!preview.index}
            onClick={() => setPreview({ ...preview, index: preview.index - 1 })}><ChevronLeft size={16} /></button>
          {t('pdfTools.pageLabel', { number: String(preview.part[preview.index]) })}
          <button className="pdf-toolbox-button" aria-label={t('pdfTools.names.next')} disabled={preview.index === preview.part.length - 1}
            onClick={() => setPreview({ ...preview, index: preview.index + 1 })}><ChevronRight size={16} /></button>
          <button className="pdf-toolbox-button split-reset" aria-label={t('pdfTools.names.close')}
            onClick={() => dialog.current?.close()}><X size={16} /></button>
        </div>
        </>}
      </dialog>
    </section>
  )
}
