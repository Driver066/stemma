import type { MathItem } from '../check/steps'
import { balance, chemGroups, imbalance, isEquation, parseReaction, withCounts } from './reaction'
import type { Imbalance } from './reaction'

/**
 * Finds the reactions in a note's math that do not keep their atoms or
 * their charge. A reaction it cannot read for certain, one with more than
 * one arrow, or an organic step with reagents over the arrow, it leaves
 * alone: better to miss one than to mark one that is right.
 */

export interface ChemFinding {
  /** Where the `\ce{}`'s contents are in the note. */
  from: number
  to: number
  imbalance: Imbalance
  /** The contents with the counts that balance it; null when there is no single way to. */
  balanced: string | null
}

/** The findings for one `\ce{}`'s contents, with offsets into them. */
export function checkReaction(text: string): { imbalance: Imbalance; balanced: string | null } | null {
  const reaction = parseReaction(text)
  if (!reaction || reaction.arrows.length !== 1) return null
  const [left, right] = reaction.sides
  if (!isEquation(left, right, reaction.arrows[0])) return null
  const found = imbalance(left, right)
  if (!found) return null
  const counts = balance(left, right)
  return { imbalance: found, balanced: counts ? withCounts(text, [...left, ...right], counts) : null }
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
