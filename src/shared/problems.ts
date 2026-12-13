/**
 * The problems panel's view of what the checks find wrong in open files:
 * the step check, the unit check, the chemistry check, the spelling and
 * grammar check, a language server's diagnostics for code, and a LaTeX
 * build's errors. Each check
 * marks its findings in its editor; these are those marks, read out with
 * where they are, to list, count and sort.
 */

export type ProblemSeverity = 'error' | 'warning' | 'info' | 'hint'

export interface Problem {
  /** Workspace-relative path of the file. */
  path: string
  /** Where the mark is in the text, as offsets. */
  from: number
  to: number
  /** The line it starts on, counted from 1, and the column in it, counted from 0. */
  line: number
  column: number
  /** How long it is on its first line. */
  length: number
  severity: ProblemSeverity
  message: string
  /** The check that found it, such as "Step check" or "Pyright"; null when unnamed. */
  source: string | null
  /** In a notebook, the cell it is in, counted from 0; `line` and `column` are then in that cell. */
  cell?: number
}

export interface ProblemCount {
  errors: number
  warnings: number
  /** Hints and notes, such as why a step was not checked: listed only when asked for. */
  notes: number
}

/** Hints and notes are not problems to fix: they are left out of counts and the list unless asked for. */
export function isNote(severity: ProblemSeverity): boolean {
  return severity === 'info' || severity === 'hint'
}

const RANK: Record<ProblemSeverity, number> = { error: 0, warning: 1, info: 2, hint: 3 }

export function countProblems(problems: readonly Problem[]): ProblemCount {
  const count: ProblemCount = { errors: 0, warnings: 0, notes: 0 }
  for (const problem of problems) {
    if (problem.severity === 'error') count.errors++
    else if (problem.severity === 'warning') count.warnings++
    else count.notes++
  }
  return count
}

/** In the order of the text; at one place, the worse first. */
export function sortProblems(problems: readonly Problem[]): Problem[] {
  return [...problems].sort((a, b) => (a.cell ?? 0) - (b.cell ?? 0) || a.from - b.from || RANK[a.severity] - RANK[b.severity] || a.to - b.to)
}

/** The same mark found twice, as when two checks share a linter, is listed once. */
export function withoutRepeats(problems: readonly Problem[]): Problem[] {
  const seen = new Set<string>()
  return problems.filter((problem) => {
    const key = `${problem.cell ?? ''}\u0001${problem.from}\u0001${problem.to}\u0001${problem.severity}\u0001${problem.source ?? ''}\u0001${problem.message}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export interface ProblemGroup {
  path: string
  problems: Problem[]
}

/**
 * The problems by file, each file's sorted, without the notes unless
 * `notes`: the file `first` comes first, then the others by path. Files
 * left with nothing are left out.
 */
export function groupProblems(byPath: ReadonlyMap<string, readonly Problem[]>, first: string | null, notes: boolean): ProblemGroup[] {
  const groups: ProblemGroup[] = []
  for (const [path, all] of byPath) {
    const problems = sortProblems(notes ? all : all.filter((problem) => !isNote(problem.severity)))
    if (problems.length > 0) groups.push({ path, problems })
  }
  return groups.sort((a, b) => (a.path === first ? -1 : b.path === first ? 1 : a.path.localeCompare(b.path)))
}

/** The checks that found the errors and warnings, the one that found most first. */
export function problemSources(problems: readonly Problem[]): string[] {
  const counts = new Map<string, number>()
  for (const problem of problems) {
    if (isNote(problem.severity) || problem.source === null) continue
    counts.set(problem.source, (counts.get(problem.source) ?? 0) + 1)
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([source]) => source)
}

/**
 * Whether exporting a note with these problems should warn first: when
 * any check found an error or a warning in it.
 */
export function warnsBeforeExport(problems: readonly Problem[]): boolean {
  const { errors, warnings } = countProblems(problems)
  return errors + warnings > 0
}
