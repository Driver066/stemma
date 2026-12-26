import { showActions } from '../actions'
import { sendCalculation } from '../drafts/send'
import { Check, CircleHelp, CornerDownLeft, Notebook, SearchX, Variable, X } from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { EditorState, Text } from '@codemirror/state'
import { problemContext } from '../../../shared/check/context'
import type { AssumptionEntry, CheckEntry, EquationEntry, FunctionEntry, ProblemContext, ResultEntry, UnitEntry, VariableEntry, Written } from '../../../shared/check/context'
import { scoped, visibleBefore } from '../../../shared/check/scope'
import type { ValueScope } from '../../../shared/check/scope'
import type { MathItem } from '../../../shared/check/steps'
import { countsSignificantFigures, FRONT_MATTER_READ } from '../../../shared/chemistry/sigfigs'
import { mathItems, placeOf, sectionHeadings } from '../editor/noteMath'
import { editDocument, focusedEditorAt, subscribeStatus } from '../editor/registry'
import type { RevealTarget } from '../editor/registry'
import { contextAt } from '../editor/snippets/context'
import { insertLatex } from '../formulas/insert'
import { PanelEmpty, PanelHeader } from '../panels/PanelHeader'
import { t, useLocale } from '../i18n'
import { updateSettings, useSettings } from '../settings'
import { Tex } from './Tex'

/**
 * The Variables panel: what the note says before the cursor, by the rules
 * the math tools go by: the symbols given values, with the value each will
 * take; the functions and matrices defined; units given alone; and the
 * conditions written down, as `x > 0`. It follows the cursor, so that it
 * shows the problem being worked on. Choosing an entry goes to where it was
 * written; its button puts the symbol in at the cursor.
 */

interface VariablesPanelProps {
  /** Whether the panel is showing; the note is only read while it is. */
  active: boolean
  activePath: string | null
  onOpenFile(path: string, target: RevealTarget): void
}

function isNote(path: string | null): path is string {
  return path !== null && /\.(md|markdown)$/i.test(path)
}

/** What the panel shows: the context at the cursor, where the cursor is, and the headings the values come from. */
interface Reading {
  context: ProblemContext
  /** Where each entry was written, and for a value from an earlier definition the line of that one. */
  lines: Map<Written, { line: number; column: number; valueLine?: number }>
  /** The headings of the section at the cursor and those around it that count, outermost first; empty before the first heading. */
  headings: string[]
  scope: ValueScope
  cursorLine: number
}

/** The math of the notes read lately, by their text and the scope they were read with. */
const read = new WeakMap<Text, { scope: ValueScope; items: MathItem[] }>()

function itemsOf(state: EditorState, scope: ValueScope): MathItem[] {
  let found = read.get(state.doc)
  if (!found || found.scope !== scope) read.set(state.doc, (found = { scope, items: scoped(mathItems(state), scope) }))
  return found.items
}

/** What the note at the cursor of `state` says; see `problemContext`. */
export function readingAt(state: EditorState, scope: ValueScope): Reading {
  const head = state.selection.main.head
  // In math, what the formula can use: the math before it, as for working out the math at the cursor.
  const math = contextAt(state, head).math
  const pos = math ? math.from : head
  const place = placeOf(state, pos, scope)
  const visible = visibleBefore(itemsOf(state, scope), pos, place)
  const significant = countsSignificantFigures(state.sliceDoc(0, Math.min(state.doc.length, FRONT_MATTER_READ)))
  const context = problemContext(visible, { significant })
  const lines: Reading['lines'] = new Map()
  const lineAt = (pos: number) => state.doc.lineAt(Math.min(pos, state.doc.length))
  for (const entry of [...context.variables, ...context.functions, ...context.units, ...context.equations, ...context.results, ...context.checks, ...context.assumptions]) {
    const line = lineAt(entry.from + entry.offset)
    const valueFrom = 'valueFrom' in entry ? entry.valueFrom : undefined
    lines.set(entry, {
      line: line.number,
      column: Math.min(entry.from + entry.offset, state.doc.length) - line.from,
      ...(valueFrom !== undefined ? { valueLine: lineAt(valueFrom).number } : {})
    })
  }
  let headings: string[] = []
  if (scope === 'section' && place.section > 0) {
    const titles = sectionHeadings(state, pos)
    headings = [...(place.outer ?? []), place.section].filter((id) => titles.has(id)).map((id) => titles.get(id)!)
  }
  return { context, lines, headings, scope, cursorLine: state.doc.lineAt(head).number }
}

