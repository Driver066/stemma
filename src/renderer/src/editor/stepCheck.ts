import { syntaxTree } from '@codemirror/language'
import { linter } from '@codemirror/lint'
import type { Action, Diagnostic } from '@codemirror/lint'
import { StateEffect, StateField } from '@codemirror/state'
import type { EditorState, Extension } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { scoped } from '../../../shared/check/scope'
import type { ValueScope } from '../../../shared/check/scope'
import { checkMath } from '../../../shared/check/steps'
import type { Finding, MathItem, Sample, SampleValue, Skipped, StepCache } from '../../../shared/check/steps'
import { checkUnits, unitLabel } from '../../../shared/check/units'
import type { UnitFinding } from '../../../shared/check/units'
import type { Dimension } from '../../../shared/formulas/units'
import { DIMENSIONLESS, sameDimension } from '../../../shared/formulas/units'
import { plainName } from '../../../shared/plot/svg'
import { macrosVersion } from '../../../shared/mathMacros'
import { positiveBefore, readSymbolic } from '../../../shared/symbolic'
import { t } from '../i18n'
import type { CardDiagnostic } from './diagnosticCards'
import { flashRange } from './flash'
import { BRANCH_MARK, calloutKindOf, HEADING, IGNORE_MARK, macrosChanged, mathItems, quotePrefix, STEP_MARK } from './noteMath'

/**
 * Marks the steps of a note's working that look wrong, as found by
 * `checkMath`: underlined in the source, and with the formula marked where
 * it is shown typeset. Each mark offers to ignore that math from then on;
 * a step that only holds for positive values offers to say so in the
 * section's Given callout, and a likely definition to be marked as one.
 */

/** A number for a message: three significant digits, without trailing zeros. */
function shortNumber(value: number): string {
  if (value === 0) return '0'
  const text = Math.abs(value) >= 1e5 || Math.abs(value) < 1e-3 ? value.toExponential(2) : value.toPrecision(3)
  return text.includes('e') ? text.replace(/\.?0+e/, 'e') : text.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
}

function shortValue(value: SampleValue): string {
  if (Array.isArray(value)) return `(${value.map(shortNumber).join(', ')})`
  if (typeof value === 'number') return shortNumber(value)
  // A complex number, as 1.2 − 0.5i.
  if (value.re === 0) return `${shortNumber(value.im)}i`
  return `${shortNumber(value.re)} ${value.im < 0 ? '−' : '+'} ${shortNumber(Math.abs(value.im))}i`
}

function valuesText(sample: Sample): string {
  return sample.values.map(([name, value]) => `${plainName(name)} = ${shortValue(value)}`).join(', ')
}

/** Inserts `text` after the math that holds `pos`, or on the line before a block of math. */
export function ignoreAction(): Action {
  return {
    name: t('steps.ignore'),
    markClass: 'check-secondary',
    apply(view, from) {
      const state = view.state
      let node: SyntaxNode | null = syntaxTree(state).resolveInner(from, 1)
      while (node && node.name !== 'InlineMath' && node.name !== 'BlockMath') node = node.parent
      if (!node) return
      if (node.name === 'InlineMath') {
        view.dispatch({ changes: { from: node.to, insert: IGNORE_MARK }, userEvent: 'input' })
        return
      }
      const line = state.doc.lineAt(node.from)
      view.dispatch({
        changes: { from: line.from, insert: quotePrefix(line.text) + IGNORE_MARK + '\n' },
        userEvent: 'input'
      })
    }
  }
}

function definitionAction(): Action {
  return {
    name: t('steps.makeDefinition'),
    apply(view, from, to) {
      if (view.state.sliceDoc(from, to) !== '=') return
      view.dispatch({ changes: { from, to, insert: ':=' }, userEvent: 'input' })
    }
  }
}

/** The start of the section that holds `pos`: its heading, or null before the first. */
function headingBefore(state: EditorState, pos: number): SyntaxNode | null {
  let found: SyntaxNode | null = null
  syntaxTree(state).iterate({
    to: pos,
    enter(ref) {
      if (HEADING.test(ref.name)) {
        if (ref.from <= pos) found = ref.node
        return false
      }
      return ref.name === 'Document' ? undefined : false
    }
  })
  return found
}

