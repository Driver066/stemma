import { showActions } from '../actions'
import { editorViewAt } from '../editor/registry'
import { forEachDiagnostic } from '@codemirror/lint'
import type { Action } from '../actions'
import { ChevronDown, ChevronRight, CircleX, FileCheck2, FileText, Info, Lightbulb, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { countProblems, groupProblems } from '../../../shared/problems'
import type { Problem, ProblemCount, ProblemSeverity } from '../../../shared/problems'
import type { MessageKey } from '../../../shared/i18n'
import { baseName, splitExtension } from '../../../shared/paths'
import type { RevealTarget } from '../editor/registry'
import { t, useLocale } from '../i18n'
import { useSettings } from '../settings'
import { useOpenProblems } from '../problems/store'
import { PanelEmpty, PanelHeader } from '../panels/PanelHeader'
import { FileIcon } from './FileIcon'

/**
 * The problems panel: what the checks found wrong, gathered from every
 * check that marks the text: the step check and the unit check, the
 * chemistry check, a language server's diagnostics for code (in code files
 * and in a note's code blocks), and the last LaTeX build. It lists the file
 * in front, or every open file; choosing a problem goes to it.
 */

export type ProblemScope = 'current' | 'open'

const SCOPE_KEY = 'stemma.problems.scope'
const NOTES_KEY = 'stemma.problems.notes'

function savedScope(): ProblemScope {
  return localStorage.getItem(SCOPE_KEY) === 'open' ? 'open' : 'current'
}

const SCOPE_EVENT = 'stemma-problems-scope'

/** Has the panel list the file in front, as the PDF export does before showing it. */
export function showCurrentFileProblems(): void {
  localStorage.setItem(SCOPE_KEY, 'current')
  window.dispatchEvent(new Event(SCOPE_EVENT))
}

const SEVERITY_ICONS = { error: CircleX, warning: TriangleAlert, info: Info, hint: Lightbulb }

export function SeverityIcon({ severity, size = 14 }: { severity: ProblemSeverity; size?: number }) {
  const Icon = SEVERITY_ICONS[severity]
  return <Icon size={size} className="problem-icon" data-severity={severity} aria-hidden="true" />
}

/** "2 errors and 1 warning", leaving out what there is none of. */
export function countText(count: ProblemCount, notes = false): string {
  const parts: string[] = []
  if (count.errors > 0) parts.push(count.errors === 1 ? t('problems.oneError') : t('problems.errors', { count: String(count.errors) }))
  if (count.warnings > 0) parts.push(count.warnings === 1 ? t('problems.oneWarning') : t('problems.warnings', { count: String(count.warnings) }))
  if (notes && count.notes > 0) parts.push(count.notes === 1 ? t('problems.oneNote') : t('problems.notesCount', { count: String(count.notes) }))
  return parts.join(t('problems.and'))
}

const isNotebook = (path: string): boolean => /\.ipynb$/i.test(path)
const isNoteFile = (path: string): boolean => /\.(md|markdown)$/i.test(path)

interface ProblemsPanelProps {
  activePath: string | null
  onOpenFile(path: string, target?: RevealTarget): void
  onOpenSettings(): void
}

export function ProblemsPanel({ activePath, onOpenFile, onOpenSettings }: ProblemsPanelProps) {
  useLocale()
  const [scope, setScopeState] = useState<ProblemScope>(savedScope)
  const [notes, setNotesState] = useState(() => localStorage.getItem(NOTES_KEY) === 'true')
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set())
  const { checkSteps, checkUnits, checkChemistry, spellCheck, grammarCheck } = useSettings()
  const all = useOpenProblems()

  // The PDF export asks for the file in front when it sends the user here.
  useEffect(() => {
    const follow = (): void => setScopeState(savedScope())
    window.addEventListener(SCOPE_EVENT, follow)
    return () => window.removeEventListener(SCOPE_EVENT, follow)
  }, [])

  const setScope = (next: ProblemScope): void => {
    localStorage.setItem(SCOPE_KEY, next)
    setScopeState(next)
  }
  const setNotes = (next: boolean): void => {
    localStorage.setItem(NOTES_KEY, String(next))
    setNotesState(next)
  }

  const shown = scope === 'current' ? new Map(activePath !== null && all.has(activePath) ? [[activePath, all.get(activePath)!]] : []) : all
  const groups = groupProblems(shown, activePath, notes)
  const listed: Problem[] = groups.flatMap((group) => group.problems)
  const count = countProblems([...shown.values()].flat())

  const notebook = scope === 'current' && activePath !== null && isNotebook(activePath)
  const off = [
    !notebook && !checkSteps && t('steps.source'),
    !notebook && !checkUnits && t('units.source'),
    !notebook && !checkChemistry && t('chem.source'),
    !spellCheck && t('spell.source.spelling'),
    !grammarCheck && t('spell.source.grammar')
  ].filter((name): name is string => typeof name === 'string')

  const reveal = (problem: Problem): void =>
    onOpenFile(problem.path, { line: problem.line, column: problem.column, length: problem.length, cell: problem.cell })

  const noFile = activePath === null && (scope === 'current' || all.size === 0)
  const disabled = off.length > 0 && (scope === 'open' || notebook || (activePath !== null && isNoteFile(activePath)))
  const empty = noFile ? 'problems.noFile'
    : disabled && off.length === (notebook ? 2 : 5) ? 'problems.allOff'
    : disabled ? 'problems.noneEnabled'
    : notebook ? 'problems.notebook'
    : scope === 'current' ? 'problems.none' : 'problems.noneOpen'

  return (
    <section className="problems-panel" aria-label={t('problems.title')}>
      <PanelHeader
        className="problems-header"
        title={t('problems.title')}
        help={t(notebook ? 'problems.notebookHelp' : 'problems.help') + '\n\n' + t('problems.about')}
      >
        <span className="problems-summary" role="status">
          {count.errors > 0 && (
            <span className="problems-summary-item" data-severity="error" title={countText({ ...count, warnings: 0 })}>
              <SeverityIcon severity="error" size={12} />
              {count.errors}
            </span>
          )}
          {count.warnings > 0 && (
            <span className="problems-summary-item" data-severity="warning" title={countText({ ...count, errors: 0 })}>
              <SeverityIcon severity="warning" size={12} />
              {count.warnings}
            </span>
          )}
        </span>
      </PanelHeader>
      <div className="problems-controls">
        <div className="problems-scope" role="radiogroup" aria-label={t('problems.scope')}>
          {(['current', 'open'] as const).map((each) => (
            <button
              key={each}
              type="button"
              role="radio"
              aria-checked={scope === each}
              className="problems-scope-button"
              onClick={() => setScope(each)}
            >
              {t(each === 'current' ? 'problems.current' : 'problems.open')}
            </button>
          ))}
        </div>
        <label className="problems-notes" title={t('problems.notesHint')}>
          <input type="checkbox" checked={notes} onChange={(event) => setNotes(event.target.checked)} />
          {t('problems.notes')}
          {count.notes > 0 && <span className="problems-notes-count">{count.notes}</span>}
        </label>
      </div>
      {listed.length === 0 ? (
        <div className="problems-empty">
          <PanelEmpty icon={noFile ? FileText : disabled ? FileCheck2 : undefined}>{t(empty)}</PanelEmpty>
          {disabled && (
            <p className="problems-disabled">
              {t('problems.off', { checks: off.join(t('problems.and')) })}{' '}
              <button type="button" className="problems-link" onClick={onOpenSettings}>
                {t('problems.settings')}
              </button>
            </p>
          )}
        </div>
      ) : (
        groups.map((group) => {
          // Only the list of every open file has headers to fold a file by.
          const open = scope === 'current' || !closed.has(group.path)
          const groupCount = countProblems(group.problems)
          return (
            <div key={group.path} className="problems-file" data-path={group.path}>
              {scope === 'open' && (
                <button
                  type="button"
                  className="problems-file-name"
                  title={group.path}
                  aria-expanded={open}
                  onClick={() => {
                    const next = new Set(closed)
                    if (open) next.add(group.path)
                    else next.delete(group.path)
                    setClosed(next)
                  }}
                >
                  {open ? <ChevronDown size={12} strokeWidth={2.25} /> : <ChevronRight size={12} strokeWidth={2.25} />}
                  <FileIcon name={baseName(group.path)} />
                  <span className="problems-file-label">
                    {isNoteFile(group.path) ? splitExtension(baseName(group.path)).stem : baseName(group.path)}
                  </span>
                  <span className="problems-file-count">{countText(groupCount, notes)}</span>
                </button>
              )}
              {open && (
                <ul className="problems-list">
                  {group.problems.map((problem, index) => (
                    <li key={`${problem.from}:${problem.to}:${index}`}>
                      <button
                        type="button"
                        className="problem-item"
                        data-severity={problem.severity}
                        title={t('problems.place', { line: String(problem.line), column: String(problem.column + 1) })}
                        onClick={() => reveal(problem)}
                        onContextMenu={(event) => {
                          const view = editorViewAt(problem.path)
                          const fixes: Action[] = []
                          if (view && problem.cell === undefined) {
                            const original = view.state.doc
                            forEachDiagnostic(view.state, (diagnostic, from, to) => {
                              if (from !== problem.from || to !== problem.to || diagnostic.message !== problem.message) return
                              for (const fix of diagnostic.actions ?? []) {
                                fixes.push({ label: fix.name, run: () => {
                                  if (view.state.doc === original) fix.apply(view, from, to)
                                } })
                              }
                            })
                          }
                          void showActions(event, [
                            { label: t('ctx.go'), run: () => reveal(problem) },
                            { label: t('ctx.message'), run: () => navigator.clipboard.writeText(problem.message) },
                            null, ...fixes
                          ])
                        }}
                      >
                        <SeverityIcon severity={problem.severity} />
                        <span className="problem-body">
                          <span className="problem-message">{problem.message}</span>
                          <span className="problem-meta">
                            {problem.source !== null && <span className="problem-source">{problem.source}</span>}
                            <span className="problem-place">
                              {t(`problems.severity.${problem.severity}` as MessageKey)} ·{' '}
                              {problem.cell !== undefined && `${t('problems.cell', { cell: String(problem.cell + 1) })} · `}
                              {problem.line}:{problem.column + 1}
                            </span>
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        })
      )}
    </section>
  )
}

/** The count on the panel's tab: the errors and warnings of the file in front. */
export function ProblemsBadge({ activePath }: { activePath: string | null }) {
  const all = useOpenProblems()
  const problems = activePath === null ? [] : (all.get(activePath) ?? [])
  const count = countProblems(problems)
  const total = count.errors + count.warnings
  if (total === 0) return null
  return (
    <span
      className="side-tab-badge"
      data-severity={count.errors > 0 ? 'error' : 'warning'}
      title={t('problems.badge', { count: String(total) })}
    >
      {total > 99 ? '99+' : total}
    </span>
  )
}
