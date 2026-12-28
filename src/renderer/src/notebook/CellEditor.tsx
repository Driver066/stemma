import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { bracketMatching, indentOnInput, indentUnit } from '@codemirror/language'
import { highlightSelectionMatches } from '@codemirror/search'
import { Compartment, EditorState, Prec } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { drawSelection, EditorView, keymap, placeholder } from '@codemirror/view'
import { useEffect, useMemo, useRef } from 'react'
import type { ViewUpdate } from '@codemirror/view'
import { editMarker } from '../navigation/editMarker'
import type { RunLanguage } from '../../../shared/run'
import { editorKeymap } from '../editor/editorKeymap'
import type { CellType } from '../../../shared/notebook'
import type { FocusUnit } from '../../../shared/settings'
import { cellFocus } from '../editor/focus'
import { rightClickPlacesCursor } from '../editor/contextMenu'
import { completion } from '../editor/completion'
import { notebookCodeIntelligence } from '../editor/codeIntelligence'
import type { NotebookCode } from '../editor/embeddedCode'
import { notePath } from '../editor/notePath'
import { languageSupport } from '../editor/languages'
import { mathHighlight } from '../editor/mathHighlight'
import { mathPreview } from '../editor/mathPreview'
import { insertionStops, mathSnippets } from '../editor/snippets'
import { getActiveSnippets } from '../editor/snippets/active'
import { spellCheck } from '../editor/spellCheck'
import { editorTheme } from '../editor/theme'
import { getSettings, useSettings } from '../settings'

/** What the keys of a cell's editor ask the notebook to do. */
export interface CellKeys {
  /** Shift+Enter, Mod+Enter and Alt+Enter: run the cell, then go on, stay, or add a cell below. */
  run(then: 'next' | 'stay' | 'insert'): void
  /** Escape: leave the editor for the cell. */
  leave(): void
  /** Up on the first line or Down on the last: on to the cell above or below. */
  move(direction: -1 | 1): boolean
  /** Ctrl+Shift+Minus, as in Jupyter: split the cell at the cursor. */
  split?(): void
  /** After the editor has run out of text edits, undo adding the empty cell. */
  undoInsert?(): boolean
  redoInsert?(): boolean
}

interface Props {
  type: CellType
  language?: RunLanguage
  kernelName?: string
  initial: string
  placeholderText: string
  onChange(text: string, update: ViewUpdate): void
  onFocus(): void
  keys: CellKeys
  /** Receives the editor once it exists, and null when it goes. */
  onView(view: EditorView | null): void
  /** Takes the keyboard as soon as it is made, so that no key typed just after a new cell is lost. */
  autoFocus: boolean
  /** Set only for the cell being edited in a notebook in focus mode. */
  focusUnit?: FocusUnit
  /** The notebook's code cells, for the server to read this one with the ones around it. */
  code?: () => NotebookCode | null
  /** Hears where the cursor is, counted from 1, and how many characters are selected, while the editor has the focus. */
  onCursor?(line: number, column: number, selected: number): void
}

/** The extensions for a kind of cell: Java or kernel language for code, Markdown with math snippets for text. */
async function kindExtensions(type: CellType, language: RunLanguage, code: () => NotebookCode | null): Promise<Extension> {
  const settings = getSettings()
  if (type === 'code') {
    const mode = language === 'c' ? 'cpp' : language
    return [
      await languageSupport(mode),
      rightClickPlacesCursor,
      language === 'python' && settings.mathSnippets ? mathSnippets(() => getActiveSnippets().compiled, getSettings, 'python') : [],
      settings.codeCompletion ? [completion(mode), notebookCodeIntelligence(code)] : [],
      language === 'c' ? notePath.of(() => 'cell.c') : [],
      spellCheck(mode),
      editorTheme(false)
    ]
  }
  if (type === 'markdown') {
    return [
      settings.mathSnippets
        ? mathSnippets(() => getActiveSnippets().compiled, () => getSettings())
        : insertionStops(),
      await languageSupport('markdown'),
      mathHighlight,
      mathPreview,
      settings.codeCompletion ? completion('markdown') : [],
      spellCheck('note'),
      EditorView.lineWrapping,
      editorTheme(true)
    ]
  }
  return [EditorView.lineWrapping, editorTheme(true)]
}