/** The first heading after `pos`, or the end of the note. */
function sectionEnd(state: EditorState, pos: number): number {
  let end = state.doc.length
  syntaxTree(state).iterate({
    from: pos,
    enter(ref) {
      if (HEADING.test(ref.name) && ref.from > pos && ref.from < end) end = ref.from
      return ref.name === 'Document' ? undefined : false
    }
  })
  return end
}

/**
 * Says in the section's Given callout that `names` are positive, as
 * `$m, M > 0$`, and makes the callout under the heading if there is none.
 */
export function assumePositive(view: EditorView, pos: number, names: readonly string[]): void {
  const state = view.state
  const { doc } = state
  const math = `$${names.join(', ')} > 0$`
  const heading = headingBefore(state, pos)
  const start = heading ? heading.to : 0
  const end = sectionEnd(state, pos)
  let callout: SyntaxNode | null = null
  syntaxTree(state).iterate({
    from: start,
    to: end,
    enter(ref) {
      if (callout) return false
      if (ref.name === 'Blockquote' && ref.from >= start && ref.to <= pos) {
        const line = doc.lineAt(ref.from)
        if (calloutKindOf(line.text.slice(ref.from - line.from)) === 'given') callout = ref.node
        return false
      }
      return undefined
    }
  })
  if (callout) {
    const last = doc.lineAt((callout as SyntaxNode).to)
    const first = doc.lineAt((callout as SyntaxNode).from)
    const prefix = quotePrefix(first.text).replace(/[ \t]*$/, ' ')
    view.dispatch({ changes: { from: last.to, insert: `\n${prefix}${math}` }, userEvent: 'input' })
    return
  }
  const block = `> [!given]\n> ${math}`
  if (heading) {
    const line = doc.lineAt(heading.to)
    const next = line.number < doc.lines ? doc.line(line.number + 1).text : ''
    view.dispatch({ changes: { from: line.to, insert: `\n\n${block}${next.trim() === '' ? '' : '\n'}` }, userEvent: 'input' })
    return
  }
  // Before the first heading: after the front matter, if there is any.
  const front = /^---\n[\s\S]*?\n---[ \t]*(?:\n|$)/.exec(doc.sliceString(0, Math.min(doc.length, 20000)))
  const at = front ? front[0].length : 0
  view.dispatch({ changes: { from: at, insert: `${block}\n\n` }, userEvent: 'input' })
}

function positiveAction(names: readonly string[]): Action {
  return {
    name: t('steps.assumePositive'),
    apply: (view, from) => assumePositive(view, from, names)
  }
}

/** A permutation as `(1\\,3)` is written, for a message: `(1 3)`. */
function plainPermutation(latex: string): string {
  return latex.replace(/\\,/g, ' ')
}

/** Two sentences, with a space between them unless the first ends with a full-width stop. */
function sentences(first: string, second: string): string {
  if (!second) return first
  return /[。！？]$/.test(first) ? first + second : `${first} ${second}`
}

