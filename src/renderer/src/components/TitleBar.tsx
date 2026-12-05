import { t } from '../i18n'
import { GearIcon } from './EditorTab'

interface TitleBarProps {
  title: string | null
  sidebarVisible: boolean
  onToggleSidebar(): void
  /** Absent while no folder is open, since the settings open in a tab. */
  onOpenSettings?: () => void
}

/**
 * The app's own top bar. It replaces the system title bar, so it is also the
 * handle for dragging the window. On macOS the traffic lights sit in its
 * left corner; on other platforms the window controls are overlaid on the right.
 */
export function TitleBar({
  title,
  sidebarVisible,
  onToggleSidebar,
  onOpenSettings
}: TitleBarProps) {
  const toggleLabel = sidebarVisible ? t('titleBar.hideSidebar') : t('titleBar.showSidebar')
  return (
    <header className="title-bar" data-platform={window.stemma.platform}>
      <button
        type="button"
        className="icon-button"
        title={toggleLabel}
        aria-label={toggleLabel}
        aria-pressed={sidebarVisible}
        onClick={onToggleSidebar}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <rect x="2" y="3" width="12" height="10" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <path d="M6 3v10" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      </button>
      <div className="title-bar-title">{title ?? 'Stemma'}</div>
      <button
        type="button"
        className="icon-button"
        title={t('titleBar.settings')}
        aria-label={t('titleBar.settings')}
        // Kept in the layout while hidden so that the title stays centered.
        style={{ visibility: onOpenSettings ? 'visible' : 'hidden' }}
        onClick={onOpenSettings}
      >
        <GearIcon />
      </button>
    </header>
  )
}
