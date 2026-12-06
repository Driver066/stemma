import type { IDockviewHeaderActionsProps } from 'dockview-react'
import { useEffect, useState } from 'react'
import { runLanguageOfFile } from '../../../shared/run'
import { EDITING_MODES } from '../../../shared/settings'
import type { EditingMode } from '../../../shared/settings'
import { fileKind } from '../editor/languages'
import { setMode, useMode } from '../editor/modes'
import { t, useLocale } from '../i18n'
import { runActive, showPanel } from '../run/runs'
import { isTexFile } from '../../../shared/latex'
import { buildFailed, buildOf, buildTex, errorsOf, stopBuild, useBuilds } from '../latex/builds'
import { showInPdf } from '../latex/sync'
import { statusOf } from '../editor/registry'
import { keysOf, mainKeys, showKeys } from '../../../shared/shortcuts'

const platform = window.stemma.platform
/** The keys of the editor, as the buttons name them. */
const RUN_KEY = showKeys(keysOf('run', platform)[0], platform)
const SYNC_KEY = showKeys(mainKeys('tex-sync', platform), platform)
const CHECK_KEY = showKeys(keysOf('check', platform)[0], platform)

/** The Run and Check buttons for a Python or C++ file in front. */
function RunButtons({ path }: { path: string }) {
  useLocale()
  const run = `${t('run.run')} (${RUN_KEY})`
  const check = `${t('run.checkHint')} (${CHECK_KEY})`
  return (
    <>
      <button
        type="button"
        className="icon-button check-button"
        title={check}
        aria-label={t('run.check')}
        onClick={() => runActive(path, 'check')}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 8.5l3 3 6-7" />
        </svg>
      </button>
      <button
        type="button"
        className="icon-button run-button"
        title={run}
        aria-label={t('run.run')}
        onClick={() => runActive(path, 'run')}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d="M5 3.2v9.6l7.6-4.8z" fill="currentColor" />
        </svg>
      </button>
    </>
  )
}

/** The Build button of a LaTeX document, with how its last build went. */
function BuildButton({ path }: { path: string }) {
  useLocale()
  const builds = useBuilds()
  const build = buildOf(path, builds)
  const errors = build ? errorsOf(build) : 0
  const failed = build !== null && !build.running && (buildFailed(build) || errors > 0)
  return (
    <>
      {failed && (
        <button
          type="button"
          className="tex-status"
          title={t('tex.title')}
          onClick={() => showPanel('latex')}
        >
          {errors > 0 ? t('tex.errors', { count: String(errors) }) : t('tex.failed')}
        </button>
      )}
      {build?.pdf && (
        <button
          type="button"
          className="icon-button sync-button"
          title={`${t('tex.showInPdf')} (${SYNC_KEY})`}
          aria-label={t('tex.showInPdf')}
          onClick={() => void showInPdf(path, statusOf(path)?.line ?? 1)}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 8h9M8 5l3 3-3 3M13.5 3v10" />
          </svg>
        </button>
      )}
      {build?.running ? (
        <button
          type="button"
          className="icon-button build-button"
          data-running="true"
          title={t('tex.stop')}
          aria-label={t('tex.stop')}
          onClick={() => stopBuild(build.root)}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <rect x="4.5" y="4.5" width="7" height="7" rx="1" fill="currentColor" />
          </svg>
        </button>
      ) : (
        <button
          type="button"
          className="icon-button build-button"
          title={`${t('tex.build')} (${RUN_KEY})`}
          aria-label={t('tex.build')}
          onClick={() => void buildTex(path)}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M5 3.2v9.6l7.6-4.8z" fill="currentColor" />
          </svg>
        </button>
      )}
    </>
  )
}

/**
 * The buttons at the right end of a tab bar: Run and Check for code that
 * can run, and the switch of editing mode for a note. A switch of mode
 * lasts until the tab is closed or the app quits; the mode that notes open
 * in is chosen in the settings.
 */
export function ModeButton({ activePanel }: IDockviewHeaderActionsProps) {
  useLocale()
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
  if (!activePanel || typeof path !== 'string') return null
  const note = fileKind(path) === 'markdown'
  if (isTexFile(path)) {
    return (
      <div className="tab-bar-actions">
        <BuildButton path={path} />
      </div>
    )
  }
  if (!note) {
    return runLanguageOfFile(path) ? (
      <div className="tab-bar-actions">
        <RunButtons path={path} />
      </div>
    ) : null
  }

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
