import { PanelLeft, PanelRight, Search } from 'lucide-react'
import { t, useLocale } from '../i18n'
import { GearIcon } from './EditorTab'

interface TitleBarProps {
  /** The name of the open folder, or null while none is open. */
  title: string | null
  sidebarVisible: boolean
  onToggleSidebar(): void
  /** Whether the scratchpad on the right shows; absent while no folder is open, since it needs one. */
  draftsVisible?: boolean
  onToggleDrafts(): void
  /** Absent while no folder is open, since the settings open in a tab. */
  onOpenSettings?: () => void
  /** Opens the search box. Absent while no folder is open. */
  onSearch?: () => void
  /** Present while the sandbox is open: deletes it and returns to the folder before. */
  onLeaveSandbox?: () => void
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
  draftsVisible,
  onToggleDrafts,
  onOpenSettings,
  onSearch,
  onLeaveSandbox
}: TitleBarProps) {
  useLocale()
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
        <PanelLeft />
      </button>
      <div className="title-bar-center">
        {title !== null && onSearch ? (
          // Looks like a search field and shows which folder is open; the
          // real field drops down from it.
          <button
            type="button"
            className="search-button"
            aria-label={t('quickOpen.button', { name: title })}
            title={t('quickOpen.placeholder')}
            onClick={onSearch}
          >
            <Search size={14} />
            <span className="search-button-name">{title}</span>
          </button>
        ) : (
          <div className="title-bar-title">{title ?? 'Stemma'}</div>
        )}
        {onLeaveSandbox && (
          <div className="sandbox-badge" title={t('sandbox.hint')}>
            <span className="sandbox-badge-label">{t('sandbox.badge')}</span>
            <button type="button" title={t('sandbox.leaveHint')} onClick={onLeaveSandbox}>
              {t('sandbox.leave')}
            </button>
          </div>
        )}
      </div>
      <div className="title-bar-end">
        <button
          type="button"
          className="icon-button title-bar-drafts"
          title={draftsVisible ? t('titleBar.hideDrafts') : t('titleBar.showDrafts')}
          aria-label={draftsVisible ? t('titleBar.hideDrafts') : t('titleBar.showDrafts')}
          aria-pressed={draftsVisible ?? false}
          style={{ visibility: draftsVisible === undefined ? 'hidden' : 'visible' }}
          onClick={onToggleDrafts}
        >
          <PanelRight />
        </button>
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
      </div>
    </header>
  )
}
