import { FlaskConical, PanelLeft, PanelRight, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { t, useLocale } from '../i18n'
import { GearIcon } from './EditorTab'
import { ThemeSwitcher } from './ThemeSwitcher'
import { TitleMenu } from './TitleMenu'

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
  const { fullScreen, zoom } = useWindowFrame()
  const [menuWidth, setMenuWidth] = useState(0)
  const toggleLabel = sidebarVisible ? t('titleBar.hideSidebar') : t('titleBar.showSidebar')
  const mac = window.stemma.platform === 'darwin'
  const sandbox = onLeaveSandbox && (
    <div className="sandbox-badge" title={t('sandbox.hint')}>
      <span className="sandbox-badge-label">{t('sandbox.badge')}</span>
      {!mac && <FlaskConical size={14} role="img" aria-label={t('sandbox.badge')} />}
      <button type="button" title={t('sandbox.leaveHint')} onClick={onLeaveSandbox}>
        {t('sandbox.leave')}
      </button>
    </div>
  )
  return (
    <header
      className="title-bar"
      data-platform={window.stemma.platform}
      data-full-screen={fullScreen || undefined}
      style={{ '--frame-zoom': zoom, '--menu-width': `${menuWidth}px` } as CSSProperties}
    >
      <div className="title-bar-start">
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
        {!mac && <TitleMenu onWidth={setMenuWidth} />}
      </div>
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
        {mac && sandbox}
      </div>
      <div className="title-bar-end">
        {!mac && sandbox}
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
        {onOpenSettings && <ThemeSwitcher />}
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

/** The title bar's height at actual size, as styles.css has it. */
const TITLE_BAR_HEIGHT = 38

/**
 * Whether the window fills the screen, and how far the page is zoomed. The
 * window's own controls keep their size in screen points whatever the zoom,
 * so the title bar sizes the room it leaves them by it; in full screen the
 * traffic lights are gone and its first button takes their place.
 */
function useWindowFrame(): { fullScreen: boolean; zoom: number } {
  const [fullScreen, setFullScreen] = useState(() => window.stemma.frame.isFullScreen())
  const [zoom, setZoom] = useState(() => window.stemma.frame.zoomFactor())
  useEffect(() => window.stemma.frame.onFullScreenChange(setFullScreen), [])
  useEffect(() => {
    // Zooming changes the page's width in CSS pixels, so the page is resized.
    const update = (): void => setZoom(window.stemma.frame.zoomFactor())
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  // The window opens with its controls fitted to the bar at actual size; they
  // are told only when zooming in makes it taller, and again when it is not.
  const sent = useRef(TITLE_BAR_HEIGHT)
  useEffect(() => {
    const height = Math.round(TITLE_BAR_HEIGHT * Math.max(1, zoom))
    if (height === sent.current) return
    sent.current = height
    window.stemma.frame.setTitleBarHeight(height)
  }, [zoom])
  return { fullScreen, zoom }
}
