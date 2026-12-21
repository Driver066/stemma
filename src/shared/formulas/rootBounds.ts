import { splitMath } from '../check/structure'
import { evaluate } from './evaluate'
import { parseRelation, symbolsIn } from './expression'
import type { Expr } from './expression'

/** Preserve the actual bound (not just a floating point value of e.g. π) for SymPy. */
export type RootBound =
  | { name: string; op: 'or'; alternatives: RootBound[][] }
  | { name: string; op: 'integer' | 'real' }
  | { name: string; op: '<' | '<=' | '>' | '>=' | '!='; endpoint: Expr; value: number }

function side(text: string): Expr | null {
  try {
    const parsed = parseRelation(text)
    return parsed.sides.length === 1 && !parsed.relations.length ? parsed.sides[0] : null
  } catch {
    return null
  }
}

/** Collect *all* constraints. An open endpoint still excludes a root when another bound includes it. */
export function rootBounds(formulas: readonly string[]): RootBound[] {
  const bounds: RootBound[] = []
  const add = (name: string, op: Extract<RootBound, { endpoint: Expr }>['op'], endpoint: Expr | null) => {
    if (!endpoint || symbolsIn(endpoint).length) return
    try {
      const value = evaluate(endpoint, new Map())
      if (Number.isFinite(value)) bounds.push({ name, op, endpoint, value })
    } catch {
      // No numeric endpoint to compare with.
    }
  }
  for (const formula of formulas) {
    if (!/[<>≤≥≠]|!=|\\(?:le|ge|ne|in)/.test(formula)) continue
    const latex = formula.replace(/≤|<=/g, '\\le ').replace(/≥|>=/g, '\\ge ').replace(/≠|!=/g, '\\ne ')
    // Alternatives cannot be intersected. Only combine branches that each
    // describe a complete range for the same symbol. Leave other disjunctions
    // out entirely, including mixed-variable and partially understood ones.
    const alternatives = latex.split(/\\(?:(?:text|textrm|mathrm|mbox)\s*\{\s*(?:or|或|或者)\s*\}|lor\b|vee\b)|[∨或]/i)
    if (alternatives.length > 1) {
      const groups = alternatives.map((part) => {
        const clauses = splitMath(part).statements
        if (clauses.length !== 1 || !clauses[0].relations.length) return []
        const rules = rootBounds([part])
        return rules.length >= clauses[0].relations.length ? rules : []
      })
      const name = groups[0][0]?.name
      if (name && groups.every((group) => group.length && group.every((rule) => rule.name === name))) {
        bounds.push({ name, op: 'or', alternatives: groups })
      }
      continue
    }
    // A shared condition, as m, M > 0. Expand only an unbroken list of names.
    const shared = /^([^<>!=()]+)([<>]|\\(?:leq?|geq?|in|neq?)\b)(.+)$/.exec(latex)
    if (shared && shared[1].includes(',')) {
      const names = shared[1].split(',')
      if (names.every((name) => side(name.trim())?.kind === 'symbol')) {
        bounds.push(...rootBounds(names.map((name) => name + shared[2] + shared[3])))
        continue
      }
    }
    for (const statement of splitMath(latex).statements) {
      const { sides, relations } = statement
      if (statement.continues || relations.length < 1 || relations.length > 2 || sides.length !== relations.length + 1) continue
      for (const [index, relation] of relations.entries()) {
        const left = side(sides[index].text)
        const right = side(sides[index + 1].text)
        if (relation === '?' && left?.kind === 'symbol') {
          const { from, to } = statement.relationRanges[index]
          const operator = latex.slice(from, to)
          if (/^\\neq?$/.test(operator)) add(left.name, '!=', right)
          if (operator !== '\\in') continue
          const set = sides[index + 1].text.replace(/\\(?:left|right)|\s/g, '')
          const interval = /^([[(])(.+),(.+)([)\]])$/.exec(set)
          if (interval) {
            add(left.name, interval[1] === '[' ? '>=' : '>', side(interval[2]))
            add(left.name, interval[4] === ']' ? '<=' : '<', side(interval[3]))
          } else if (/^\\mathbb\{?Z\}?$/.test(set)) bounds.push({ name: left.name, op: 'integer' })
          else if (/^\\mathbb\{?R\}?$/.test(set)) bounds.push({ name: left.name, op: 'real' })
          continue
        }
        if (relation !== '<' && relation !== '>' && relation !== '\\le' && relation !== '\\ge') continue
        const op = relation === '\\le' ? '<=' : relation === '\\ge' ? '>=' : relation
        if (left?.kind === 'symbol') add(left.name, op, right)
        if (right?.kind === 'symbol') add(right.name, ({ '<': '>', '<=': '>=', '>': '<', '>=': '<=' } as const)[op], left)
      }
    }
  }
  return bounds
}

export function acceptsRoot(bound: RootBound, x: number): boolean {
  const close = (y: number) => Math.abs(x - y) <= 32 * Number.EPSILON * Math.max(Math.abs(x), Math.abs(y))
  switch (bound.op) {
    case 'or': return bound.alternatives.some((group) => group.every((test) => acceptsRoot(test, x)))
    case 'integer': return close(Math.round(x))
    case 'real': return Number.isFinite(x)
    case '!=': return !close(bound.value)
    case '>': return x > bound.value && !close(bound.value)
    case '<': return x < bound.value && !close(bound.value)
    case '>=': return x >= bound.value || close(bound.value)
    case '<=': return x <= bound.value || close(bound.value)
  }
}

/**
 * When the user ends an equation with its domain, the command at the end still
 * solves the equation. Keep assignments followed by tests (a=2, a>1), unrelated
 * comparisons and implications as separate statements.
 */
export function beforeRootBounds(source: string): string {
  if (!source.includes('=') || !/[,;]|\\q?quad/.test(source)) return source
  const { statements, links } = splitMath(source)
  const index = statements.findLastIndex((item) => item.relations.includes('='))
  const equation = statements[index]
  if (!equation || index === statements.length - 1 || equation.sides.length !== 2 || equation.relations.length !== 1) return source
  const left = side(equation.sides[0].text)
  const right = side(equation.sides[1].text)
  if (!left || !right || left.kind === 'symbol') return source
  const names = new Set([...symbolsIn(left), ...symbolsIn(right)])
  for (let i = index + 1; i < statements.length; i++) {
    const { sides, relations } = statements[i]
    if (links[i - 1] !== 'none' || sides.length !== relations.length + 1 || sides.length < 2) return source
    const rules = rootBounds([source.slice(sides[0].from, sides.at(-1)!.to)])
    if (!rules.length || rules.some((rule) => !names.has(rule.name))) return source
  }
  return source.slice(0, equation.sides[1].to)
}
