import { lintGutter, setDiagnostics } from '@codemirror/lint'
import type { Diagnostic } from '@codemirror/lint'
import type { Extension, Text } from '@codemirror/state'
import { ViewPlugin } from '@codemirror/view'
import type { EditorView } from '@codemirror/view'
import type { TexProblem } from '../../../shared/latex'
import { cardTooltips } from '../editor/diagnosticTooltips'
import { getBuilds, subscribeBuilds } from './builds'

/**
 * Marks the lines of a LaTeX file that the last build of its document
 * found errors or warnings in, with the message on hover and in the gutter.
 */

/** The problems of `path` as marks on its lines. Exported for tests. */
export function diagnosticsFor(problems: readonly TexProblem[], path: string, doc: Text): Diagnostic[] {
  const marks: Diagnostic[] = []
  for (const problem of problems) {
    if (problem.path !== path || problem.line === null) continue
    const line = doc.line(Math.min(Math.max(problem.line, 1), doc.lines))
    // The text of the line, without its indentation.
    const from = line.from + (line.text.length - line.text.trimStart().length)
    marks.push({ from, to: Math.max(from, line.to), severity: problem.severity, message: problem.message, source: 'LaTeX' })
  }
  return marks
}

const NONE: readonly TexProblem[] = []

/** The marks for the file that `path()` names, kept in step with the builds. */
export function texDiagnostics(path: () => string): Extension {
  const plugin = ViewPlugin.fromClass(
    class {
      stop: () => void
      shown: readonly TexProblem[] | null = null
      destroyed = false

      constructor(readonly view: EditorView) {
        this.stop = subscribeBuilds(() => queueMicrotask(() => this.refresh()))
        queueMicrotask(() => this.refresh())
      }

      refresh(): void {
        if (this.destroyed) return
        const builds = getBuilds()
        let problems: readonly TexProblem[] = NONE
        for (const build of builds.builds.values()) {
          // While a build runs, the marks of the last one stay.
          if (build.problems.some((problem) => problem.path === path())) problems = build.problems
        }
        if (problems === this.shown) return
        this.shown = problems
        this.view.dispatch(setDiagnostics(this.view.state, diagnosticsFor(problems, path(), this.view.state.doc)))
      }

      destroy(): void {
        this.destroyed = true
        this.stop()
      }
    }
  )
  return [plugin, lintGutter({ tooltipFilter: cardTooltips })]
}
