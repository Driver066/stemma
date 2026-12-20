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
 * Both modes exclude the prompts and working of other exercises.
 */
export const VALUE_SCOPES = ['section', 'file'] as const
export type ValueScope = (typeof VALUE_SCOPES)[number]

/** Whole file flattens headings, keeping each exercise a child of the shared section. */
export function filePlace(place: Place): Place {
  return { section: place.exercise ?? 0 }
}

export function scoped(items: readonly MathItem[], scope: ValueScope): MathItem[] {
  if (scope === 'section') return [...items]
  return items.map((item) => {
    const { outer: _outer, ...rest } = item
    return { ...rest, ...filePlace(item) }
  })
}

/** Where a place in a note is: its section, and the sections around it, as `MathItem` has them. */
export interface Place {
  /** Heading or exercise ID, or 0 before the first heading or exercise. */
  section: number
  /** The root of this exercise, also on any subheadings in the answer. */
  exercise?: number
  /** Enclosing sections, outermost first. Defaults to section 0 alone. */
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

/** Resume a shared section after an exercise, or inherit the closest known ancestor. */
export function inherited<T>(known: ReadonlyMap<number, T>, place: Place): T | undefined {
  if (known.has(place.section)) return known.get(place.section)
  const outer = place.outer ?? [0]
  for (let i = outer.length - 1; i >= 0; i--) {
    if (known.has(outer[i])) return known.get(outer[i])
  }
  return undefined
}