/** A finding as a mark on the note. */
export function diagnosticOf(finding: Finding): CardDiagnostic {
  const base = { from: finding.from, to: finding.to, source: t('steps.source'), markClass: STEP_MARK }
  switch (finding.kind) {
    case 'unequal': {
      const head = t(finding.approx ? 'steps.unequal.approx' : 'steps.unequal')
      const sample = finding.sample
        ? t('steps.sample', { values: valuesText(finding.sample), left: shortValue(finding.sample.left), right: shortValue(finding.sample.right) })
        : finding.worked
          ? t('steps.permutation', { left: plainPermutation(finding.worked[0]), right: plainPermutation(finding.worked[1]) })
          : ''
      const values = finding.sample && valuesText(finding.sample)
      const left = finding.sample ? shortValue(finding.sample.left) : undefined
      const right = finding.sample ? shortValue(finding.sample.right) : undefined
      const example = left && right && left !== right
        ? { explanation: head, at: values ? t('steps.exampleAt', { values }) : '', left, right }
        : undefined
      return { ...base, severity: 'error', message: sentences(head, sample), example, actions: [ignoreAction()] }
    }
    case 'not-implied': {
      const sample = finding.sample ? t('steps.notImplied.sample', { values: valuesText(finding.sample) }) : ''
      const explanation = t('steps.notImplied')
      const example = sample ? { explanation, at: sample } : undefined
      return { ...base, severity: 'error', message: sentences(explanation, sample), example, actions: [ignoreAction()] }
    }
    case 'negative':
      return {
        ...base,
        severity: 'warning',
        message: t(finding.names.length > 1 ? 'steps.negative.many' : 'steps.negative', { names: finding.names.map(plainName).join(', ') }),
        change: finding.names.map(plainName).join(', ') + ' > 0',
        actions: [positiveAction(finding.names), ignoreAction()]
      }
    case 'definition':
      return {
        ...base,
        severity: 'hint',
        message: t('steps.definition', { symbol: plainName(finding.symbol) }),
        change: plainName(finding.symbol) + ' ≔',
        actions: [definitionAction()]
      }
    case 'branch':
      return { ...base, markClass: BRANCH_MARK, severity: 'hint', message: t('steps.branch'), actions: [ignoreAction()] }
  }
}

/** The class of the notes that say why a step was not checked: shown on hover only, with no underline. */
export const SKIPPED_MARK = 'cm-step-skipped'

/** Why a step was not checked, as a note shown while the mouse is over it. */
export function skippedDiagnosticOf(skipped: Skipped): Diagnostic {
  const what = skipped.detail ?? ''
  const message =
    skipped.reason === 'command'
      ? t('steps.skipped.command', { what })
      : skipped.reason === 'unreadable'
        ? what
          ? t('steps.skipped.unreadableAt', { what })
          : t('steps.skipped.unreadable')
        : t(skipped.reason === 'symbols' ? 'steps.skipped.symbols' : 'steps.skipped.complex')
  return { from: skipped.from, to: skipped.to, severity: 'info', source: t('steps.source'), markClass: SKIPPED_MARK, message }
}

function unitText(dimension: Dimension): string {
  return sameDimension(dimension, DIMENSIONLESS) ? t('units.none') : unitLabel(dimension)
}

/** A unit finding as a mark on the note. */
export function unitDiagnosticOf(finding: UnitFinding): Diagnostic {
  const base = { from: finding.from, to: finding.to, source: t('units.source'), markClass: STEP_MARK }
  switch (finding.kind) {
    case 'units-sides':
    case 'units-terms':
      return {
        ...base,
        severity: 'error',
        message: t(finding.kind === 'units-sides' ? 'units.sides' : 'units.terms', { left: unitText(finding.left), right: unitText(finding.right) }),
        actions: [ignoreAction()]
      }
    case 'units-inside':
      return { ...base, severity: 'error', message: t('units.inside', { unit: unitText(finding.unit) }), actions: [ignoreAction()] }
    case 'units-changed':
      return {
        ...base,
        severity: 'warning',
        message: t('units.changed', { symbol: plainName(finding.symbol), before: unitText(finding.before), after: unitText(finding.after) }),
        actions: [ignoreAction()]
      }
  }
}

/** The last note checked, so that typing outside its math does not check it again. */
interface Checked {
  key: string
  items: MathItem[]
  findings: Finding[]
  skipped: Skipped[]
}

function keyOf(items: readonly MathItem[]): string {
  return JSON.stringify(items.map(({ latex, section, outer, given, ignored, display }) => [latex, section, outer, given, ignored, display]))
}

/** Findings of `checked` moved to where the same math is now. */
function moved<T extends { from: number; to: number }>(checked: Checked, list: readonly T[], items: readonly MathItem[]): T[] {
  return list.map((finding) => {
    const index = checked.items.findLastIndex((item) => item.from <= finding.from)
    const shift = index < 0 ? 0 : items[index].from - checked.items[index].from
    return { ...finding, from: finding.from + shift, to: finding.to + shift }
  })
}

