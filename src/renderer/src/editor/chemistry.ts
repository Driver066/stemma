import { syntaxTree } from '@codemirror/language'
import { forEachDiagnostic, linter } from '@codemirror/lint'
import type { Action } from '@codemirror/lint'
import type { CardDiagnostic } from './diagnosticCards'
import type { Extension } from '@codemirror/state'
import { hoverTooltip } from '@codemirror/view'
import type { EditorView, Tooltip } from '@codemirror/view'
import { checkChemistry } from '../../../shared/chemistry/check'
import type { ChemFinding } from '../../../shared/chemistry/check'
import { composition, hasEstimatedMass, massNumberText, molarMass, parseSpecies } from '../../../shared/chemistry/formula'
import type { Species } from '../../../shared/chemistry/formula'
import { chemGroups, imbalance, isEquation, parseReaction } from '../../../shared/chemistry/reaction'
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

export function massLine(species: Species): string {
  const mass = massNumberText(molarMass(species.atoms))
  return hasEstimatedMass(species.atoms) ? `≈ ${mass}` : mass
}

/** The card for one formula: its molar mass and each element's share. */
function speciesCard(species: Species): HTMLElement | null {
  // The weights of the elements are not those of a written isotope.
  if (species.isotope) return null
  const card = element('div', 'cm-chem-card')
  const head = element('div', 'cm-chem-head')
  head.append(element('span', 'cm-chem-formula', tex(`\\ce{${formulaOf(species)}}`)))
  head.append(element('span', 'cm-chem-mass', `M = ${massLine(species)} g/mol`))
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
function reactionCard(text: string, marked: boolean): HTMLElement | null {
  const reaction = parseReaction(text)
  if (!reaction || reaction.sides.flat().some((species) => species.isotope)) return null
  const card = element('div', 'cm-chem-card')
  const table = element('table', 'cm-chem-composition')
  const seen = new Set<string>()
  for (const species of reaction.sides.flat()) {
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

/** What pointing at `pos` shows, if it is in the `\ce{}` of a formula. */
function chemistryTooltip(view: EditorView, pos: number): Tooltip | null {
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
  const offset = outside ? -1 : pos - start - group.from
  const reaction = parseReaction(group.text)
  let dom: HTMLElement | null = null
  if (reaction) {
    // Pointing at one species shows it; elsewhere, the whole reaction.
    const species = reaction.sides.flat().find((each) => each.from <= offset && offset <= each.to && !each.electron)
    let marked = false
    forEachDiagnostic(view.state, (mark, from) => {
      if (from === start + group.from && (mark as CardDiagnostic).reaction) marked = true
    })
    dom = species ? speciesCard(species) : reactionCard(group.text, marked)
  } else {
    const species = parseSpecies(group.text)
    if (species && !species.electron) dom = speciesCard(species)
  }
  if (!dom) return null
  const shown = dom
  // Over typeset math the source is hidden, so the card goes where the pointer is.
  if (outside) return { pos, end: node.to, above: true, create: () => ({ dom: shown }) }
  return { pos: start + group.from, end: start + group.to, above: true, create: () => ({ dom: shown }) }
}

/** Molar masses on pointing at a formula in `\ce{}`. */
export const chemistryHover: Extension = hoverTooltip(chemistryTooltip, { hideOnChange: true })
