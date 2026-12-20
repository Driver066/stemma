import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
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
