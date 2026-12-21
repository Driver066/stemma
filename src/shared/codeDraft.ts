import { nativeLanguage } from './nativeKernel'
import { javaSnippet } from './javaSnippet'
import { emptyNotebook, JSHELL_SPEC, newCell, serializeNotebook, withKernel } from './notebook'
import type { NotebookCell } from './notebook'
import type { RunLanguage } from './run'

/**
 * The scratchpad's code draft: Python or Java cells share a kernel, as in
 * a notebook, or one piece of Python, Java, C or C++ run as a program. Both are
 * kept; the one showing is what is saved as a file.
 */

export type CodeDraftMode = 'notebook' | 'code'

export interface CodeDraftState {
  mode: CodeDraftMode
  notebookLanguage?: RunLanguage
  nativeSpec?: typeof JSHELL_SPEC
  /** The language of the piece of code. */
  language: RunLanguage
  code: string
  cells: NotebookCell[]
}

export const CODE_EXTENSIONS: Record<RunLanguage, string> = { java: 'java', python: 'py', cpp: 'cpp', c: 'c' }

export function emptyCodeDraft(mode: CodeDraftMode = 'notebook', language: RunLanguage = 'python'): CodeDraftState {
  return { mode, language, code: '', cells: [newCell('code')] }
}

export function codeDraftIsEmpty(state: CodeDraftState): boolean {
  return state.code.trim() === '' && state.cells.every((cell) => cell.source.trim() === '' && cell.outputs.length === 0)
}

/** What was kept, as far as it can be read: anything else starts empty. */
export function parseCodeDraft(text: string): CodeDraftState {
  const raw = JSON.parse(text) as Partial<CodeDraftState>
  const state = emptyCodeDraft(raw.mode === 'code' ? 'code' : 'notebook', raw.language === 'java' || raw.language === 'cpp' || raw.language === 'c' ? raw.language : 'python')
  if (raw.notebookLanguage === 'java') state.notebookLanguage = 'java'
  const spec = raw.nativeSpec
  if (spec && typeof spec.name === 'string' && typeof spec.display === 'string' && typeof spec.language === 'string') {
    const language = nativeLanguage(spec.language, spec.name)
    if (language) {
      state.nativeSpec = { name: spec.name, display: spec.display, language: spec.language }
      state.notebookLanguage = language
    }
  }
  if (typeof raw.code === 'string') state.code = raw.code
  if (Array.isArray(raw.cells)) {
    const cells = raw.cells.filter(
      (cell): cell is NotebookCell => typeof cell === 'object' && cell !== null && typeof cell.id === 'string' && typeof cell.source === 'string'
    )
    state.cells = cells.length > 0 ? cells.map((cell) => ({ ...newCell('code'), ...cell, cell_type: 'code', outputs: Array.isArray(cell.outputs) ? cell.outputs : [] })) : state.cells
  }
  return state
}

/** The draft as a file: the cells as a notebook, or the code as a file of its language. */
export function codeDraftFile(state: CodeDraftState, names: { notebook: string; code: string }): { name: string; content: string } {
  const cellsEmpty = state.cells.every((cell) => cell.source.trim() === '' && cell.outputs.length === 0)
  // The side showing, unless only the other has something.
  const notebook = state.mode === 'notebook' ? !cellsEmpty || state.code.trim() === '' : cellsEmpty === false && state.code.trim() === ''
  if (notebook) {
    const spec = state.notebookLanguage === 'java' ? JSHELL_SPEC : state.nativeSpec
    const file = spec ? withKernel(emptyNotebook(), spec) : emptyNotebook()
    return { name: `${names.notebook}.ipynb`, content: serializeNotebook({ ...file, cells: state.cells }) }
  }
  if (state.language === 'java') {
    const unit = javaSnippet(state.code.trimEnd(), 1, [], true)
    const body = unit.origins.indexOf(null) + 2
    const content = unit.text.split('\n').map((line, i) => unit.wrapped && unit.origins[i] && line && i >= body ? '        ' + line : line).join('\n')
    return { name: unit.file, content: content + '\n' }
  }
  return { name: `${names.code}.${CODE_EXTENSIONS[state.language]}`, content: state.code.endsWith('\n') ? state.code : `${state.code}\n` }
}

