import type { IDockviewHeaderActionsProps } from 'dockview-react'
import { useEffect, useState } from 'react'
import { EDITING_MODES } from '../../../shared/settings'
import type { EditingMode } from '../../../shared/settings'
import { fileKind } from '../editor/languages'
import { setMode, useMode } from '../editor/modes'
import { t } from '../i18n'

/**
 * The button at the right end of a tab bar that switches the editing mode of
 * the note in front. The switch lasts until the tab is closed or the app
 * quits; the mode that notes open in is chosen in the settings.
 */
export function ModeButton({ activePanel }: IDockviewHeaderActionsProps) {
  // Rendered again when the file in front is renamed, which can change its kind.
  const [, setRevision] = useState(0)
  useEffect(() => {
    const subscription = activePanel?.api.onDidParametersChange(() =>
      setRevision((revision) => revision + 1)
    )
    return () => subscription?.dispose()
  }, [activePanel])

  const tabId = activePanel?.id ?? ''
  const mode = useMode(tabId)
  const path = (activePanel?.params as { path?: unknown } | undefined)?.path
  if (!activePanel || typeof path !== 'string' || fileKind(path) !== 'markdown') return null

  const choose = async (): Promise<void> => {
    const choice = await window.stemma.showContextMenu(
      EDITING_MODES.map((option) => ({
        id: option,
        label: t(`mode.${option}`),
        checked: option === mode
      }))
    )
    if (choice !== null && EDITING_MODES.includes(choice as EditingMode)) {
      setMode(tabId, choice as EditingMode)
    }
  }

  const label = t('mode.button', { mode: t(`mode.${mode}`) })
  const preview = mode === 'live' || mode === 'live-marks'
  return (
    <div className="tab-bar-actions">
      <button
        type="button"
        className="icon-button mode-button"
        data-mode={mode}
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        onClick={() => void choose()}
      >
        <svg
          viewBox="0 0 16 16"
          width="16"
          height="16"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {preview ? (
            // An open book: the note as it reads.
            <path d="M8 4.2C6.6 3.2 4.6 3 2.5 3.3v8.6c2.1-.3 4.1-.1 5.5.9 1.4-1 3.4-1.2 5.5-.9V3.3C11.4 3 9.4 3.2 8 4.2zM8 4.2v8.6" />
          ) : (
            // Angle brackets: the note as it is written.
            <path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5" />
          )}
          {(mode === 'live-marks' || mode === 'source-highlight') && (
            <circle cx="13" cy="3" r="1.6" fill="var(--accent)" stroke="none" />
          )}
        </svg>
      </button>
    </div>
  )
}
