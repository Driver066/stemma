import { forEachDiagnostic } from '@codemirror/lint'
import type { EditorState } from '@codemirror/state'
import { withoutRepeats } from '../../../shared/problems'
import type { Problem } from '../../../shared/problems'

/** The marks in `state` as problems of the file at `path`. Exported for tests. */
export function problemsIn(state: EditorState, path: string): Problem[] {
  const found: Problem[] = []
  const doc = state.doc
  forEachDiagnostic(state, (diagnostic, from, to) => {
    const start = Math.min(Math.max(from, 0), doc.length)
    const line = doc.lineAt(start)
    found.push({
      path,
      from: start,
      to: Math.max(start, Math.min(to, doc.length)),
      line: line.number,
      column: start - line.from,
      length: Math.max(0, Math.min(to, line.to) - start),
      severity: diagnostic.severity,
      message: diagnostic.message,
      source: diagnostic.source?.trim() || null
    })
  })
  return withoutRepeats(found)
}

