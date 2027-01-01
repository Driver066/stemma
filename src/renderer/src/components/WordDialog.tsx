import { useEffect, useRef, useState } from 'react'
import { wordPaper } from '../../../shared/exportColors'
import { PAGE_SIZES, MARGIN_PRESETS, PDF_FONTS, PDF_LIMITS, normalizePdfExport } from '../../../shared/pdfExport'
import type { PdfExportOptions } from '../../../shared/pdfExport'
import { t } from '../i18n'
import { getSettings } from '../settings'
import type { WordIssue } from '../../../shared/api'
import { baseName } from '../../../shared/paths'
import { countProblems, isNote } from '../../../shared/problems'
import { documentText } from '../editor/registry'
import { useProblemsAt } from '../problems/store'
import { ExportThemePicker } from './ExportThemePicker'
import { countText, SeverityIcon } from './ProblemsPanel'
import { ArrowUpRight, CircleCheck, FileText, ImageOff, Sigma } from 'lucide-react'

function Review({ path, onJump }: { path: string; onJump(line: number): void }) {
  const problems = useProblemsAt(path).filter((p) => !isNote(p.severity))
  const [issues, setIssues] = useState<WordIssue[] | 'checking' | 'failed'>('checking')
  useEffect(() => {
    let current = true
    setIssues('checking')
    void window.stemma.word.check(path, documentText(path)).then(
      (result) => { if (current) setIssues(result) },
      () => { if (current) setIssues('failed') }
    )
    return () => { current = false }
  }, [path])
  const format = Array.isArray(issues) ? issues : []
  const clean = !problems.length && !format.length && Array.isArray(issues)
  const line = (n: number) => <span className="word-line">{t('quickOpen.line', { line: String(n) })}</span>
  return (
    <section className="word-review" aria-live="polite">
      {clean && <span className="word-ready"><CircleCheck size={16} />{t('word.ready')}</span>}
      {issues === 'checking' && t('word.checking')}
      {issues === 'failed' && t('word.failed')}
      {(format.length > 0 || problems.length > 0) && <>
        <div className="word-issues">
          {problems.length > 0 && <h3>{t('word.source')} · {countText(countProblems(problems))}</h3>}
          {problems.map((p, i) => (
            <button type="button" key={i} onClick={() => onJump(p.line)} title={p.message}>
              <SeverityIcon severity={p.severity} />{line(p.line)}
              <span>{p.source && p.source + ' · '}{p.message}</span><ArrowUpRight size={14} />
            </button>
          ))}
          {format.length > 0 && <h3>{t('word.substitutions')} · {format.length}</h3>}
          {format.map(({ kind, line: n, sample }, i) => (
            <button type="button" key={kind + i} onClick={() => onJump(n)} title={sample}>
              {kind === 'image' ? <ImageOff size={14} /> : <Sigma size={14} />}{line(n)}
              <span>{t(kind === 'image' ? 'word.image' : 'word.equation')} · {sample}</span><ArrowUpRight size={14} />
            </button>
          ))}
        </div>
        <p>{t('word.jump')}</p>
      </>}
    </section>
  )
}


/** Start with the familiar paper and text choices, keeping Word overrides local to this export. */
export function WordDialog({ path, onJump, onClose, onExport }: {
  path: string
  onJump(line: number): void
  onClose(): void
  onExport(choices: PdfExportOptions): Promise<void>
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [choices, set] = useState<PdfExportOptions>(() => {
    const saved = getSettings().pdfExport
    return { ...saved, paperAppearance: wordPaper(saved.paperAppearance), paperPattern: false }
  })
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  const change = (values: Partial<PdfExportOptions>): void => set({ ...choices, ...values })
  return (
    <dialog ref={ref} className="word-dialog" aria-label={t('word.title')} onCancel={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault()
        if (busy) return
        setBusy(true)
        void onExport(choices).finally(() => setBusy(false))
      }}>
        <header>
          <FileText size={23} />
          <div><strong>{t('word.title')}</strong><div title={path}>{baseName(path)}</div></div>
        </header>
        <Review path={path} onJump={onJump} />
        <label>{t('export.paper')}
          <select name="paperAppearance" value={choices.paperAppearance}
            onChange={(e) => set(normalizePdfExport({ paperAppearance: e.target.value }, choices))}>
            <option value="white">{t('export.paper.white')}</option>
            <option value="light">{t('export.paper.light')}</option>
          </select>
        </label>
        <ExportThemePicker
          word
          value={choices.colorTheme}
          paper={choices.paperAppearance}
          onChange={(colorTheme) => change({ colorTheme })}
        />
        <label>{t('word.paper')}
          <select name="pageSize" value={choices.pageSize}
            onChange={(e) => change({ pageSize: e.target.value as PdfExportOptions['pageSize'] })}>
            {PAGE_SIZES.filter((p) => p !== 'custom' || choices.pageSize === 'custom').map((p) =>
              <option key={p} value={p}>{p === 'custom' ? t('pdfDialog.pageSize.custom') : p}</option>)}
          </select>
        </label>
        <label>{t('pdfDialog.landscape')}
          <input type="checkbox" className="settings-switch" checked={choices.landscape}
            onChange={(e) => change({ landscape: e.target.checked })} />
        </label>
        <label>{t('pdfDialog.margins')}
          <select name="margin" value={choices.margin}
            onChange={(e) => change({ margin: e.target.value as PdfExportOptions['margin'] })}>
            {MARGIN_PRESETS.filter((m) => m !== 'custom' || choices.margin === 'custom').map((m) =>
              <option key={m} value={m}>{t(`pdfDialog.margin.${m}`)}</option>)}
          </select>
        </label>
        <label>{t('pdfDialog.font')}
          <select name="font" value={choices.font} onChange={(e) => change({ font: e.target.value as PdfExportOptions['font'] })}>
            {PDF_FONTS.map((f) => <option key={f} value={f}>{t(`pdfDialog.font.${f}`)}</option>)}
          </select>
        </label>
        {(['fontSize', 'lineHeight'] as const).map((name) => (
          <label key={name}>{t(`pdfDialog.${name}`)}{name === 'fontSize' && ' (pt)'}
            <input name={name} type="number" required {...PDF_LIMITS[name]} step={name === 'fontSize' ? 0.5 : 0.05}
              defaultValue={choices[name]} onChange={(e) => change({ [name]: e.target.valueAsNumber })} />
          </label>
        ))}
        <footer>
          <button type="button" onClick={onClose}>{t('dialog.cancel')}</button>
          <button type="submit" disabled={busy}>{t('pdfDialog.export')}</button>
        </footer>
      </form>
    </dialog>
  )
}
