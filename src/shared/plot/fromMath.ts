import { splitMath } from '../check/structure'
import { symbolLatex } from '../symbolic'
import { plotComparisons, readPlot } from './read'

/**
 * The lines of a ```plot block that draws a formula of the note: each
 * equation as its first side equal to its last, an expression as y = it,
 * a range such as 0 \le x \le 5 as it is, and a slider for each symbol that
 * has no value, here or in `known`, the values the note gave earlier. Null
 * when there is nothing in it to draw.
 */
export function plotSourceFromMath(math: string, known: ReadonlyMap<string, number> = new Map()): string | null {
  const lines: string[] = []
  const source = plotComparisons(math)
  let lastEnd = -1
  for (const statement of splitMath(source).statements) {
    if (statement.continues) continue
    const sides = statement.sides.map((side) => side.text.trim()).filter((side) => side !== '')
    if (sides.length === 0) continue
    const { relations } = statement
    // A comma joins simultaneous inequalities or attaches a restriction to
    // a curve. A line break starts a new plot or sets the viewport.
    const separator = source.slice(lastEnd, statement.sides[0].from)
    const addCondition = (condition: string): void => {
      if (lines.length && /^\s*[,，](?:\s|\\q?quad|\\[,;! ])*$/.test(separator)) lines[lines.length - 1] += `, ${condition}`
      else lines.push(condition)
    }
    lastEnd = statement.sides.at(-1)!.to
    if (relations.length === 0) {
      if (sides.length === 1) lines.push(`y = ${sides[0]}`)
    } else if (relations.every((relation) => relation === '=' || relation === ':=' || relation === '\\approx')) {
      lines.push(`${sides[0]} = ${sides[sides.length - 1]}`)
    } else if (relations.every((relation) => ['<', '>', '\\le', '\\ge'].includes(relation)) && sides.length === relations.length + 1) {
      addCondition(relations.reduce((line, relation, i) => `${line} ${relation} ${sides[i + 1]}`, sides[0]))
    } else if (relations.length === 1 && relations[0] === '?' && sides.length === 2 && /^[[(]/.test(sides[1])) {
      // The generic structure reader groups membership with other unchecked relations.
      const relation = statement.relationRanges[0]
      if (source.slice(relation.from, relation.to) === '\\in') addCondition(`${sides[0]} \\in ${sides[1]}`)
    }
  }
  if (lines.length === 0) return null
  let spec = readPlot(lines.join('\n'), known)
  const missing: string[] = []
  for (const { problem } of spec.problems) {
    if (problem.kind === 'unknown') for (const symbol of problem.symbols) if (!missing.includes(symbol)) missing.push(symbol)
  }
  if (missing.length > 0) {
    lines.push(...missing.map((symbol) => `${symbolLatex(symbol)} = 1`))
    spec = readPlot(lines.join('\n'), known)
  }
  if (spec.items.length === 0 && spec.solids.length === 0) return null
  // Time starts at 0.
  if (spec.items.some((item) => item.kind === 'graph' && item.variable === 't') && !spec.ranges.has('t')) lines.push('t \\in [0, 10]')
  // Lines that cannot be drawn are left out.
  const bad = new Set(spec.problems.map((problem) => problem.line))
  return lines.filter((_, index) => !bad.has(index)).join('\n')
}
