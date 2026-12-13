import { EditorState } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import type { Problem } from '../../../shared/problems'
import type { Settings } from '../../../shared/settings'
import { languageSupport } from '../editor/languages'
import { spellDiagnostic } from '../editor/spellCheck'
import { findSpelling, spellEnabled } from './check'

/**
 * The spelling and grammar of a notebook, for the problems panel: its
 * text cells, and the comments of its code cells. A notebook's cells each
 * have their own editor, made only while the cell is edited, so the
 * cells' text is checked here rather than read from the editors' marks.
 */

export interface CellText {
  type: string
  source: string
}

let languages: Promise<{ markdown: Extension; python: Extension }> | null = null

function loadLanguages(): Promise<{ markdown: Extension; python: Extension }> {
  languages ??= Promise.all([languageSupport('markdown'), languageSupport('python')]).then(([markdown, python]) => ({ markdown, python }))
  return languages
}

/** What the check finds in each cell, as problems in that cell. */
export async function notebookSpelling(cells: readonly CellText[], settings: Settings): Promise<Problem[]> {
  if (!spellEnabled('note', settings) && !spellEnabled('python', settings)) return []
  const { markdown, python } = await loadLanguages()
  const problems: Problem[] = []
  for (const [index, cell] of cells.entries()) {
    const target = cell.type === 'markdown' ? 'note' : cell.type === 'code' ? 'python' : null
    if (target === null || !cell.source.trim() || !spellEnabled(target, settings)) continue
    const state = EditorState.create({ doc: cell.source, extensions: target === 'note' ? markdown : python })
    for (const finding of await findSpelling(state, target, settings)) {
      const diagnostic = spellDiagnostic(finding)
      const line = state.doc.lineAt(finding.from)
      problems.push({
        path: '',
        from: finding.from,
        to: finding.to,
        line: line.number,
        column: finding.from - line.from,
        length: Math.max(0, Math.min(finding.to, line.to) - finding.from),
        severity: diagnostic.severity,
        message: diagnostic.message,
        source: diagnostic.source ?? null,
        cell: index
      })
    }
  }
  return problems
}
