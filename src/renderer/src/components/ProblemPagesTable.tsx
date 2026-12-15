import { useEffect, useRef, useState } from 'react'
import { pageSpan, problemTable } from '../../../shared/homework'
import type { ProblemPages } from '../../../shared/homework'
import { t, useLocale } from '../i18n'

/**
 * Which pages each problem of a homework is on, as Gradescope asks when the
 * PDF is handed in, with a button that copies the table as text.
 */
export function ProblemPagesTable({ problems }: { problems: ProblemPages[] }) {
  useLocale()
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])
  if (problems.length === 0) return <p className="problem-pages-empty muted">{t('homework.noProblems')}</p>
  return (
    <div className="problem-pages">
      <div className="problem-pages-head">
        <span>{t('homework.tableTitle')}</span>
        <button
          type="button"
          className="dialog-button problem-pages-copy"
          onClick={() => {
            void navigator.clipboard
              .writeText(problemTable(problems, { page: t('homework.page'), pages: t('homework.pages') }))
              .then(() => setCopied(true))
          }}
        >
          {copied ? t('homework.copied') : t('homework.copy')}
        </button>
      </div>
      <table className="problem-pages-table">
        <thead>
          <tr>
            <th>#</th>
            <th>{t('homework.problem')}</th>
            <th>{t('homework.pagesColumn')}</th>
          </tr>
        </thead>
        <tbody>
          {problems.map((problem, index) => (
            <tr key={index}>
              <td>{index + 1}</td>
              <td className="problem-pages-title">{problem.title}</td>
              <td className="problem-pages-span">{pageSpan(problem)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Shown once a homework is exported: the table of problems and pages, to match them in Gradescope. */
export function ProblemPagesDialog({ file, problems, onClose }: { file: string; problems: ProblemPages[]; onClose(): void }) {
  useLocale()
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    close.current?.focus()
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="pdf-export-layer" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="problem-pages-dialog" role="dialog" aria-modal="true" aria-label={t('homework.dialogTitle')}>
        <header className="pdf-export-header">
          <h2>{t('homework.dialogTitle')}</h2>
          <span className="muted">{file}</span>
        </header>
        <div className="problem-pages-body">
          <p className="muted">{t('homework.dialogHint')}</p>
          <ProblemPagesTable problems={problems} />
        </div>
        <footer className="pdf-export-footer">
          <span className="pdf-export-spacer" />
          <button ref={close} type="button" className="dialog-button" data-primary="true" onClick={onClose}>
            {t('homework.done')}
          </button>
        </footer>
      </div>
    </div>
  )
}
