import type { MathItem } from '../check/steps'
import { balance, chemGroups, countEdits, imbalance, isEquation, parseReaction, withCounts } from './reaction'
import type { Imbalance, TextEdit } from './reaction'

/**
 * Finds the reactions in a note's math that do not keep their atoms or
 * their charge. A reaction it cannot read for certain, one with more than
 * one arrow, or an organic step with reagents over the arrow, it leaves
 * alone: better to miss one than to mark one that is right. So is a
 * nuclear reaction, written with isotopes, which does not keep its elements.
 */

export interface ChemFinding {
  /** Where the `\ce{}`'s contents are in the note. */
  from: number
  to: number
  imbalance: Imbalance
  /** The contents with the counts that balance it; null when there is no single way to. */
  balanced: string | null
  /** The changes to the counts that balance it, from the start of the contents. */
  edits: TextEdit[] | null
}

/** The findings for one `\ce{}`'s contents, with offsets into them. */
export function checkReaction(text: string): Omit<ChemFinding, 'from' | 'to'> | null {
  const reaction = parseReaction(text)
  if (!reaction || reaction.arrows.length !== 1) return null
  if (reaction.sides.flat().some((species) => species.isotope)) return null
  const [left, right] = reaction.sides
  if (!isEquation(left, right, reaction.arrows[0])) return null
  const found = imbalance(left, right)
  if (!found) return null
  const counts = balance(left, right)
  if (!counts) return { imbalance: found, balanced: null, edits: null }
  const species = [...left, ...right]
  return { imbalance: found, balanced: withCounts(text, species, counts), edits: countEdits(text, species, counts) }
}

export function checkChemistry(items: readonly MathItem[]): ChemFinding[] {
  const findings: ChemFinding[] = []
  for (const item of items) {
    if (item.ignored) continue
    for (const group of chemGroups(item.latex)) {
      if (group.command !== 'ce') continue
      const found = checkReaction(group.text)
      if (!found) continue
      findings.push({ from: item.from + group.from, to: item.from + group.to, ...found })
    }
  }
  return findings
}
