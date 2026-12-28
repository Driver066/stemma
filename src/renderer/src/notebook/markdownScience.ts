import { ensureSyntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { showPanel } from '@codemirror/view'
import type { EditorView } from '@codemirror/view'
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { ValueScope } from '../../../shared/check/scope'
import { labelsIn, planEquations } from '../../../shared/equations'
import type { NotebookCell } from '../../../shared/notebook'
import { displayFormulas, equationField, notebookEquations } from '../editor/equationNumbers'
import { languageSupport } from '../editor/languages'
import { macrosChanged } from '../editor/noteMath'
import { plotBlocks } from '../editor/plotPreview'
import { t } from '../i18n'
import { valuesInOrder } from '../print/plotValues'
import type { RenderContext } from '../print/renderNote'
import { useSettings } from '../settings'

interface CellMath {
  scope: ValueScope
  formulas: { tex: string; from: number; line: number }[]
  plots: ReturnType<typeof plotBlocks>
}

// Reordering cells or receiving more kernel output does not change a Markdown
// cell's syntax. Cache the small pieces needed for numbering, not its editor.
const parsed = new WeakMap<NotebookCell, CellMath>()

function readCell(cell: NotebookCell, language: Extension, scope: ValueScope): CellMath {
  const cached = parsed.get(cell)
  if (cached?.scope === scope) return cached
  const result: CellMath = { scope, formulas: [], plots: [] }
  const plots = /(?:`{3,}|~{3,})\s*plot/i.test(cell.source)
  if (plots || cell.source.includes('$$')) {
    const source = EditorState.create({ doc: cell.source, extensions: language })
    ensureSyntaxTree(source, source.doc.length, 500)
    const state = source.update({}).state
    result.formulas = displayFormulas(state).map((formula) => ({ ...formula, line: state.doc.lineAt(formula.from).number }))
    if (plots) result.plots = plotBlocks(state, scope)
  }
  parsed.set(cell, result)
  return result
}

/** Parse cells separately so an unfinished fence never swallows the next
 * cell. Only display equations share a scope, never plot inputs or code. */
function notebookMath(cells: readonly NotebookCell[], language: Extension | null, scope: ValueScope) {
  const positions = new Map<string, { from: number; to: number; plots: CellMath['plots']; repeated: Set<string> }>()
  const targets = new Map<string, { id: string; line: number }>()
  const formulas: CellMath['formulas'] = []
  const groups: [string, string[]][] = []
  for (const cell of cells) {
    if (cell.cell_type !== 'markdown' || !language) continue
    const math = readCell(cell, language, scope)
    const from = formulas.length
    const repeated = new Set<string>()
    if (math.formulas.length) groups.push([cell.id, math.formulas.map(({ tex }) => tex)])
    for (const formula of math.formulas) {
      formulas.push(formula)
      for (const label of labelsIn(formula.tex)) {
        if (targets.has(label)) repeated.add(label)
        else targets.set(label, { id: cell.id, line: formula.line })
      }
    }
    positions.set(cell.id, { from, to: formulas.length, plots: math.plots, repeated })
  }
  // A new output, an edit to prose or even a new line before a formula can
  // change the cell array without changing the numbering in any other cell.
  return { positions, targets, formulas, key: JSON.stringify(groups) }
}

type Reveal = (id: string, line: number) => void

export function useNotebookScience(cells: readonly NotebookCell[], views: ReadonlyMap<string, EditorView>, reveal: Reveal) {
  const { valueScope, equationNumbers, mathMacros } = useSettings()
  const [language, setLanguage] = useState<Extension | null>(null)
  const [revision, refresh] = useReducer((n: number) => n + 1, 0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    void languageSupport('markdown').then((loaded) => setLanguage(loaded))
    return () => clearTimeout(timer.current)
  }, [])
  const math = useMemo(() => notebookMath(cells, language, valueScope), [cells, language, valueScope, revision])
  const plan = useMemo(() => planEquations(math.formulas.map(({ tex }) => tex), equationNumbers), [math.key, equationNumbers])
  const current = useRef({ math, reveal })
  current.current = { math, reveal }

  const context = useCallback((id: string): Partial<RenderContext> => {
    const place = current.current.math.positions.get(id)
    return {
      interactiveCell: true,
      previewLinks: true,
      ...(place && {
        equationLabels: plan.labels,
        equationDisplay: plan.display.slice(place.from, place.to),
        repeatedLabels: place.repeated,
        plotValues: place.plots.length ? valuesInOrder(place.plots) : undefined
      })
    }
  }, [plan, language, valueScope, mathMacros])

  const follow = useCallback((label: string): boolean => {
    const target = current.current.math.targets.get(label)
    if (!target) return false
    current.current.reveal(target.id, target.line)
    return true
  }, [])

  // The editor supplies its own formulas synchronously, including the very
  // latest keystroke. All it needs from us is what comes before and after.
  const extensions = useRef(new Map<string, Extension>()).current
  const editor = useCallback((id: string): Extension => {
    let extension = extensions.get(id)
    if (!extension) {
      const context = notebookEquations.of({
        follow,
        around() {
          const { positions, formulas } = current.current.math
          const place = positions.get(id)
          return place
            ? { before: formulas.slice(0, place.from), after: formulas.slice(place.to) }
            : { before: [], after: [] }
        }
      })
      // The source of a typeset formula is hidden, including any lint marks.
      // Keep the same warning visible below the cell while editing it.
      const warnings = showPanel.from(equationField, () => {
        const repeated = current.current.math.positions.get(id)?.repeated
        if (!repeated?.size) return null
        return () => {
          const dom = document.createElement('div')
          dom.className = 'nb-science-warning'
          dom.textContent = Array.from(repeated, (name) => t('equations.repeated', { name })).join('\n')
          return { dom }
        }
      })
      extension = [context, equationField, warnings]
      extensions.set(id, extension)
    }
    return extension
  }, [extensions, follow])

  // Typing normally does not redraw the notebook. Notify other cells of a
  // possible change of numbering (including deleting the last formula).
  const changed = useCallback((id: string, text: string): void => {
    const place = current.current.math.positions.get(id)
    if (!text.includes('$$') && place?.from === place?.to) return
    clearTimeout(timer.current)
    timer.current = setTimeout(refresh, 120)
  }, [])

  useEffect(() => {
    for (const id of extensions.keys()) if (!math.positions.has(id)) extensions.delete(id)
  }, [extensions, math])

  useEffect(() => {
    for (const view of views.values()) {
      if (view.state.facet(notebookEquations)) view.dispatch({ effects: macrosChanged.of(null) })
    }
  }, [plan, views])
  return { context, editor, changed, follow }
}
