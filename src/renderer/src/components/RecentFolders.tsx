import { useEffect, useState } from 'react'
import type { MouseEvent } from 'react'
import type { RecentFolder } from '../../../shared/api'
import { t, useLocale } from '../i18n'

interface RecentFoldersProps {
  /** Opens a folder of the list in this window, or with `newWindow` in a window of its own. */
  onOpen(path: string, newWindow: boolean): void
}

/** The welcome page's list of the folders opened lately. */
export function RecentFolders({ onOpen }: RecentFoldersProps) {
  useLocale()
  const [folders, setFolders] = useState<RecentFolder[] | null>(null)

  useEffect(() => {
    let current = true
    const load = (): void => {
      void window.stemma.workspace.recent().then((list) => {
        if (current) setFolders(list)
      })
    }
    load()
    // Another window opens folders too, and the menu can empty the list.
    const stop = window.stemma.workspace.onRecentChange(load)
    // A window that closes frees its folder, which this window may then open.
    window.addEventListener('focus', load)
    return () => {
      current = false
      stop()
      window.removeEventListener('focus', load)
    }
  }, [])

  if (!folders || folders.length === 0) return null
  const modifier = window.stemma.platform === 'darwin' ? '⌘' : 'Ctrl'
  const open = (event: MouseEvent, folder: RecentFolder): void => {
    onOpen(folder.path, event.metaKey || event.ctrlKey)
  }
  return (
    <section className="recent-folders" aria-label={t('welcome.recent')}>
      <h2 title={t('welcome.recentHint', { modifier })}>{t('welcome.recent')}</h2>
      <ul>
        {folders.map((folder) => (
          <li key={folder.path} className="recent-folder">
            <button
              type="button"
              className="recent-folder-open"
              aria-label={t('welcome.recentOpen', { name: folder.name })}
              title={folder.path}
              onClick={(event) => open(event, folder)}
            >
              <span className="recent-folder-name">{folder.name}</span>
              <span className="recent-folder-path">{folder.display}</span>
              {folder.openElsewhere && <span className="recent-folder-badge">{t('welcome.recentElsewhere')}</span>}
            </button>
            <button
              type="button"
              className="icon-button recent-folder-action"
              title={t('welcome.recentNewWindow')}
              aria-label={`${t('welcome.recentNewWindow')}: ${folder.name}`}
              onClick={() => onOpen(folder.path, true)}
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <rect x="2" y="4.5" width="9.5" height="9" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
                <path d="M6 2.5h6.4c.9 0 1.6.7 1.6 1.6V10" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
            </button>
            <button
              type="button"
              className="icon-button recent-folder-action"
              title={t('welcome.recentRemove')}
              aria-label={`${t('welcome.recentRemove')}: ${folder.name}`}
              onClick={() => void window.stemma.workspace.forgetRecent(folder.path)}
            >
              <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
