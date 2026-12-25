import { isolateHistory } from '@codemirror/commands'
import { Fragment, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { historyKindOf } from '../../../shared/historyKinds'
import { canKeepHistory } from '../fileActions'
import { updateSettings, useSettings } from '../settings'
import type { HistoryFile, Snapshot } from '../../../shared/api'
import { diffCounts, lineDiff, restoreChange } from '../../../shared/lineDiff'
import { baseName } from '../../../shared/paths'
import { documentText, editDocumentInPlace, isTextEditor, setDocumentText, subscribeStatus } from '../editor/registry'
import { describeError } from '../errors'
import { toasts } from '../fileOps'
import { getLocale, t, useLocale } from '../i18n'

interface HistoryDialogProps {
  /** The chosen file, or null to show deleted files. */
  path: string | null
  onClose(): void
  onOpenFile(path: string): void
}

type Shown = { kind: 'file'; path: string } | { kind: 'deleted' }

function formatTime(time: number): string {
  return new Date(time).toLocaleString(getLocale(), {
    month: 'short',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit'
  })
}

/**
 * File > File History: the snapshots kept of the file in front, each shown
 * against the text as it is now, and the files that were deleted but have
 * snapshots. A snapshot can be put back, which Undo takes back again.
 */
export function HistoryDialog({ path, onClose, onOpenFile }: HistoryDialogProps) {
  useLocale()
  const settings = useSettings()
  const kind = path ? historyKindOf(path) : null
  const disabled = kind && (!settings.fileHistory || !settings.historyKinds.includes(kind))
  const [shown, setShown] = useState<Shown>(path ? { kind: 'file', path } : { kind: 'deleted' })
  const [snapshots, setSnapshots] = useState<Snapshot[] | null>(null)
  const [deleted, setDeleted] = useState<HistoryFile[] | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [text, setText] = useState<string | null>(null)
  const [current, setCurrent] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const filePath = shown.kind === 'file' ? shown.path : null

  // Handle Escape from the first paint, before the still-focused editor can consume it.
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  // The files with snapshots that are no longer in the workspace.
  useEffect(() => {
    let live = true
    void Promise.all([window.stemma.history.files(), window.stemma.fs.files()]).then(
      ([files, existing]) => {
        const present = new Set(existing)
        if (live) setDeleted(files.filter((file) => !present.has(file.path)))
      },
      () => live && setDeleted([])
    )
    return () => {
      live = false
    }
  }, [])

  // The snapshots of the file shown, and its text as it is now.
  useEffect(() => {
    setSnapshots(null)
    setSelected(null)
    setText(null)
    setError(null)
    setCurrent(null)
    if (filePath === null) return
    let live = true
    void window.stemma.history.list(filePath).then(
      (list) => {
        if (!live) return
        setSnapshots(list)
        setSelected(list[0]?.time ?? null)
      },
      (reason: unknown) => live && setError(describeError(reason))
    )
    const open = documentText(filePath)
    if (open !== null) setCurrent(open)
    else
      void window.stemma.fs.read(filePath).then(
        (file) => live && setCurrent(file.content.replace(/\r\n?/g, '\n')),
        () => live && setCurrent(null)
      )
    return () => {
      live = false
    }
  }, [filePath])

  useEffect(() => {
    setText(null)
    if (filePath === null || selected === null) return
    let live = true
    void window.stemma.history.read(filePath, selected).then(
      (content) => live && setText(content.replace(/\r\n?/g, '\n')),
      (reason: unknown) => live && setError(describeError(reason))
    )
    return () => {
      live = false
    }
  }, [filePath, selected])

  const isDeleted = filePath !== null && deleted?.some((file) => file.path === filePath) === true
  const diff = useMemo(() => (text === null || current === null || isDeleted ? null : lineDiff(current, text)), [text, current, isDeleted])
  const counts = diff ? diffCounts(diff) : null

  const [part, setPart] = useState<number | null>(null)
  const canRestorePart = kind !== null && ['markdown', 'latex', 'code', 'text'].includes(kind) && filePath === path

  // Open a closed file first so partial restores always have an editor undo step.
  useEffect(() => {
    if (part === null || !filePath || !diff || !canRestorePart || !diff[part] || diff[part].kind === 'same') return
    let done = false
    const apply = (): void => {
      if (done || !isTextEditor(filePath)) return
      done = true
      let applied = false
      editDocumentInPlace(filePath, (state) => {
        if (state.doc.toString() !== current) return null
        applied = true
        return { changes: restoreChange(diff, part), annotations: isolateHistory.of('full'), userEvent: 'input.restore' }
      })
      if (applied) {
        toasts.publish(t('history.partRestored'))
        onClose()
      } else {
        setError(t('history.changed'))
        setPart(null)
      }
    }
    const stop = subscribeStatus(() => queueMicrotask(apply))
    const timeout = window.setTimeout(() => {
      if (!done) {
        done = true
        setError(t('history.changed'))
        setPart(null)
      }
    }, 10000)
    apply()
    return () => {
      done = true
      stop()
      window.clearTimeout(timeout)
    }
  }, [part, canRestorePart, current, filePath, diff, onClose])

  const restore = async (): Promise<void> => {
    if (filePath === null || text === null || selected === null) return
    try {
      if (isDeleted) {
        await window.stemma.fs.createBinary(filePath, new TextEncoder().encode(text))
        onOpenFile(filePath)
        toasts.publish(t('history.restoredFile', { name: baseName(filePath) }))
      } else {
        // In an open file of text as an edit, so that Undo takes it back; in an open
        // notebook as its new content; otherwise on disk.
        const edited = isTextEditor(filePath)
          ? editDocumentInPlace(filePath, (state) => ({ changes: { from: 0, to: state.doc.length, insert: text }, userEvent: 'input' }))
          : setDocumentText(filePath, text)
        if (!edited) await window.stemma.fs.write(filePath, text)
        onOpenFile(filePath)
        toasts.publish(t('history.restored', { time: formatTime(selected) }))
      }
      onClose()
    } catch (reason) {
      setError(describeError(reason))
    }
  }

  return (
    <div className="pdf-export-layer" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="pdf-export-dialog history-dialog" role="dialog" aria-label={t('history.title')}>
        <header className="pdf-export-header">
          <h2>{t('history.title')}</h2>
          <span className="muted history-path" title={filePath ?? undefined}>{filePath ?? t('history.deleted')}</span>
        </header>
        <div className="pdf-export-body" inert={part !== null}>
          <nav className="history-list" aria-label={t('history.snapshots')}>
            {path && (
              <button
                type="button"
                className="history-file"
                aria-current={filePath === path}
                onClick={() => setShown({ kind: 'file', path })}
              >
                {baseName(path)}
              </button>
            )}
            {filePath === path && path !== null && (
              <ul className="history-snapshots">
                {snapshots?.map((snapshot) => (
                  <SnapshotItem key={snapshot.time} snapshot={snapshot} selected={selected} onSelect={setSelected} />
                ))}
                {path && !canKeepHistory(path) ? (
                  <li className="history-empty muted">{t('ctx.unsupported')}</li>
                ) : disabled && kind ? (
                  <li className="history-empty muted">
                    {t(settings.fileHistory ? 'ctx.historyOff' : 'ctx.allOff')}
                    <button type="button" className="settings-button" onClick={() => void updateSettings({
                      fileHistory: true, historyKinds: [...new Set([...settings.historyKinds, kind])]
                    })}>{t(settings.fileHistory ? 'ctx.enable' : 'ctx.enableAll')}</button>
                  </li>
                ) : snapshots?.length === 0 && <li className="history-empty muted">{t('history.none')}</li>}
              </ul>
            )}
            <button
              type="button"
              className="history-file"
              aria-current={shown.kind === 'deleted' || isDeleted}
              onClick={() => setShown({ kind: 'deleted' })}
            >
              {t('history.deleted')}
              {deleted && deleted.length > 0 && <span className="history-count">{deleted.length}</span>}
            </button>
            {(shown.kind === 'deleted' || isDeleted) && (
              <ul className="history-snapshots">
                {deleted?.map((file) => (
                  <li key={file.path}>
                    <button
                      type="button"
                      className="history-snapshot"
                      aria-selected={filePath === file.path}
                      onClick={() => setShown({ kind: 'file', path: file.path })}
                    >
                      <span>{baseName(file.path)}</span>
                      <span className="muted">{file.path}</span>
                    </button>
                    {filePath === file.path && (
                      <ul className="history-snapshots history-nested">
                        {snapshots?.map((snapshot) => (
                          <SnapshotItem key={snapshot.time} snapshot={snapshot} selected={selected} onSelect={setSelected} />
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
                {deleted?.length === 0 && <li className="history-empty muted">{t('history.noneDeleted')}</li>}
              </ul>
            )}
          </nav>
          <section className="history-preview" aria-label={t('history.preview')}>
            {error && <p className="history-error">{error}</p>}
            {counts && (
              <p className="history-summary muted">
                {counts.added === 0 && counts.removed === 0
                  ? t('history.same')
                  : t('history.counts', { added: String(counts.added), removed: String(counts.removed) })}
              </p>
            )}
            <pre className="history-text">
              {diff
                ? diff.map((line, index) => (
                    <Fragment key={index}>
                      {canRestorePart && line.kind !== 'same' && (!index || diff[index - 1].kind === 'same') && (
                        <button
                          type="button"
                          className="history-part"
                          onClick={() => {
                            setPart(index)
                            if (filePath) onOpenFile(filePath)
                          }}
                        >
                          {t('history.part')}
                        </button>
                      )}
                      <div className="history-line" data-kind={line.kind}>
                        <span className="history-mark">{line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : ' '}</span>
                        {line.text || ' '}
                      </div>
                    </Fragment>
                  ))
                : text}
            </pre>
          </section>
        </div>
        <footer className="pdf-export-footer">
          <span className="muted history-hint">{t('history.hint')}</span>
          <span className="pdf-export-spacer" />
          <button
            type="button"
            className="dialog-button"
            disabled={text === null}
            onClick={() => text !== null && void navigator.clipboard.writeText(text).then(() => toasts.publish(t('history.copied')))}
          >
            {t('history.copy')}
          </button>
          <button type="button" className="dialog-button" onClick={onClose}>
            {t('history.close')}
          </button>
          <button
            type="button"
            className="dialog-button"
            data-primary="true"
            disabled={part !== null || text === null || (counts !== null && counts.added === 0 && counts.removed === 0)}
            onClick={() => void restore()}
          >
            {isDeleted ? t('history.restoreFile') : t('history.restore')}
          </button>
        </footer>
      </div>
    </div>
  )
}

function SnapshotItem({ snapshot, selected, onSelect }: { snapshot: Snapshot; selected: number | null; onSelect(time: number): void }) {
  return (
    <li>
      <button type="button" className="history-snapshot" aria-selected={selected === snapshot.time} onClick={() => onSelect(snapshot.time)}>
        <span>{formatTime(snapshot.savedAt)}</span>
        <span className="muted">{t('history.size', { size: String(snapshot.size) })}</span>
      </button>
    </li>
  )
}
