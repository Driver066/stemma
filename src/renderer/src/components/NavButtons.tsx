import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { IDockviewHeaderActionsProps } from 'dockview-react'
import { useSyncExternalStore } from 'react'
import { accelerator, mainKeys, showKeys } from '../../../shared/shortcuts'
import { t, useLocale } from '../i18n'
import { goToLastEdit, navigationHistory, step } from '../navigation/navigate'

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
  const lastEditMenu = async (): Promise<void> => {
    const choice = await window.stemma.showContextMenu([
      { id: 'last-edit', label: t('nav.lastEdit'), accelerator: accelerator('navigate-last-edit', platform) }
    ])
    if (choice === 'last-edit') await goToLastEdit()
  }
  const forward = `${t('nav.forward')} (${FORWARD_KEY})`
  return (
    <div className="tab-bar-actions nav-buttons">
      {/* A disabled Back button still offers the window's edit history by right click. */}
      <span
        style={{ display: 'flex' }}
        title={back}
        onContextMenu={(event) => {
          event.preventDefault()
          event.stopPropagation()
          void lastEditMenu()
        }}
      >
        <button
          type="button"
          className="icon-button nav-back"
          aria-label={t('nav.back')}
          disabled={!navigationHistory.canGoBack(activePanel.id)}
          onClick={() => go('back')}
        >
          <ChevronLeft />
        </button>
      </span>
      <button
        type="button"
        className="icon-button nav-forward"
        title={forward}
        aria-label={t('nav.forward')}
        disabled={!navigationHistory.canGoForward(activePanel.id)}
        onClick={() => go('forward')}
      >
        <ChevronRight />
      </button>
    </div>
  )
}
