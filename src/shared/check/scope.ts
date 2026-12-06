import type { MathItem } from './steps'

/**
 * Which values written earlier in a note a formula can use: those of its
 * own section, or those of the whole note before it. Working out the math
 * at the cursor, the step check, the unit check and the positive symbols of
 * symbolic math all take them by the same rule.
 *
 * - `section`: what is written earlier under the same heading, and under the
 *   headings above it before its own began, as `# HW 13` above
 *   `## Problem 2`; what is written before the first heading counts
 *   everywhere.
 * - `file`: everything earlier in the note.
 */
export const VALUE_SCOPES = ['section', 'file'] as const
export type ValueScope = (typeof VALUE_SCOPES)[number]

/** `items` as `scope` reads them: with `file`, the whole note is one section. */
export function scoped(items: readonly MathItem[], scope: ValueScope): MathItem[] {
  if (scope === 'section') return [...items]
  return items.map((item) => {
    const { outer: _outer, ...rest } = item
    return { ...rest, section: 0 }
  })
}

/** Where a place in a note is: its section, and the sections around it, as `MathItem` has them. */
export interface Place {
  section: number
  outer?: readonly number[]
}

/**
 * The math before `pos` that a formula there can use: of its section, and
 * of the sections around it, as `checkMath` carries what they know into it.
 * The place is that of the last math at or before `pos`, unless `place`
 * says where `pos` is, as for a plot block between formulas.
 */
export function visibleBefore(items: readonly MathItem[], pos: number, place?: Place): MathItem[] {
  const at = place ?? items.findLast((item) => item.from <= pos)
  if (!at) return []
  const end = place ? pos : (at as MathItem).from
  const sections = new Set([at.section, ...(at.outer ?? [0])])
  return items.filter((item) => item.from < end && sections.has(item.section))
}
