import { useEffect, useRef, useState } from 'react'
import { PAGE_SIZES, MARGIN_PRESETS, PDF_FONTS, PDF_LIMITS } from '../../../shared/pdfExport'
import type { PdfExportOptions } from '../../../shared/pdfExport'
import { t } from '../i18n'
import { getSettings } from '../settings'

/** Start with the familiar paper and text choices, keeping Word overrides local to this export. */
export function WordDialog({ onClose, onExport }: {
  onClose(): void
  onExport(choices: PdfExportOptions): Promise<void>
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [choices, set] = useState(() => getSettings().pdfExport)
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
        <strong>{t('word.title')}</strong>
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
