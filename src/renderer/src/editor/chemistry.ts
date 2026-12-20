import { syntaxTree } from '@codemirror/language'
import { forEachDiagnostic, linter } from '@codemirror/lint'
import type { Action } from '@codemirror/lint'
import type { CardDiagnostic } from './diagnosticCards'
import type { Extension } from '@codemirror/state'
import { EditorView, hoverTooltip } from '@codemirror/view'
import type { Tooltip } from '@codemirror/view'
import { checkChemistry } from '../../../shared/chemistry/check'
import type { ChemFinding } from '../../../shared/chemistry/check'
import { composition, hasEstimatedMass, massNumberText, molarMass, parseSpecies } from '../../../shared/chemistry/formula'
import type { Species } from '../../../shared/chemistry/formula'
import { chemGroups, imbalance, isEquation, parseReaction } from '../../../shared/chemistry/reaction'
import type { Reaction } from '../../../shared/chemistry/reaction'
import katex from '../katex'
import { t } from '../i18n'
import { mathItems, mathSource, STEP_MARK } from './noteMath'
import { ignoreAction } from './stepCheck'

/**
 * Chemistry in the math of a note: a reaction in `\ce{}` that does not
 * keep its atoms or charge is marked, with a fix that balances it, and
 * pointing at a formula shows its molar mass and what it is made of.
 */

function signed(charge: number): string {
  if (charge === 0) return '0'
  return charge > 0 ? `+${charge}` : `−${-charge}`
}

function amount(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(3)))
}

/** The message for an unbalanced reaction. */
export function imbalanceMessage(finding: Pick<ChemFinding, 'imbalance'>): string {
  const parts = finding.imbalance.atoms.map(({ symbol, left, right }) =>
    t('chem.atoms', { symbol, left: amount(left), right: amount(right) })
  )
  if (finding.imbalance.charge) {
    parts.push(t('chem.charge', { left: signed(finding.imbalance.charge.left), right: signed(finding.imbalance.charge.right) }))
  }
  const head = t('chem.unbalanced')
  return `${head}${head.endsWith('：') ? '' : ' '}${parts.join(t('chem.separator'))}`
}

function balanceAction(finding: ChemFinding): Action {
  return {
    name: t('chem.balance'),
    apply(view, from, to) {
      // Only the counts change, from where the reaction now starts.
      if (!finding.edits) return
      const current = mathSource(view.state.sliceDoc(from, to))
      const preview = finding.edits.reduceRight(
        (text, edit) => text.slice(0, edit.from) + edit.insert + text.slice(edit.to), current
      )
      if (preview !== finding.balanced) return
      const changes = finding.edits.map((edit) => ({ from: from + edit.from, to: from + edit.to, insert: edit.insert }))
      view.dispatch({ changes, userEvent: 'input' })
    }
  }
}

export function chemDiagnosticOf(finding: ChemFinding): CardDiagnostic {
  return {
    from: finding.from,
    to: finding.to,
    severity: 'warning',
    source: t('chem.source'),
    markClass: STEP_MARK,
    message: imbalanceMessage(finding),
    reaction: finding,
    actions: finding.edits === null ? [ignoreAction()] : [balanceAction(finding), ignoreAction()]
  }
}

/** The balance marks for notes, while `enabled()` says so. */
export function chemistryCheck(enabled: () => boolean): Extension {
  return linter((view) => (enabled() ? checkChemistry(mathItems(view.state)).map(chemDiagnosticOf) : []), { delay: 600 })
}

// ---------------------------------------------------------------------------
// Pointing at a formula
// ---------------------------------------------------------------------------

function tex(latex: string): string {
  return katex.renderToString(latex, { throwOnError: false, displayMode: false })
}

function element(tag: string, className: string, html?: string): HTMLElement {
  const node = document.createElement(tag)
  node.className = className
  if (html !== undefined) node.innerHTML = html
  return node
}

/** The formula as written, without the count in front. */
export function formulaOf(species: Species): string {
  return species.text.slice(species.coefficientTo - species.from).trim()
}

export function massLine(species: Species, showSymbol = false): string {
  const mass = massNumberText(molarMass(species.atoms))
  if (hasEstimatedMass(species.atoms)) return showSymbol ? `M ≈ ${mass}` : `≈ ${mass}`
  return showSymbol ? `M = ${mass}` : mass
}

/** The card for one formula: its molar mass and each element's share. */
function speciesCard(species: Species): HTMLElement | null {
  // The weights of the elements are not those of a written isotope.
  if (species.isotope) return null
  const card = element('div', 'cm-chem-card')
  const head = element('div', 'cm-chem-head')
  head.append(element('span', 'cm-chem-formula', tex(`\\ce{${formulaOf(species)}}`)))
  head.append(element('span', 'cm-chem-mass', `${massLine(species, true)} g/mol`))
  card.append(head)
  if (species.atoms.size > 0) {
    const table = element('table', 'cm-chem-composition')
    for (const part of composition(species.atoms)) {
      const row = document.createElement('tr')
      row.append(element('td', '', part.symbol), element('td', '', `× ${part.count}`), element('td', '', `${(part.fraction * 100).toFixed(2)}%`))
      table.append(row)
    }
    card.append(table)
  }
  return card
}