/** What steps were found to be, kept for every note: an edit checks again only what it changed. */
const cache: StepCache = new Map()
const CACHE_LIMIT = 20000
/** The version of the user's commands the cache was filled with. */
let cacheMacros = -1

/**
 * Whether SymPy finds the two sides of a step equal: true, false, or null
 * when it cannot tell or cannot be asked. A step it finds equal is not
 * marked, whatever the numbers said.
 */
const exact = new Map<string, boolean | null>()
/** When SymPy was last found missing: it is not asked again for a while. */
let missingSince = 0
const MISSING_WAIT_MS = 5 * 60_000
/** How long a check waits for SymPy before it shows the marks; the answer counts the next time. */
const EXACT_WAIT_MS = 2500

function exactKey(sides: [string, string], positive: readonly string[]): string {
  return `${sides[0]}\u0001${sides[1]}\u0001${positive.join(',')}`
}

/** Questions to SymPy still waiting for an answer. */
const asking = new Set<string>()

async function askExact(sides: [string, string], positive: string[], key: string): Promise<void> {
  if (exact.has(key) || asking.has(key)) return
  let exprs
  try {
    exprs = sides.map((side) => readSymbolic(side.trim()).sides)
  } catch {
    exact.set(key, null)
    return
  }
  if (exprs.some((each) => each.length !== 1)) {
    exact.set(key, null)
    return
  }
  asking.add(key)
  try {
    const answer = await window.stemma.formulas.symbolic({ op: 'equal', exprs: [exprs[0][0], exprs[1][0]], positive })
    // Only an answer is kept: a SymPy installed later, or one that took too long, is asked again.
    if (answer.ok) exact.set(key, answer.equal ?? null)
    else if (answer.missing || answer.noPython !== undefined) missingSince = Date.now()
  } finally {
    asking.delete(key)
  }
}

/** Leaves out the steps that SymPy finds equal, asking it about those it was not asked about yet. */
async function confirmed(findings: Finding[], items: readonly MathItem[]): Promise<Finding[]> {
  const unequal = findings.filter((finding): finding is Extract<Finding, { kind: 'unequal' }> => finding.kind === 'unequal' && !finding.approx && finding.sides !== undefined)
  if (unequal.length === 0 || Date.now() - missingSince < MISSING_WAIT_MS || !window.stemma?.formulas?.symbolic) return findings
  const keys = new Map(unequal.map((finding) => [finding, exactKey(finding.sides!, positiveBefore(items, finding.from))]))
  const asked = unequal.map((finding) => askExact(finding.sides!, positiveBefore(items, finding.from), keys.get(finding)!))
  await Promise.race([Promise.all(asked), new Promise((resolve) => setTimeout(resolve, EXACT_WAIT_MS))])
  return findings.filter((finding) => !(finding.kind === 'unequal' && exact.get(keys.get(finding) ?? '') === true))
}

/** What the checks do, read again each time they run. */
export interface StepCheckOptions {
  steps: boolean
  units: boolean
  scope: ValueScope
}

/** A step or unit that was marked: where it is now, and whether it was written in since. */
interface Watched {
  from: number
  to: number
  touched: boolean
}

const watchMarks = StateEffect.define<{ from: number; to: number }[]>()

/**
 * The places marked at the last check, followed through edits, so that a
 * mark that goes because its step was put right can light the step up
 * (flash.ts): a mark that goes because the step was deleted, or because
 * something else changed, does not.
 */
const watched = StateField.define<Watched[]>({
  create: () => [],
  update(list, transaction) {
    let next = list
    if (transaction.docChanged) {
      next = list
        .map((mark) => {
          let touched = mark.touched
          transaction.changes.iterChangedRanges((fromA, toA) => {
            if (fromA <= mark.to && toA >= mark.from) touched = true
          })
          return { from: transaction.changes.mapPos(mark.from, 1), to: transaction.changes.mapPos(mark.to, -1), touched }
        })
        .filter((mark) => mark.to > mark.from)
    }
    for (const effect of transaction.effects) if (effect.is(watchMarks)) next = effect.value.map((mark) => ({ ...mark, touched: false }))
    return next
  }
})

