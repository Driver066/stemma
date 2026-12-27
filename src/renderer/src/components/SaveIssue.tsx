import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { resolveConflict } from '../editor/conflict'
import type { ConflictAction } from '../editor/conflict'
import { isSameOrInside } from '../../../shared/paths'
import { diskChanges } from '../fileOps'
import { showSaveIssue } from '../notifications'
import { t } from '../i18n'

/** Collapsing this card never resolves the conflict or discards the edit. */
export function SaveIssue({ path, children }: { path: string; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => showSaveIssue.subscribe((file) => {
    if (path === file) setCollapsed(false)
  }), [path])
  if (collapsed) return null
  return (
    <div className="editor-banner" role="alert">
      <button type="button" aria-label={t('app.dismiss')} onClick={() => setCollapsed(true)}><X size={14} /></button>
      {children}
    </div>
  )
}

/** Moving the file away is a different choice from changing it in place. */
export function SaveConflict({ path, reload }: { path: string; reload(content: string): void }) {
  const [missing, setMissing] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let revision = 0
    const check = (): void => {
      const current = ++revision
      void window.stemma.fs.mtime(path).then(
        (mtime) => current === revision && setMissing(mtime === null),
        () => current === revision && setMissing(false)
      )
    }
    check()
    const stop = diskChanges.subscribe((paths) => {
      if (paths.some((entry) => !entry || isSameOrInside(path, entry))) check()
    })
    return () => {
      revision++
      stop()
    }
  }, [path])
  const act = (action: ConflictAction) => {
    setBusy(true)
    void resolveConflict(path, action, reload).finally(() => setBusy(false))
  }
  if (missing === null) return null
  return (
    <SaveIssue path={path}>
      <span>{t(missing ? 'versions.missing' : 'editor.conflict')}</span>
      {missing ? (
        <button type="button" disabled={busy} onClick={() => act('recreate')}>{t('versions.recreate')}</button>
      ) : (
        <>
          <button type="button" disabled={busy} onClick={() => act('reload')}>{t('editor.reload')}</button>
          <button type="button" disabled={busy} onClick={() => act('compare')}>{t('versions.compare')}</button>
        </>
      )}
      <button type="button" disabled={busy} onClick={() => act('copy')}>{t('versions.copy')}</button>
    </SaveIssue>
  )
}