/** What the note at the cursor says, read again a moment after the cursor moves or the text changes. */
/** `macros`, the user's own math commands, only says when to read again: values are worked out with them. */
function useReading(path: string | null, active: boolean, scope: ValueScope, macros: string): Reading | null {
  const [reading, setReading] = useState<Reading | null>(null)
  useEffect(() => {
    setReading(null)
    if (!active || !isNote(path)) return
    let last: { doc: Text; head: number } | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const update = (): void => {
      const state = focusedEditorAt(path)?.state?.()
      if (!state) return
      const head = state.selection.main.head
      if (last && last.doc === state.doc && last.head === head) return
      last = { doc: state.doc, head }
      setReading(readingAt(state, scope))
    }
    update()
    const unsubscribe = subscribeStatus(() => {
      clearTimeout(timer)
      timer = setTimeout(update, 150)
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [path, active, scope, macros])
  return reading
}

/** Whether an entry has `query` in what it shows. */
type Entry = VariableEntry | FunctionEntry | UnitEntry | AssumptionEntry | EquationEntry | CheckEntry | ResultEntry

function matches(entry: Entry, query: string): boolean {
  if (query === '') return true
  const shown =
    entry.kind === 'function'
      ? `${entry.name}(${entry.variable}) ${entry.body}`
      : entry.kind === 'unit' || entry.kind === 'assumption' || entry.kind === 'equation' || entry.kind === 'result'
        ? entry.latex
        : entry.kind === 'check'
          ? `${entry.latex} ${entry.values ?? ''}`
          : `${entry.symbol} ${entry.definition} ${entry.value ?? ''}`
  return shown.toLowerCase().includes(query.toLowerCase())
}

export function VariablesPanel({ active, activePath, onOpenFile }: VariablesPanelProps) {
  useLocale()
  const { valueScope, mathMacros } = useSettings()
  const reading = useReading(activePath, active, valueScope, mathMacros)
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query.trim())

  const groups = useMemo(() => {
    if (!reading) return null
    const { context } = reading
    const keep = <T extends Entry>(list: T[]): T[] =>
      list.filter((entry) => matches(entry, deferredQuery))
    return {
      variables: keep(context.variables.filter((entry) => entry.kind === 'variable')),
      matrices: keep(context.variables.filter((entry) => entry.kind === 'matrix')),
      functions: keep(context.functions),
      units: keep(context.units),
      equations: keep(context.equations),
      results: keep(context.results),
      checks: keep(context.checks),
      assumptions: keep(context.assumptions)
    }
  }, [reading, deferredQuery])

  const go = (entry: Written): void => {
    const at = reading?.lines.get(entry)
    if (activePath && at) onOpenFile(activePath, { line: at.line, column: at.column })
  }

  const insert = (latex: string): void => {
    if (activePath) editDocument(activePath, (state) => insertLatex(state, latex, [], true))
  }

  const lineOf = (entry: Written): string => t('variables.line', { line: String(reading?.lines.get(entry)?.line ?? '') })

  let scopeText = ''
  if (reading) {
    if (reading.scope === 'file') scopeText = t('variables.scope.file')
    else if (reading.headings.length === 0) scopeText = t('variables.scope.top')
    else scopeText = t('variables.scope.section', { heading: reading.headings.join(' › ') })
  }

  const total = groups ? Object.values(groups).reduce((sum, list) => sum + list.length, 0) : 0
  const emptyNote = reading !== null && total === 0 && deferredQuery === '' && !reading.context.complex

  return (
    <section className="variables-panel" aria-label={t('variables.title')}>
      <PanelHeader title={t('variables.title')} help={t('variables.help')} />
      {!isNote(activePath) ? (
        <PanelEmpty icon={Notebook}>{t('variables.noNote')}</PanelEmpty>
      ) : (
        <>
          <div className="formula-controls">
            <input
              type="search"
              className="formula-search"
              placeholder={t('variables.search')}
              aria-label={t('variables.search')}
              value={query}
              spellCheck={false}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && query !== '') {
                  event.preventDefault()
                  setQuery('')
                }
              }}
            />
            <select
              className="formula-scope"
              aria-label={t('settings.valueScope')}
              title={t('settings.valueScope.hint')}
              value={valueScope}
              onChange={(event) => void updateSettings({ valueScope: event.target.value === 'file' ? 'file' : 'section' })}
            >
              <option value="section">{t('settings.valueScope.section')}</option>
              <option value="file">{t('settings.valueScope.file')}</option>
            </select>
          </div>
          {reading && (
            <ScopeLine scope={reading.scope} headings={reading.headings} text={scopeText} line={reading.cursorLine} />
          )}
          {emptyNote && <PanelEmpty icon={Variable}>{t('variables.empty')}</PanelEmpty>}
          {reading && total === 0 && deferredQuery !== '' && <PanelEmpty icon={SearchX}>{t('variables.noMatch')}</PanelEmpty>}
          {groups && (
            <div className="variables-groups">
              {reading?.context.complex && deferredQuery === '' && (
                <Group title={t('variables.group.mode')} count={1} kind="mode">
                  <li className="formula-item variables-item variables-mode">{t('variables.complex')}</li>
                </Group>
              )}
              <Group title={t('variables.group.variables')} count={groups.variables.length} kind="variables">
                {groups.variables.map((entry) => (
                  <VariableRow
                    key={entry.name}
                    entry={entry}
                    line={lineOf(entry)}
                    valueLine={reading?.lines.get(entry)?.valueLine}
                    onGo={() => go(entry)}
                    onInsert={() => insert(entry.symbol)}
                  />
                ))}
              </Group>
              <Group title={t('variables.group.functions')} count={groups.functions.length} kind="functions">
                {groups.functions.map((entry) => (
                  <Row
                    key={entry.name}
                    latex={`${entry.name}(${entry.variable}) = ${entry.body}`}
                    whole={entry.whole}
                    name={entry.name}
                    line={lineOf(entry)}
                    given={entry.given}
                    onGo={() => go(entry)}
                    onInsert={() => insert(`${entry.name}(${entry.variable})`)}
                  />
                ))}
              </Group>
              <Group title={t('variables.group.matrices')} count={groups.matrices.length} kind="matrices">
                {groups.matrices.map((entry) => (
                  <VariableRow key={entry.name} entry={entry} line={lineOf(entry)} onGo={() => go(entry)} onInsert={() => insert(entry.symbol)} />
                ))}
              </Group>
              <Group title={t('variables.group.units')} count={groups.units.length} kind="units">
                {groups.units.map((entry) => (
                  <Row key={`${entry.from}`} latex={entry.latex} whole={entry.whole} name={entry.latex} line={lineOf(entry)} given={entry.given} onGo={() => go(entry)} />
                ))}
              </Group>
              <Group title={t('variables.group.equations')} count={groups.equations.length} kind="equations">
                {groups.equations.map((entry) => (
                  <Row
                    key={`${entry.from}:${entry.offset}`}
                    latex={entry.latex}
                    whole={entry.whole}
                    name={entry.latex}
                    line={lineOf(entry)}
                    given={entry.given}
                    note={entry.written ? t('variables.equation.written') : t('variables.equation', { symbol: entry.symbol })}
                    onGo={() => go(entry)}
                  />
                ))}
              </Group>
              <Group title={t('variables.group.results')} count={groups.results.length} kind="results">
                {groups.results.map((entry) => (
                  <Row
                    key={`${entry.from}:${entry.offset}`}
                    latex={entry.latex}
                    whole={entry.whole}
                    name={entry.latex}
                    line={lineOf(entry)}
                    given={entry.given}
                    note={t('variables.result', { symbol: entry.symbol })}
                    onGo={() => go(entry)}
                  />
                ))}
              </Group>
              <Group title={t('variables.group.checks')} count={groups.checks.length} kind="checks">
                {groups.checks.map((entry) => (
                  <CheckRow key={`${entry.from}:${entry.offset}`} entry={entry} line={lineOf(entry)} onGo={() => go(entry)} />
                ))}
              </Group>
              <Group title={t('variables.group.assumptions')} count={groups.assumptions.length} kind="assumptions">
                {groups.assumptions.map((entry) => (
                  <Row
                    key={`${entry.from}:${entry.offset}`}
                    latex={entry.latex}
                    whole={entry.whole}
                    name={entry.latex}
                    line={lineOf(entry)}
                    given={entry.given}
                    note={entry.effect === 'positive' ? t('variables.positive') : undefined}
                    onGo={() => go(entry)}
                  />
                ))}
              </Group>
            </div>
          )}
        </>
      )}
    </section>
  )
}

