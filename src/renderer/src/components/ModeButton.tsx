import { collect, selectedText } from '../cards/selection'
import { subscribeStatus } from '../editor/registry'
import { TapeTools } from './TapeTools'
import { BuildProfiles } from '../run/BuildProfiles'
import { ArrowRightToLine, BookOpen, Layers, Check, CodeXml, ListChecks, LockKeyhole, Play, Square } from 'lucide-react'
import type { IDockviewHeaderActionsProps } from 'dockview-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { isJShellScript, runLanguageOfFile } from '../../../shared/run'
import { sampleLanguageOfFile } from '../../../shared/samples'
import { EDITING_MODES, editingStyle, isReadingMode } from '../../../shared/settings'
import type { EditingMode } from '../../../shared/settings'
import { fileKind } from '../editor/languages'
import { setMode, useMode } from '../editor/modes'
import { t, useLocale } from '../i18n'
import { pageCommands } from '../pageCommands'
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

/** Actions for the runnable file in front. */
function RunButtons({ path }: { path: string }) {
  useLocale()
  const label = t(isJShellScript(path) ? 'java.script' : 'run.run')
  const run = `${label} (${RUN_KEY})`
  const check = `${t('run.checkHint')} (${CHECK_KEY})`
  return (
    <>
      <BuildProfiles path={path} />
      {sampleLanguageOfFile(path) && (
        <button
          type="button"
          className="icon-button samples-button"
          title={t('samples.title')}
          aria-label={t('samples.title')}
          onClick={() => pageCommands.publish('show-samples')}
        >
          <ListChecks />
        </button>
      )}
      {!isJShellScript(path) && <button
        type="button"
        className="icon-button check-button"
        title={check}
        aria-label={t('run.check')}
        onClick={() => runActive(path, 'check')}
      >
        <Check />
      </button>}
      <button
        type="button"
        className="icon-button run-button"
        title={run}
        aria-label={label}
        onClick={() => runActive(path, 'run')}
      >
        <Play className="icon-filled" />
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
          <ArrowRightToLine />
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
          <Square className="icon-filled" size={14} />
        </button>
      ) : (
        <button
          type="button"
          className="icon-button build-button"
          title={`${t('tex.build')} (${RUN_KEY})`}
          aria-label={t('tex.build')}
          onClick={() => void buildTex(path)}
        >
          <Play className="icon-filled" />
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
  const path = (activePanel?.params as { path?: unknown } | undefined)?.path
  const notebook = typeof path === 'string' && /\.ipynb$/i.test(path)
  const mode = useMode(tabId, notebook)
  if (!activePanel || typeof path !== 'string') return null
  const note = fileKind(path) === 'markdown'
  if (isTexFile(path)) {
    return (
      <div className="tab-bar-actions">
        <BuildButton path={path} />
      </div>
    )
  }
  if (!note && !notebook) {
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
  const style = editingStyle(mode)
  const preview = style === 'live' || style === 'live-marks'
  // A dot in the corner while the syntax marks show. Drawn on Lucide's 24-unit grid.
  const dot =
    style === 'live-marks' || style === 'source-highlight' ? <circle cx="20" cy="4" r="2.6" fill="var(--accent)" stroke="none" /> : null
  return (
    <div className="tab-bar-actions">
      {note && <QuickCard tabId={tabId} />}
      {note && <TapeTools tabId={tabId} preview={preview} reading={isReadingMode(mode)} />}
      <button
        type="button"
        className="icon-button mode-button"
        data-mode={mode}
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        onMouseDown={(event) => {
          // A notebook may have an active search field or a selection in a cell.
          if (notebook) event.preventDefault()
        }}
        onClick={() => void choose()}
      >
        {preview ? (
          // An open book: the note as it reads.
          <BookOpen>{dot}</BookOpen>
        ) : (
          // Angle brackets: the note as it is written.
          <CodeXml>{dot}</CodeXml>
        )}
        {isReadingMode(mode) && <LockKeyhole className="mode-lock" size={12} aria-hidden="true" />}
      </button>
    </div>
  )
}

function QuickCard({ tabId }: { tabId: string }) {
  const selected = useSyncExternalStore(subscribeStatus, () => Boolean(selectedText(tabId)))
  if (!selected) return null
  return (
    <button type="button" className="icon-button quick-card" title={t('cards.sendFront')} aria-label={t('cards.sendFront')}
      onMouseDown={(e) => e.preventDefault()} onClick={() => collect(tabId)}>
      <Layers size={16} />
    </button>
  )
}