/**
 * Remembers the marks of a check, and lights up the steps whose marks went
 * because they were put right. A mark in math the check passed over this
 * time (`unsure`, as math left half written) went because it could not be
 * checked, not because it was right: it does not light up.
 */
function noteMarks(view: EditorView, all: readonly Diagnostic[], unsure: readonly { from: number; to: number }[] = []): void {
  // Hints, as of a likely definition, go for other reasons than a step put right.
  const marks = all.filter((mark) => mark.severity === 'error' || mark.severity === 'warning')
  const overlaps = (a: { from: number; to: number }, b: { from: number; to: number }): boolean => a.from <= b.to && b.from <= a.to
  const fixed = view.state
    .field(watched, false)
    ?.filter((mark) => mark.touched && !marks.some((other) => overlaps(other, mark)) && !unsure.some((other) => overlaps(other, mark)))
  const before = view.state.field(watched, false) ?? []
  const same =
    before.length === marks.length && before.every((mark, index) => !mark.touched && mark.from === marks[index].from && mark.to === marks[index].to)
  // Nothing new to remember and nothing to light up: no transaction, which would only disturb the editor.
  if (same && (fixed ?? []).length === 0) return
  view.dispatch({
    effects: [watchMarks.of(marks.map(({ from, to }) => ({ from, to }))), ...(fixed ?? []).map(({ from, to }) => flashRange.of({ from, to }))]
  })
}

/** The step and unit marks for notes, as `options()` says. */
export function stepCheck(options: () => StepCheckOptions): Extension {
  return [watched, stepLinter(options)]
}

function stepLinter(options: () => StepCheckOptions): Extension {
  let last: Checked | null = null
  return linter(
    async (view) => {
      const { steps, units, scope } = options()
      if (!steps && !units) return []
      const doc = view.state.doc
      const items = scoped(mathItems(view.state), scope)
      // Units are quick to check: they are checked every time.
      const unitMarks = units ? checkUnits(items).map(unitDiagnosticOf) : []
      if (!steps) {
        if (view.state.doc === doc) noteMarks(view, unitMarks)
        return unitMarks
      }
      // The user's own commands change what math reads as.
      const key = `${macrosVersion()}\u0001${keyOf(items)}`
      let findings: Finding[]
      let skipped: Skipped[] = []
      if (last && last.key === key) {
        findings = moved(last, last.findings, items)
        skipped = moved(last, last.skipped, items)
      } else {
        if (cache.size > CACHE_LIMIT || cacheMacros !== macrosVersion()) cache.clear()
        cacheMacros = macrosVersion()
        findings = checkMath(items, cache, skipped)
      }
      last = { key, items, findings, skipped }
      // A step that was passed over says why, where no mark says more.
      const marked = (from: number, to: number): boolean => findings.some((finding) => finding.from < to && from < finding.to)
      const notes = skipped.filter((note) => !marked(note.from, note.to)).map(skippedDiagnosticOf)
      const marks = [...(await confirmed(findings, items)).map(diagnosticOf), ...unitMarks]
      // A check of text that has changed since is thrown away, by the linter too.
      // The whole of a piece of math with a part passed over is unsure.
      const unsure = skipped.map((note) => {
        const item = items.find((each) => each.from <= note.from && note.to <= each.from + each.latex.length)
        return item ? { from: item.from, to: item.from + item.latex.length } : note
      })
      if (view.state.doc === doc) noteMarks(view, marks, unsure)
      return [...marks, ...notes]
    },
    {
      delay: 600,
      // forceLinting does nothing unless a check is due: changed commands make one due.
      needsRefresh: (update) => update.transactions.some((transaction) => transaction.effects.some((effect) => effect.is(macrosChanged)))
    }
  )
}
