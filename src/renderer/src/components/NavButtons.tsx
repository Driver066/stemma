import type { IDockviewHeaderActionsProps } from 'dockview-react'
import { useSyncExternalStore } from 'react'
import { mainKeys, showKeys } from '../../../shared/shortcuts'
import { t, useLocale } from '../i18n'
import { navigationHistory, step } from '../navigation/navigate'

const platform = window.stemma.platform
const BACK_KEY = showKeys(mainKeys('navigate-back', platform), platform)
const FORWARD_KEY = showKeys(mainKeys('navigate-forward', platform), platform)

const subscribe = (listener: () => void): (() => void) => navigationHistory.subscribe(listener)
const version = (): number => navigationHistory.version()

/**
 * Back and forward at the left end of a tab bar, as in Obsidian, for the
 * tab in front of that bar. Only tabs of files have them.
 */
export function NavButtons({ activePanel }: IDockviewHeaderActionsProps) {
  useLocale()
  useSyncExternalStore(subscribe, version)
  const path = (activePanel?.params as { path?: unknown } | undefined)?.path
  if (!activePanel || typeof path !== 'string') return null
  const go = (direction: 'back' | 'forward'): void => {
    // The buttons act on their own bar's tab, which may not be the one with the keyboard.
    if (!activePanel.api.isActive) activePanel.api.setActive()
    void step(direction)
  }
  const back = `${t('nav.back')} (${BACK_KEY})`
  const forward = `${t('nav.forward')} (${FORWARD_KEY})`
  return (
    <div className="tab-bar-actions nav-buttons">
      <button
        type="button"
        className="icon-button nav-back"
        title={back}
        aria-label={t('nav.back')}
        disabled={!navigationHistory.canGoBack(activePanel.id)}
        onClick={() => go('back')}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 3.5L5.5 8l4.5 4.5" />
        </svg>
      </button>
      <button
        type="button"
        className="icon-button nav-forward"
        title={forward}
        aria-label={t('nav.forward')}
        disabled={!navigationHistory.canGoForward(activePanel.id)}
        onClick={() => go('forward')}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 3.5L10.5 8 6 12.5" />
        </svg>
      </button>
    </div>
  )
}
