import { FileText } from 'lucide-react'
import type { Citation } from '../../../shared/studyCards'
import { baseName } from '../../../shared/paths'
import { t } from '../i18n'
import { showPdfExcerpt } from '../latex/sync'
import { notices } from '../fileOps'

export function Sources({ items }: { items?: Citation[] }) {
  if (!items?.length) return null
  return <div className="card-sources">
    {items.map((item, index) => <button key={index} type="button" className="card-link" title={item.pdf}
      onClick={async () => {
        const missing = () => notices.publish(t('cards.pdfMissing'))
        if (await window.stemma.fs.mtime(item.pdf).catch(() => null) === null) return missing()
        showPdfExcerpt({ ...item, onMissing: missing })
      }}><FileText size={13}/>{t('cards.source', { name: baseName(item.pdf), n: String(item.page) })}</button>)}
  </div>
}