/** The card for a reaction: the molar mass of each species, and whether it is balanced. */
function reactionCard(reaction: Reaction, offset: number, marked: boolean): HTMLElement | null {
  // Pointing at one species in the source shows it; elsewhere, the whole reaction.
  const terms = reaction.sides.flat()
  const hovered = terms.find((each) => each.from <= offset && offset <= each.to && !each.electron)
  if (hovered) return speciesCard(hovered)
  if (terms.some((species) => species.isotope)) return null
  const card = element('div', 'cm-chem-card')
  const table = element('table', 'cm-chem-composition')
  const seen = new Set<string>()
  for (const species of terms) {
    if (species.electron) continue
    const formula = formulaOf(species)
    if (seen.has(formula)) continue
    seen.add(formula)
    const row = document.createElement('tr')
    row.append(element('td', '', tex(`\\ce{${formula}}`)), element('td', '', `${massLine(species)} g/mol`))
    table.append(row)
  }
  card.append(table)
  if (marked) {
    // The diagnostic already explains the imbalance. Keep the masses
    // available without pushing the proposed equation out of sight.
    const details = element('details', 'cm-chem-masses')
    const summary = document.createElement('summary')
    summary.textContent = t('chem.molarMasses')
    details.append(summary, card)
    return details
  }
  if (reaction.arrows.length === 1) {
    const [left, right] = reaction.sides
    const found = imbalance(left, right)
    const status = !found
      ? t('chem.balanced')
      : isEquation(left, right, reaction.arrows[0])
        ? imbalanceMessage({ imbalance: found })
        : t('chem.notChecked')
    const line = element('div', found ? 'cm-chem-status' : 'cm-chem-status cm-chem-ok')
    line.textContent = status
    card.append(line)
  }
  return card
}

// CodeMirror gives a diagnostic's renderer the whole marked range. Remember
// the position within it while layout reads are allowed, before rendering.
const sourcePosition = new WeakMap<Element, number>()

export function reactionDetails(view: EditorView, from: number, to: number): HTMLElement | null {
  const reaction = parseReaction(mathSource(view.state.sliceDoc(from, to)))
  if (!reaction) return null
  const source = view.contentDOM.querySelector('.' + STEP_MARK + ':hover')
  const pos = source ? sourcePosition.get(source) : undefined
  return reactionCard(reaction, pos === undefined ? -1 : pos - from, true)
}

/** An unmarked group can share the hover of a different, marked reaction
 * in the same typeset formula. Render it once, in the appropriate host. */
export function unmarkedChemistry(view: EditorView, pos: number, host: 'standalone' | 'diagnostic') {
  let node = syntaxTree(view.state).resolveInner(pos, 1)
  while (node.parent && node.name !== 'InlineMath' && node.name !== 'BlockMath') node = node.parent
  if (node.name !== 'InlineMath' && node.name !== 'BlockMath') return null
  const marks = node.getChildren('MathMark')
  if (marks.length !== 2) return null
  const start = marks[0].to
  const latex = view.state.sliceDoc(start, marks[1].from)
  const groups = chemGroups(latex).filter((each) => each.command === 'ce')
  // Over typeset math, the position is that of the whole formula: its first \ce{} is shown.
  const outside = pos <= start || pos >= marks[1].from
  const group = outside ? groups[0] : groups.find((each) => start + each.from <= pos && pos <= start + each.to)
  if (!group) return null
  // A marked group already has its masses in reactionDetails. A second
  // hover timer could show just the masses before the diagnostic was ready.
  let groupMarked = false
  let shareHover = false
  forEachDiagnostic(view.state, (mark, from, to) => {
    if (!(mark as CardDiagnostic).reaction) return
    if (from === start + group.from) groupMarked = true
    if (outside && from >= start && to <= marks[1].from) shareHover = true
  })
  if (groupMarked || shareHover !== (host === 'diagnostic')) return null
  const offset = outside ? -1 : pos - start - group.from
  const reaction = parseReaction(group.text)
  let dom: HTMLElement | null = null
  if (reaction) {
    dom = reactionCard(reaction, offset, false)
  } else {
    const species = parseSpecies(group.text)
    if (species && !species.electron) dom = speciesCard(species)
  }
  if (!dom) return null
  // Over typeset math the source is hidden, so the card goes where the pointer is.
  return outside ? { pos, end: node.to, dom } : { pos: start + group.from, end: start + group.to, dom }
}

function chemistryTooltip(view: EditorView, pos: number): Tooltip | null {
  const info = unmarkedChemistry(view, pos, 'standalone')
  if (!info) return null
  return { pos: info.pos, end: info.end, above: true, create: () => ({ dom: info.dom }) }
}

/** Molar masses on pointing at a formula in `\ce{}`. */
export const chemistryHover: Extension = [
  EditorView.domEventObservers({
    mousemove(event, view) {
      const source = event.target instanceof Element && event.target.closest('.' + STEP_MARK)
      if (!source) return
      const pos = view.posAtCoords({ x: event.clientX, y: event.clientY })
      if (pos !== null) sourcePosition.set(source, pos)
    }
  }),
  hoverTooltip(chemistryTooltip, { hideOnChange: true })
]
