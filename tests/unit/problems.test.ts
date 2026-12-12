import { describe, expect, it } from 'vitest'
import { setDiagnostics } from '@codemirror/lint'
import { EditorState } from '@codemirror/state'
import {
  countProblems,
  groupProblems,
  problemSources,
  sortProblems,
  warnsBeforeExport,
  withoutRepeats
} from '../../src/shared/problems'
import type { Problem, ProblemSeverity } from '../../src/shared/problems'
import { problemsIn } from '../../src/renderer/src/problems/read'

function problem(path: string, from: number, severity: ProblemSeverity, source: string | null = 'Step check', message = 'wrong'): Problem {
  return { path, from, to: from + 1, line: 1, column: from, length: 1, severity, message, source }
}

describe('reading the marks of an editor', () => {
  it('gives each mark with its line, column and length on the line', () => {
    const doc = 'first line\n$a = b$ and $c$\nlast'
    let state = EditorState.create({ doc })
    const from = doc.indexOf('a = b')
    state = state.update(
      setDiagnostics(state, [
        { from, to: from + 5, severity: 'error', message: 'Not equal', source: 'Step check' },
        { from: doc.indexOf('c$'), to: doc.length, severity: 'warning', message: 'Across lines' },
        { from: 0, to: 5, severity: 'info', message: 'Skipped', source: '  ' }
      ])
    ).state
    const found = sortProblems(problemsIn(state, 'notes/a.md'))
    expect(found.map(({ line, column, length, severity, source }) => ({ line, column, length, severity, source }))).toEqual([
      { line: 1, column: 0, length: 5, severity: 'info', source: null },
      { line: 2, column: 1, length: 5, severity: 'error', source: 'Step check' },
      // A mark that goes on past its line counts its length to the line's end.
      { line: 2, column: 13, length: 2, severity: 'warning', source: null }
    ])
    expect(found.every((each) => each.path === 'notes/a.md')).toBe(true)
  })

  it('has nothing for an editor without marks', () => {
    expect(problemsIn(EditorState.create({ doc: 'x' }), 'a.md')).toEqual([])
  })
})

describe('counting and sorting problems', () => {
  const list = [problem('a.md', 9, 'warning'), problem('a.md', 2, 'hint'), problem('a.md', 2, 'error'), problem('a.md', 5, 'info')]

  it('counts errors and warnings, and hints and notes apart', () => {
    expect(countProblems(list)).toEqual({ errors: 1, warnings: 1, notes: 2 })
  })

  it('sorts by place, the worse first at one place', () => {
    expect(sortProblems(list).map(({ from, severity }) => `${from}${severity}`)).toEqual(['2error', '2hint', '5info', '9warning'])
  })

  it('lists one mark found twice once', () => {
    expect(withoutRepeats([problem('a.md', 1, 'error'), problem('a.md', 1, 'error'), problem('a.md', 1, 'error', 'Unit check')])).toHaveLength(2)
  })
})

describe('grouping problems by file', () => {
  const byPath = new Map<string, Problem[]>([
    ['b.md', [problem('b.md', 3, 'error')]],
    ['a.py', [problem('a.py', 1, 'warning', 'Pyright')]],
    ['c.md', [problem('c.md', 1, 'info')]],
    ['active.md', [problem('active.md', 4, 'warning'), problem('active.md', 1, 'error')]]
  ])

  it('puts the file in front first, then the others by path, and leaves out notes', () => {
    const groups = groupProblems(byPath, 'active.md', false)
    expect(groups.map(({ path }) => path)).toEqual(['active.md', 'a.py', 'b.md'])
    expect(groups[0].problems.map(({ from }) => from)).toEqual([1, 4])
  })

  it('lists the notes when asked', () => {
    expect(groupProblems(byPath, null, true).map(({ path }) => path)).toEqual(['a.py', 'active.md', 'b.md', 'c.md'])
  })
})

describe('warning before a PDF export', () => {
  it('warns for errors or warnings, not for hints and notes', () => {
    expect(warnsBeforeExport([problem('a.md', 1, 'info'), problem('a.md', 2, 'hint')])).toBe(false)
    expect(warnsBeforeExport([problem('a.md', 1, 'warning')])).toBe(true)
    expect(warnsBeforeExport([problem('a.md', 1, 'error')])).toBe(true)
  })

  it('names the checks that found them, the one that found most first', () => {
    const list = [
      problem('a.md', 1, 'error', 'Unit check'),
      problem('a.md', 2, 'error', 'Step check'),
      problem('a.md', 3, 'warning', 'Step check'),
      problem('a.md', 4, 'info', 'Chemistry check'),
      problem('a.md', 5, 'error', null)
    ]
    expect(problemSources(list)).toEqual(['Step check', 'Unit check'])
  })
})
