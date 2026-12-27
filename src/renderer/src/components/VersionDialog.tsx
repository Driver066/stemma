import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ChevronDown, Files } from 'lucide-react'
import { diffCounts, lineDiff } from '../../../shared/lineDiff'
import { baseName, joinPath, parentDir, splitExtension } from '../../../shared/paths'
import { documentAt } from '../editor/registry'
import { t } from '../i18n'

type Choice = 'cancel' | 'copy' | 'overwrite'
interface Versions {
  kind: 'conflict' | 'export' | 'unsaved'
  path: string
  copy: string
  before: string
  after: string
}

interface Review extends Versions {
  finish(choice: Choice): void
}

let show: ((review: Review) => void) | null = null

/** Nothing can write until the user chooses. Closing the workspace cancels any pending choice. */
export function reviewVersions(versions: Versions): Promise<Choice> {
  return new Promise((finish) => {
    if (!show) finish('cancel')
    else show({ ...versions, finish })
  })
}

/** A suggestion only. The eventual write still has to create this name exclusively. */
export async function copyPath(path: string): Promise<string> {
  const { stem, extension } = splitExtension(baseName(path))
  for (let number = 2; ; number++) {
    const next = joinPath(parentDir(path), stem + '-' + number + extension)
    if (!documentAt(next) && await window.stemma.fs.mtime(next) === null) return next
  }
}

export function VersionDialog() {
  const [request, setRequest] = useState<Review | null>(null)
  useLayoutEffect(() => {
    let pending: Review | null = null
    show = (review) => {
      if (pending) return review.finish('cancel')
      pending = review
      setRequest({ ...review, finish(choice) {
        pending = null
        setRequest(null)
        review.finish(choice)
      } })
    }
    return () => {
      show = null
      pending?.finish('cancel')
    }
  }, [])
  return request && <ReviewDialog review={request} />
}

function ReviewDialog({ review }: { review: Review }) {
  const { path, before, after, copy, kind, finish } = review
  const dialog = useRef<HTMLDialogElement>(null)
  const conflict = kind === 'conflict'
  const [expanded, setExpanded] = useState(conflict)
  const [confirm, setConfirm] = useState(false)
  const lines = useMemo(() => lineDiff(before.replace(/\r\n?/g, '\n'), after.replace(/\r\n?/g, '\n')), [before, after])
  const counts = diffCounts(lines)
  const changed = lines.findIndex((line) => line.kind !== 'same')
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    element.querySelector<HTMLButtonElement>('[data-primary]')?.focus()
    return () => element.close()
  }, [])
  useLayoutEffect(() => {
    if (expanded) dialog.current?.querySelector('.history-line:not([data-kind="same"])')?.scrollIntoView({ block: 'center' })
  }, [expanded])
  return (
    <dialog ref={dialog} className="version-dialog" aria-labelledby="version-heading"
      onCancel={(event) => { event.preventDefault(); finish('cancel') }}>
      <header>
        <Files aria-hidden="true" size={21} />
        <h2 id="version-heading">{t(conflict ? 'versions.conflict' : 'versions.export', { file: baseName(path) })}</h2>
      </header>
      <p>{t(conflict ? 'versions.keepBoth' : kind === 'unsaved' ? 'versions.unsaved' : 'versions.edited', { file: baseName(copy) })}</p>
      <button type="button" className="version-toggle" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>
        <ChevronDown aria-hidden="true" size={16} />
        {t('versions.compare')}
        <span>{t(conflict ? 'versions.disk' : 'versions.current')} −{counts.removed}</span>
        <ArrowRight aria-hidden="true" size={14} />
        <span>{t(conflict ? 'versions.mine' : 'versions.generated')} +{counts.added}</span>
      </button>
      {expanded && (
        <pre className="history-text" tabIndex={0}>
          {changed < 0 ? t('versions.same') : lines.map((line, i) => (
            <div className="history-line" data-kind={line.kind} key={i}>
              <span className="history-mark">{line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : ' '}</span>
              {line.text || ' '}
            </div>
          ))}
        </pre>
      )}
      {confirm && <p role="alert">{t('versions.warning', { file: baseName(path) })}</p>}
      <footer>
        {kind !== 'unsaved' && <button type="button" className="dialog-button version-danger"
          onClick={() => confirm ? finish('overwrite') : setConfirm(true)}>
          {t(confirm ? 'versions.confirm' : 'versions.overwrite')}
        </button>}
        <button type="button" className="dialog-button" onClick={() => finish('cancel')}>{t('dialog.cancel')}</button>
        <button type="button" className="dialog-button" data-primary="true" onClick={() => finish('copy')}>
          {t(conflict ? 'versions.copy' : 'versions.exportCopy')}
        </button>
      </footer>
    </dialog>
  )
}