function Group({ title, count, kind, children }: { title: string; count: number; kind: string; children: ReactNode }) {
  if (count === 0) return null
  return (
    <div className="variables-group" data-group={kind}>
      <div className="variables-group-title">
        {title} <span className="variables-count">{count}</span>
      </div>
      <ul className="formula-results" aria-label={title}>
        {children}
      </ul>
    </div>
  )
}

interface RowProps {
  latex: string
  /** The whole math the entry was taken from, shown if `latex` cannot be typeset. */
  whole: string
  /** What the row is called, for its button and for finding it. */
  name: string
  line: string
  given: boolean
  note?: string
  /** A second line under the math, as the value worked out. */
  value?: ReactNode
  onGo(): void
  onInsert?(): void
}

function Row({ latex, whole, name, line, given, note, value, onGo, onInsert }: RowProps) {
  return (
    <li className="formula-item variables-item" data-name={name} title={line} onClick={onGo}
      onContextMenu={(event) => void showActions(event, [
        { label: t('functions.goTo'), run: onGo },
        { label: t('ctx.definition'), run: () => navigator.clipboard.writeText(latex) },
        { label: t('ctx.calculator'), run: () => sendCalculation(latex) },
        onInsert ? { label: t('variables.insert'), run: onInsert } : null
      ])}>
      <div className="formula-item-head">
        <span className="formula-preview variables-math">
          <Tex latex={latex} fallback={whole.replace(/\n/g, ' ')} />
        </span>
        {onInsert && (
          <button
            type="button"
            className="icon-button formula-insert"
            title={t('variables.insert')}
            aria-label={`${t('variables.insert')}: ${name}`}
            onClick={(event) => {
              event.stopPropagation()
              onInsert()
            }}
          >
            <CornerDownLeft size={14} />
          </button>
        )}
      </div>
      {value}
      {(given || note) && (
        <div className="formula-meta">
          {given && <span className="variables-badge">{t('variables.given')}</span>}
          {note && <span>{note}</span>}
        </div>
      )}
    </li>
  )
}

