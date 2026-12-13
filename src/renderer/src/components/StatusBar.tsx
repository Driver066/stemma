import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { countedText, countWords } from '../../../shared/wordCount'
import type { Count } from '../../../shared/wordCount'
import { fileKind } from '../editor/languages'
import { documentText, editDocument, subscribeStatus } from '../editor/registry'
import { countsSignificantFigures, sigfigsChange } from '../../../shared/chemistry/sigfigs'
import { updateSettings, useSettings } from '../settings'
import { nextFocusUnit } from '../../../shared/settings'
import { menuLanguageOf } from '../languageCommands'
import { useDocumentStatus } from '../hooks'
import { t, useLocale } from '../i18n'
import { HelpIcon } from './EditorTab'
import { countText, SeverityIcon } from './ProblemsPanel'
import { countProblems } from '../../../shared/problems'
import { useProblemsAt } from '../problems/store'
import { exerciseStates } from '../editor/exercises'
import { factChanges } from '../exercises/facts'
import type { RevealTarget } from '../editor/registry'

/** How many exercises the note at `path` has and has done, and the line of the next one to do; null without any. */
function useExercises(path: string | null): { done: number; total: number; next: number | null } | null {
  const [found, setFound] = useState<{ done: number; total: number; next: number | null } | null>(null)
  useEffect(() => {
    setFound(null)
    if (path === null || fileKind(path) !== 'markdown') return
    let timer: ReturnType<typeof setTimeout> | undefined
    const read = (): void => {
      const text = documentText(path)
      if (text === null) return
      const states = exerciseStates(text, path)
      if (states.length === 0) {
        setFound(null)
        return
      }
      const next = states.find(({ state }) => state !== 'done')
      setFound({
        done: states.filter(({ state }) => state === 'done').length,
        total: states.length,
        next: next ? text.slice(0, next.exercise.lineFrom).split('\n').length : null
      })
    }
    const later = (): void => {
      clearTimeout(timer)
      timer = setTimeout(read, 200)
    }
    read()
    const stops = [subscribeStatus(later), factChanges.subscribe(later)]
    return () => {
      clearTimeout(timer)
      stops.forEach((stop) => stop())
    }
  }, [path])
  return found
}

/**
 * The strip at the bottom of the window. It opens the manual, and says, for
 * the document in the active tab, whether it is saved, where the cursor is,
 * and what kind of file it is.
 */