/**
 * The editor of one cell. It is made once for the cell and keeps its text
 * and undo history; the notebook reads the text through `onChange`.
 */
export function CellEditor({ type, language = 'python', kernelName, initial, placeholderText, onChange, onFocus, keys, onView, autoFocus, focusUnit, code, onCursor }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const kind = useRef(new Compartment()).current
  const focus = useRef(new Compartment()).current
  // The latest handlers, for the editor made once.
  const handlers = useRef({ onChange, onFocus, keys, code, onCursor })
  handlers.current = { onChange, onFocus, keys, code, onCursor }
  const { codeCompletion, mathSnippets: snippetsOn, typewriterScroll } = useSettings()
  const focusLine = focusUnit === 'line'
  const centered = focusUnit !== undefined && typewriterScroll
  const focusExtensions = useMemo(() => cellFocus(focusLine, centered), [focusLine, centered])

  useEffect(() => {
    const keymaps = Prec.highest(
      keymap.of([
        { key: 'Shift-Enter', run: () => (handlers.current.keys.run('next'), true) },
        { key: 'Mod-Enter', run: () => (handlers.current.keys.run('stay'), true) },
        { key: 'Alt-Enter', run: () => (handlers.current.keys.run('insert'), true) },
        { key: 'Escape', run: () => (handlers.current.keys.leave(), true) },
        {
          key: 'Ctrl-Shift--',
          run: () => {
            const { split } = handlers.current.keys
            split?.()
            return split !== undefined
          }
        },
        {
          key: 'ArrowUp',
          run: (view) => {
            const { head, empty } = view.state.selection.main
            return empty && view.state.doc.lineAt(head).number === 1 && handlers.current.keys.move(-1)
          }
        },
        {
          key: 'ArrowDown',
          run: (view) => {
            const { head, empty } = view.state.selection.main
            const { doc } = view.state
            return empty && doc.lineAt(head).number === doc.lines && handlers.current.keys.move(1)
          }
        }
      ])
    )
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: initial,
        extensions: [
          keymaps,
          editMarker,
          history(),
          drawSelection(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          highlightSelectionMatches(),
          EditorState.tabSize.of(4),
          indentUnit.of('    '),
          placeholder(placeholderText),
          keymap.of([...closeBracketsKeymap, ...editorKeymap, ...historyKeymap, indentWithTab]),
          // Only fall through to the notebook when historyKeymap has no text edit to apply.
          keymap.of([
            { key: 'Mod-z', run: () => handlers.current.keys.undoInsert?.() ?? false },
            { key: 'Mod-Shift-z', run: () => handlers.current.keys.redoInsert?.() ?? false }
          ]),
          kind.of([]),
          focus.of(focusExtensions),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) handlers.current.onChange(update.state.doc.toString(), update)
            if (update.focusChanged && update.view.hasFocus) handlers.current.onFocus()
            if (update.view.hasFocus && (update.docChanged || update.selectionSet || update.focusChanged)) {
              const { state } = update
              const { head } = state.selection.main
              const line = state.doc.lineAt(head)
              const selected = state.selection.ranges.reduce((sum, range) => sum + range.to - range.from, 0)
              handlers.current.onCursor?.(line.number, head - line.from + 1, selected)
            }
          })
        ]
      })
    })
    viewRef.current = view
    onView(view)
    if (autoFocus) view.focus()
    return () => {
      onView(null)
      viewRef.current = null
      view.destroy()
    }
    // Made once on purpose: see above.
  }, [])

  // The language and the keys follow the kind of cell and the settings.
  useEffect(() => {
    let current = true
    void kindExtensions(type, language, () => handlers.current.code?.() ?? null).then((extensions) => {
      if (current && viewRef.current) viewRef.current.dispatch({ effects: kind.reconfigure(extensions) })
    })
    return () => {
      current = false
    }
  }, [type, language, kernelName, codeCompletion, snippetsOn])

  // Switching cells or focus units leaves the language, selection and undo history intact.
  useEffect(() => {
    const view = viewRef.current
    if (view && focus.get(view.state) !== focusExtensions) view.dispatch({ effects: focus.reconfigure(focusExtensions) })
  }, [focusExtensions, focus])

  return <div className="nb-editor" ref={host} />
}