/**
 * What the panel reads, and the line of the cursor. A heading too long for the panel loses its start, not its end
 * or the line: the nearest heading and the line are what tell where the cursor is.
 */
function ScopeLine({ scope, headings, text, line }: { scope: string; headings: readonly string[]; text: string; line: number }) {
  const cursor = t('variables.cursor', { line: String(line) })
  const named = scope === 'section' && headings.length > 0
  const [before, after = ''] = named ? t('variables.scope.section', { heading: '\u0000' }).split('\u0000') : [text]
  return (
    <p className="variables-scope" data-scope={scope} title={`${text} · ${cursor}`}>
      {named && before !== '' && <span className="variables-scope-fixed">{before}</span>}
      <span className="variables-scope-heading">
        <span className="variables-scope-text">{named ? headings.join(' › ') : text}</span>
      </span>
      <span className="variables-scope-fixed">
        {after} · {cursor}
      </span>
    </p>
  )
}

interface VariableRowProps {
  entry: VariableEntry
  line: string
  /** The line of the earlier definition its value comes from. */
  valueLine?: number
  onGo(): void
  onInsert(): void
}

function VariableRow({ entry, line, valueLine, onGo, onInsert }: VariableRowProps) {
  const value =
    entry.value !== undefined ? (
      <div className="variables-value">
        <Tex latex={`${entry.valueFrom !== undefined ? '' : '= '}${entry.value}`} />
        {entry.valueFrom !== undefined && (
          <span className="variables-stale">{t('variables.valueEarlier', { line: String(valueLine ?? '') })}</span>
        )}
      </div>
    ) : undefined
  return (
    <Row
      latex={`${entry.symbol} ${entry.relation} ${entry.definition}`}
      whole={entry.whole}
      name={entry.symbol}
      line={line}
      given={entry.given}
      note={entry.earlier > 0 ? t('variables.redefined', { count: String(entry.earlier) }) : undefined}
      value={value}
      onGo={onGo}
      onInsert={onInsert}
    />
  )
}

const VERDICT_ICONS = { holds: Check, fails: X, unknown: CircleHelp }

function CheckRow({ entry, line, onGo }: { entry: CheckEntry; line: string; onGo(): void }) {
  const Icon = VERDICT_ICONS[entry.verdict]
  const value = (
    <div className="variables-value variables-verdict" data-verdict={entry.verdict}>
      <Icon size={13} aria-hidden="true" />
      <span>{t(`variables.check.${entry.verdict}`)}</span>
      {entry.values !== undefined && <Tex latex={entry.values} />}
    </div>
  )
  return <Row latex={entry.latex} whole={entry.whole} name={entry.latex} line={line} given={entry.given} value={value} onGo={onGo} />
}