/** The words of the note at `path`, counted again a moment after it changes; null for other files. */
function useWordCount(path: string | null, enabled: boolean): Count | null {
  const [count, setCount] = useState<Count | null>(null)
  useEffect(() => {
    setCount(null)
    if (!enabled || path === null || !['markdown', 'text'].includes(fileKind(path))) return
    let text: string | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const read = (): void => {
      const now = documentText(path)
      if (now === null || now === text) return
      text = now
      setCount(countWords(countedText(now)))
    }
    read()
    const unsubscribe = subscribeStatus(() => {
      clearTimeout(timer)
      timer = setTimeout(read, 300)
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [path, enabled])
  return count
}

/** Whether the note at `path` counts significant figures, read again when it changes. */
function useSigfigs(path: string | null): boolean {
  const [on, setOn] = useState(false)
  useEffect(() => {
    setOn(false)
    if (path === null || fileKind(path) !== 'markdown') return
    const read = (): void => setOn(countsSignificantFigures(documentText(path) ?? ''))
    read()
    return subscribeStatus(read)
  }, [path])
  return on
}

const number = (value: number): string => value.toLocaleString()

interface StatusBarProps {
  activePath: string | null
  onOpenManual(): void
  /** Shows the problems panel. */
  onOpenProblems(): void
  /** Shows a place in a file, such as the next exercise to do. */
  onOpenAt(path: string, target: RevealTarget): void
}

/** The errors and warnings the checks found in the file in front, if any; a click shows them. */
function ProblemCount({ path, onOpen }: { path: string; onOpen(): void }) {
  const count = countProblems(useProblemsAt(path))
  if (count.errors + count.warnings === 0) return null
  return (
    <button type="button" className="status-language status-problems" title={t('problems.statusHint')} aria-label={countText(count)} onClick={onOpen}>
      {count.errors > 0 && (
        <span className="problems-summary-item" data-severity="error">
          <SeverityIcon severity="error" size={12} />
          {count.errors}
        </span>
      )}
      {count.warnings > 0 && (
        <span className="problems-summary-item" data-severity="warning">
          <SeverityIcon severity="warning" size={12} />
          {count.warnings}
        </span>
      )}
    </button>
  )
}

export function StatusBar({ activePath, onOpenManual, onOpenProblems, onOpenAt }: StatusBarProps) {
  useLocale()
  const status = useDocumentStatus(activePath)
  const { wordCount, focusMode, focusUnit } = useSettings()
  const count = useWordCount(activePath, wordCount)
  const selected = count && status?.selection ? countWords(status.selection).words : 0
  const sigfigs = useSigfigs(activePath)
  const exercises = useExercises(activePath)
  return (
    <footer className="status-bar">
      {/* Always there, also before a folder is open. */}
      <button type="button" className="status-manual" title={t('manual.openHint')} onClick={onOpenManual}>
        <HelpIcon size={13} />
        {t('manual.open')}
      </button>
      {activePath !== null && status && (
        <>
          <span className="status-save" data-state={status.saveState} role="status">
            {status.saveState === 'saved' ? (
              <Check size={12} strokeWidth={2.5} />
            ) : (
              <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                <circle cx="8" cy="8" r="3.4" fill="currentColor" />
              </svg>
            )}
            {t(`status.${status.saveState}`)}
          </span>
          <span className="status-spacer" />
          {/\.ipynb$/i.test(activePath) ? (
            // A notebook has cells, not one text with a cursor in it. The button offers the Jupyter menu.
            <button type="button" className="status-language" title={t('langMenu.statusHint')} onClick={() => window.stemma.menu.popupLanguage()}>
              {t('kind.notebook')}
            </button>
          ) : (
            <>
              {count && (
                <span className="status-words" title={t('status.characters', { count: number(count.characters) })}>
                  {selected > 0
                    ? t('status.selectedWords', { count: number(selected) })
                    : count.words === 1
                      ? t('status.oneWord')
                      : t('status.words', { count: number(count.words) })}
                </span>
              )}
              <ProblemCount path={activePath} onOpen={onOpenProblems} />
              {focusMode && (
                // Says that the dimming is focus mode, and goes on to the next unit when clicked.
                <button
                  type="button"
                  className="status-language status-focus"
                  title={t('status.focusHint')}
                  onClick={() => void updateSettings({ focusUnit: nextFocusUnit(focusUnit) })}
                >
                  {t('status.focus', { unit: t(`focus.unit.${focusUnit}`) })}
                </button>
              )}
              {exercises && activePath !== null && (
                <button
                  type="button"
                  className="status-language status-exercises"
                  data-done={exercises.done === exercises.total}
                  title={exercises.next === null ? t('exercise.allDone', { total: String(exercises.total) }) : t('exercise.statusHint')}
                  onClick={() => exercises.next !== null && onOpenAt(activePath, { line: exercises.next })}
                >
                  {exercises.done === exercises.total ? '✓ ' : ''}
                  {t('exercise.status', { done: String(exercises.done), total: String(exercises.total) })}
                </button>
              )}
              {sigfigs && activePath !== null && (
                <button
                  type="button"
                  className="status-language status-sigfigs"
                  title={t('status.sigfigsHint')}
                  onClick={() => editDocument(activePath, (state) => ({ changes: sigfigsChange(state.doc.toString(), false) }))}
                >
                  {t('status.sigfigs')}
                </button>
              )}
              <span>
                {t('status.position', { line: String(status.line), column: String(status.column) })}
              </span>
              {menuLanguageOf(activePath) ? (
                // Offers the same menu as the one the menu bar shows for this language.
                <button
                  type="button"
                  className="status-language"
                  title={t('langMenu.statusHint')}
                  onClick={() => window.stemma.menu.popupLanguage()}
                >
                  {t(`kind.${fileKind(activePath)}`)}
                </button>
              ) : (
                <span>{t(`kind.${fileKind(activePath)}`)}</span>
              )}
            </>
          )}
        </>
      )}
    </footer>
  )
}
