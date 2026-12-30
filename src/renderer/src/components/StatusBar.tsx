import { showSaveIssue } from '../notifications'
import { Notifications } from './Notifications'
import { Check } from 'lucide-react'
import { NotebookDuration } from '../notebook/TimingDisplay'
import { TimerStatus } from './TimerStatus'
import type { TimerKind } from '../../../shared/timer'
import { useEffect, useId, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { texDirectives } from '../../../shared/latex'
import type { TexEngine } from '../../../shared/latex'
import { baseName } from '../../../shared/paths'
import { MENU_TITLES } from '../../../shared/languageMenu'
import { countNote, goalOf, goalState, hasTarget } from '../../../shared/wordCount'
import type { Goal, Skip } from '../../../shared/wordCount'
import { isReading, stopReading, subscribeReading } from '../editor/readAloud'
import { fileKind, textFormat } from '../editor/languages'
import { documentText, editDocument, revealInDocument, subscribeStatus } from '../editor/registry'
import type { DocumentStatus, RevealTarget } from '../editor/registry'
import { countsSignificantFigures, sigfigsChange } from '../../../shared/chemistry/sigfigs'
import { useSettings } from '../settings'
import { FocusButton } from './FocusButton'
import { menuLanguageOf, openPrompt } from '../languageCommands'
import { useDocumentStatus } from '../hooks'
import { t, useLocale } from '../i18n'
import { HelpIcon } from './EditorTab'
import { countText, SeverityIcon } from './ProblemsPanel'
import { countProblems } from '../../../shared/problems'
import { useProblemsAt } from '../problems/store'
import { parsePlace, useStatusDetail } from '../statusDetails'
import { isReadingMode } from '../../../shared/settings'
import type { ImageDetail, NotebookDetail, PdfDetail } from '../statusDetails'
import { viewerFor } from './FileViewers'
import { exerciseGroups } from '../../../shared/exercises'
import type { ExerciseGroup } from '../../../shared/exercises'
import { exerciseCount, exerciseStates } from '../editor/exercises'
import { factChanges, progressChanges } from '../exercises/store'

interface ExerciseStatus {
  kind: ExerciseGroup
  done: number
  total: number
  next: number | null
}

/** Each count jumps to its own next unfinished exercise. */
function useExercises(path: string | null): ExerciseStatus[] {
  const [found, setFound] = useState<ExerciseStatus[]>([])
  useEffect(() => {
    setFound([])
    if (path === null || fileKind(path) !== 'markdown') return
    let timer: ReturnType<typeof setTimeout> | undefined
    const read = (historyOnly = false): void => {
      const text = documentText(path)
      if (text === null) return
      const states = exerciseStates(text, path, historyOnly).map(({ exercise, state }) => ({
        optional: exercise.optional,
        // Prefer the prompt. A cursor on the title would reveal the answer checks.
        from: exercise.lineTo + 1 < exercise.answerFrom ? exercise.lineTo + 1 : exercise.lineFrom,
        state
      }))
      setFound(exerciseGroups(states).map(({ kind, items }) => {
        // Like the learning path, grouped notes keep credit when the next
        // exercise changes the same setting. Unmarked notes still grade live.
        const remaining = items.filter(({ state }) => kind === 'all' ? state !== 'done' : state === 'open')
        const next = remaining[0]
        return {
          kind,
          done: items.length - remaining.length,
          total: items.length,
          next: next ? text.slice(0, next.from).split('\n').length : null
        }
      }))
    }
    const later = (): void => {
      clearTimeout(timer)
      timer = setTimeout(read, 200)
    }
    read()
    let active = true
    const stops = [
      subscribeStatus(later),
      factChanges.subscribe(later),
      progressChanges.subscribe((kind) => {
        // An edit can change the answer without moving the cursor. Wait for
        // the editor update to finish and reuse its results without grading.
        if (kind !== 'reset') queueMicrotask(() => {
          if (active) read(true)
        })
      })
    ]
    return () => {
      active = false
      clearTimeout(timer)
      stops.forEach((stop) => stop())
    }
  }, [path])
  return found
}


/**
 * The strip at the bottom of the window. It opens the manual, and says, for
 * the file in the active tab, whether it is saved, where the cursor is, and
 * what kind of file it is; for a notebook, which cell is selected and what
 * the kernel does; for a PDF, the page and the zoom; for a picture, its size.
 */

interface WordCount extends ReturnType<typeof countNote> {
  /** The goal the note's front matter sets, if any. */
  goal: Goal | null
  /** What was left out of the count. */
  skipped: readonly Skip[]
}

/**
 * The words of the note at `path`, counted again a moment after it changes,
 * leaving out what the settings or the note's front matter say, with the
 * goal the front matter sets; null for other files.
 */
function useWordCount(path: string | null, enabled: boolean, skip: readonly Skip[]): WordCount | null {
  const [count, setCount] = useState<WordCount | null>(null)
  const skipKey = skip.join(',')
  useEffect(() => {
    setCount(null)
    if (!enabled || path === null || !['markdown', 'text'].includes(fileKind(path)) || textFormat(path)) return
    let text: string | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const read = (): void => {
      const now = documentText(path)
      if (now === null || now === text) return
      text = now
      const found = goalOf(now)
      const goal = found && hasTarget(found) ? found : null
      const skipped = found?.skip ?? (skipKey ? (skipKey.split(',') as Skip[]) : [])
      setCount({ ...countNote(now, skipped), goal, skipped })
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
  }, [path, enabled, skipKey])
  return count
}

/** Whether a note is being read aloud, for the button that stops it. */
function useReading(): boolean {
  const [reading, setReading] = useState(isReading())
  useEffect(() => subscribeReading(() => setReading(isReading())), [])
  return reading
}

/** The words of a note against the goal its front matter sets: 1,230 / 1,500 words, and the pages it makes. */
function GoalCount({ count, goal }: { count: WordCount; goal: Goal }) {
  const words = count.words
  const pages = words / goal.wordsPerPage
  const state = goalState(words, goal)
  const parts: string[] = []
  if (goal.words !== undefined && goal.limit !== undefined) parts.push(t('status.goalRange', { count: number(words), goal: number(goal.words), limit: number(goal.limit) }))
  else if (goal.words !== undefined) parts.push(t('status.goalWords', { count: number(words), goal: number(goal.words) }))
  else if (goal.limit !== undefined) parts.push(t('status.goalLimit', { count: number(words), limit: number(goal.limit) }))
  if (goal.pages !== undefined) parts.push(t('status.goalPages', { pages: number(Math.round(pages * 10) / 10), goal: number(goal.pages) }))
  // How far along, for the bar under the text: to the goal, or to the limit when there is only that.
  const target = goal.words ?? (goal.pages !== undefined ? goal.pages * goal.wordsPerPage : goal.limit) ?? 1
  const progress = Math.min(1, words / target)
  return (
    <span className="status-words status-goal" data-state={state} style={{ ['--progress' as string]: `${progress * 100}%` }}>
      {parts.join(' · ')}
    </span>
  )
}

const wordsLabel = (words: number): string => words === 1 ? t('status.oneWord') : t('status.words', { count: number(words) })

/** Keep the breakdown out of the strip until the reader hovers or tabs to it. */
function WordCountItem({ count, selection }: { count: WordCount; selection?: string }) {
  const id = useId()
  const [dismissed, dismiss] = useState(false)
  const selected = useMemo(() => selection ? countNote(selection, count.skipped) : null, [selection, count.skipped])
  const shown = selected ?? count
  const goal = selected ? null : count.goal
  const remaining = goal?.limit === undefined ? null : goal.limit - count.words
  const skipped = count.skipped.map((skip) => t(`status.skip.${skip}`)).join(t('snippets.separator'))
  return (
    <span
      className="status-word-count"
      tabIndex={0}
      aria-describedby={id}
      onFocus={() => dismiss(false)}
      onMouseEnter={() => dismiss(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') dismiss(true)
      }}
    >
      {goal ? <GoalCount count={count} goal={goal} /> : (
        <span className="status-words">{selected ? t('status.selectedWords', { count: number(shown.words) }) : wordsLabel(shown.words)}</span>
      )}
      <span role="tooltip" id={id} className="status-word-details" hidden={dismissed}>
        {shown.footnoteWords > 0 && (
          <>
            <span>{t('status.bodyWords')}</span><b>{wordsLabel(shown.bodyWords)}</b>
            <span>{t(count.skipped.includes('footnotes') ? 'status.excludedFootnotes' : 'status.footnoteWords')}</span>
            <b>{wordsLabel(shown.footnoteWords)}</b>
          </>
        )}
        {remaining !== null && (
          <strong data-over={remaining < 0}>
            {t(remaining < 0 ? 'status.overLimit' : 'status.remaining', { words: wordsLabel(Math.abs(remaining)) })}
          </strong>
        )}
        <span>{t('status.characters', { count: number(shown.characters) })}</span>
        {skipped && <span>{t('status.goalSkipped', { list: skipped })}</span>}
        {goal && <span>{t('status.goalHint')}</span>}
        {goal?.pages !== undefined && <span>{t('status.goalPerPage', { count: number(goal.wordsPerPage) })}</span>}
      </span>
    </span>
  )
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
  /** Shows a timer in the timer panel; without it, as with no folder open, the running timers are not shown. */
  onOpenTimer?(kind: TimerKind): void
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

/** What a LaTeX file says at its top about how it is built, read again a moment after it changes. */
function useTexDirectives(path: string | null): { root: string | null; program: TexEngine | null } | null {
  const [found, setFound] = useState<{ root: string | null; program: TexEngine | null } | null>(null)
  useEffect(() => {
    setFound(null)
    if (path === null || fileKind(path) !== 'latex') return
    let timer: ReturnType<typeof setTimeout> | undefined
    let last = ''
    const read = (): void => {
      const text = documentText(path)
      if (text === null) return
      // Only the comments at the top count.
      const top = text.slice(0, 4000)
      if (top === last) return
      last = top
      const { root, program } = texDirectives(top)
      setFound((before) => (before && before.root === root && before.program === program ? before : { root, program }))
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
  }, [path])
  return found
}

const ENGINE_NAMES: Record<TexEngine, string> = { pdflatex: 'pdfLaTeX', xelatex: 'XeLaTeX', lualatex: 'LuaLaTeX' }

/** A piece of the status bar: a button when it does something on a click, else plain text. */
function Item({ className, title, onClick, children }: { className?: string; title?: string; onClick?(): void; children: ReactNode }) {
  return onClick ? (
    <button type="button" className={['status-button', className].filter(Boolean).join(' ')} title={title} onClick={onClick}>
      {children}
    </button>
  ) : (
    <span className={className} title={title}>
      {children}
    </span>
  )
}

/** Asks for a line, or line:column, and shows it in the file at `path`. */
function askForLine(path: string, lines: number): void {
  openPrompt({
    title: t('status.goToLine'),
    hint: t('status.goToLineHint', { lines: number(lines) }),
    value: '',
    action: t('status.go'),
    submit: (typed) => {
      const place = parsePlace(typed)
      if (place) revealInDocument(path, { line: place.line, column: place.column === undefined ? 0 : place.column - 1 })
    }
  })
}

/** Where the cursor is in a text, with what is selected; a click asks for a line to go to. */
function Position({ path, status }: { path: string; status: DocumentStatus }) {
  const chars = status.selectedChars ?? 0
  const lines = status.selectedLines ?? 0
  const ranges = status.ranges ?? 1
  const selected =
    chars === 0 ? '' : lines > 1 ? t('status.selectedLines', { count: number(chars), lines: number(lines) }) : t('status.selected', { count: number(chars) })
  return (
    <>
      {ranges > 1 && <span className="status-cursors">{t('status.cursors', { count: number(ranges) })}</span>}
      <Item
        className="status-position"
        title={status.lines === undefined ? undefined : t('status.positionHint', { lines: number(status.lines) })}
        onClick={() => askForLine(path, status.lines ?? 1)}
      >
        {t('status.position', { line: String(status.line), column: String(status.column) })}
        {selected && <span className="status-selected">{selected}</span>}
      </Item>
    </>
  )
}

/** For a notebook: the way cells are being worked on, the cell selected, what runs, and the kernel. */
function NotebookItems({ detail }: { detail: NotebookDetail }) {
  const askForCell = (): void => {
    if (detail.cells === 0) return
    openPrompt({
      title: t('status.nb.goToCell'),
      hint: t('status.nb.goToCellHint', { cells: number(detail.cells) }),
      value: '',
      action: t('status.go'),
      submit: (typed) => {
        const wanted = Number(typed.trim())
        if (Number.isInteger(wanted) && wanted >= 1 && wanted <= detail.cells) detail.goToCell(wanted - 1)
      }
    })
  }
  const ran = detail.executionCount
  const reading = isReadingMode(detail.notebookMode)
  return (
    <>
      {detail.running > 0 && <span className="status-nb-running">{t('status.nb.running', { count: number(detail.running) })}</span>}
      {detail.queued > 0 && <span className="status-nb-queued">{t('status.nb.queued', { count: number(detail.queued) })}</span>}
      {detail.timing && <NotebookDuration timing={detail.timing} />}
      <span className="status-nb-mode" data-mode={detail.mode} title={reading ? t(`mode.${detail.notebookMode}.hint`) : t(detail.mode === 'edit' ? 'status.nb.editHint' : 'status.nb.commandHint')}>
        {reading ? t(`mode.${detail.notebookMode}`) : t(detail.mode === 'edit' ? 'status.nb.edit' : 'status.nb.command')}
      </span>
      <Item className="status-nb-cell" title={[t('status.nb.cellHint'), ran === null ? '' : t('status.nb.ranAs', { count: String(ran) })].filter(Boolean).join('\n')} onClick={askForCell}>
        {detail.cells === 0 || detail.cell === 0
          ? detail.cells === 0
            ? t('status.nb.noCells')
            : t('status.nb.cell', { cell: '–', cells: number(detail.cells) })
          : t('status.nb.cell', { cell: number(detail.cell), cells: number(detail.cells) })}
        {detail.cellType && <span className="status-nb-type">{t(`status.nb.${detail.cellType}`)}</span>}
        {ran !== null && <span className="status-nb-count">[{ran}]</span>}
      </Item>
      {detail.line !== undefined && detail.column !== undefined && (
        <span className="status-position">
          {t('status.position', { line: String(detail.line), column: String(detail.column) })}
          {(detail.selected ?? 0) > 0 && <span className="status-selected">{t('status.selected', { count: number(detail.selected ?? 0) })}</span>}
        </span>
      )}
      <Item className="status-kernel" title={reading ? detail.kernelName : t('notebook.kernel.chooseNamed', { name: detail.kernelName })} onClick={reading ? undefined : detail.chooseKernel}>
        <span className="nb-kernel-dot" data-state={detail.kernel} />
        {detail.kernelName}
        <span className="status-kernel-state">{t(KERNEL_LABELS[detail.kernel])}</span>
      </Item>
    </>
  )
}

const KERNEL_LABELS = {
  off: 'notebook.kernel.off',
  starting: 'notebook.kernel.starting',
  idle: 'notebook.kernel.idle',
  busy: 'notebook.kernel.busy',
  restarting: 'notebook.kernel.restarting',
  dead: 'notebook.kernel.dead'
} as const

/** For a PDF: the page, with a click to go to another, and the zoom. */
function PdfItems({ detail }: { detail: PdfDetail }) {
  const askForPage = (): void =>
    openPrompt({
      title: t('status.pdf.goToPage'),
      hint: t('status.pdf.goToPageHint', { pages: number(detail.pages) }),
      value: '',
      action: t('status.go'),
      submit: (typed) => {
        const wanted = Number(typed.trim())
        if (Number.isInteger(wanted) && wanted >= 1 && wanted <= detail.pages) detail.goToPage(wanted)
      }
    })
  return (
    <>
      {detail.scale > 0 && <span className="status-zoom">{t('status.pdf.zoom', { percent: String(Math.round(detail.scale * 100)) })}</span>}
      <Item className="status-page" title={t('status.pdf.pageHint')} onClick={askForPage}>
        {t('status.pdf.page', { page: number(detail.page), pages: number(detail.pages) })}
      </Item>
    </>
  )
}

function ImageItems({ detail }: { detail: ImageDetail }) {
  if (detail.width <= 0 || detail.height <= 0) return null
  return (
    <span className="status-image-size" title={t('status.image.sizeHint')}>
      {t('status.image.size', { width: number(detail.width), height: number(detail.height) })}
    </span>
  )
}

export function StatusBar({ activePath, onOpenManual, onOpenProblems, onOpenAt, onOpenTimer }: StatusBarProps) {
  useLocale()
  const status = useDocumentStatus(activePath)
  const detail = useStatusDetail(activePath)
  const { wordCount, wordCountSkip, texEngine, texTool, focusMode, focusUnit } = useSettings()
  const count = useWordCount(activePath, wordCount, wordCountSkip)
  const reading = useReading()
  const sigfigs = useSigfigs(activePath)
  const exercises = useExercises(activePath)
  const tex = useTexDirectives(activePath)
  const viewer = activePath === null ? null : viewerFor(activePath)
  const language = menuLanguageOf(activePath)
  const isNotebook = viewer === 'notebook'
  const focusButton = focusMode && <FocusButton key={activePath} unit={focusUnit} notebook={isNotebook} />
  // Files shown in a viewer say what they are even before, or without, more to tell.
  const shown = activePath !== null && (status !== undefined || (viewer !== null && viewer !== 'notebook'))
  return (
    <footer className="status-bar">
      {/* Always there, also before a folder is open. */}
      <button type="button" className="status-manual" title={t('manual.openHint')} onClick={onOpenManual}>
        <HelpIcon size={13} />
        {t('manual.open')}
      </button>
      {onOpenTimer && <TimerStatus onOpen={onOpenTimer} />}
      {activePath !== null && shown && (
        <>
          {status && (status.saveState === 'conflict' || status.saveState === 'error' ? (
            <button className="status-save" data-state={status.saveState} type="button" onClick={() => showSaveIssue.publish(activePath)}>
              {t(`status.${status.saveState}`)}
            </button>
          ) : (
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
          ))}
          <span className="status-spacer" />
          <div className="status-items">
            {isNotebook ? (
              <>
                <ProblemCount path={activePath} onOpen={onOpenProblems} />
                {detail?.kind === 'notebook' && <NotebookItems detail={detail} />}
                {focusButton}
                {/* A notebook has cells, not one text with a cursor in it. The button offers the Jupyter menu. */}
                <button type="button" className="status-language" title={t('langMenu.statusHint')} onClick={() => window.stemma.menu.popupLanguage()}>
                  {t('kind.notebook')}
                </button>
              </>
            ) : viewer !== null ? (
              <>
                {detail?.kind === 'pdf' && <PdfItems detail={detail} />}
                {detail?.kind === 'image' && <ImageItems detail={detail} />}
                <span className="status-kind">{t(`kind.${viewer}`)}</span>
              </>
            ) : (
              status && (
                <>
                  {reading && (
                    <button type="button" className="status-language status-reading" title={t('readAloud.stopHint')} onClick={() => stopReading()}>
                      {t('readAloud.reading')}
                    </button>
                  )}
                  {count && <WordCountItem count={count} selection={status.selection} />}
                  <ProblemCount path={activePath} onOpen={onOpenProblems} />
                  {focusButton}
                  {exercises.map(({ kind, done, total, next }) => {
                    const label = kind === 'all'
                      ? t('exercise.status', { done: String(done), total: String(total) })
                      : exerciseCount(kind, done, total)
                    const completed = kind === 'all' ? t('exercise.allDone', { total: String(total) }) : `✓ ${label}`
                    return (
                      <button
                        key={kind}
                        type="button"
                        className="status-language status-exercises"
                        data-done={next === null}
                        title={next !== null ? t('exercise.statusHint') : completed}
                        onClick={() => next !== null && onOpenAt(activePath, { line: next })}
                      >
                        {next === null ? '✓ ' : ''}{label}
                      </button>
                    )
                  })}
                  {sigfigs && (
                    <button
                      type="button"
                      className="status-language status-sigfigs"
                      title={t('status.sigfigsHint')}
                      onClick={() => editDocument(activePath, (state) => ({ changes: sigfigsChange(state.doc.toString(), false) }))}
                    >
                      {t('status.sigfigs')}
                    </button>
                  )}
                  <Position path={activePath} status={status} />
                  {status.lineBreak && (
                    <span className="status-line-break" title={t(status.lineBreak === '\r\n' ? 'status.lineBreakHint.crlf' : 'status.lineBreakHint.lf')}>
                      {t(status.lineBreak === '\r\n' ? 'status.lineBreak.crlf' : 'status.lineBreak.lf')}
                    </span>
                  )}
                  {tex &&
                    (tex.root ? (
                      <span
                        className="status-tex"
                        title={t('status.texRootHint', { file: baseName(tex.root) })}
                      >
                        {t('status.texRoot', { file: baseName(tex.root) })}
                      </span>
                    ) : texTool === 'tectonic' ? (
                      // Tectonic builds with its own XeTeX, whatever the engine.
                      <span className="status-tex" title={t('status.texTectonic')}>
                        Tectonic
                      </span>
                    ) : (
                      <span
                        className="status-tex"
                        title={t(tex.program ? 'status.texEngineFile' : 'status.texEngineSettings', {
                          engine: ENGINE_NAMES[tex.program ?? texEngine]
                        })}
                      >
                        {ENGINE_NAMES[tex.program ?? texEngine]}
                      </span>
                    ))}
                  {language ? (
                    // Offers the same menu as the one the menu bar shows for this language.
                    <button
                      type="button"
                      className="status-language"
                      title={t('langMenu.statusHint')}
                      onClick={() => window.stemma.menu.popupLanguage()}
                    >
                      {MENU_TITLES[language]}
                    </button>
                  ) : (
                    <span>{textFormat(activePath) ?? t(`kind.${fileKind(activePath)}`)}</span>
                  )}
                </>
              )
            )}
          </div>
        </>
      )}
      <Notifications />
    </footer>
  )
}
