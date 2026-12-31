import { closeBrackets, closeBracketsKeymap, closeCompletion, moveCompletionSelection } from '@codemirror/autocomplete'
import { history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { bracketMatching, indentOnInput, indentUnit } from '@codemirror/language'
import { closeSearchPanel, highlightSelectionMatches } from '@codemirror/search'
import { Compartment, EditorState, Prec, StateEffect } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { drawSelection, EditorView, keymap, placeholder } from '@codemirror/view'
import type { ViewUpdate } from '@codemirror/view'
import { editMarker } from '../navigation/editMarker'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { RunLanguage } from '../../../shared/run'
import { editorKeymap } from '../editor/editorKeymap'
import type { CellType } from '../../../shared/notebook'
import { readingMode } from '../editor/reading'
import { editingStyle, isReadingMode, type EditingMode, type EditingStyle, type FocusUnit } from '../../../shared/settings'
import { editorBaseExtensions, notebookMarkdownExtensions } from '../components/EditorPanel'
import { cellFocus } from '../editor/focus'
import type { MarkdownLayout } from './markdownLayout'
import { menuChanged } from '../editor/codeTarget'
import { rightClickPlacesCursor } from '../editor/contextMenu'
import { completion } from '../editor/completion'
import { shownCompletion } from '../editor/completionRanking'
import { notebookCodeIntelligence } from '../editor/codeIntelligence'
import type { NotebookCode } from '../editor/embeddedCode'
import { notePath } from '../editor/notePath'
import { languageSupport, markdownSupport } from '../editor/languages'
import { dismissMathHint } from '../editor/mathHint'
import { cellStyle } from '../editor/modes'
import { mathSnippets } from '../editor/snippets'
import { cellTable, isTableInput, refreshCells, startCell, tableAt } from '../editor/tableCells'
import { cellAt } from '../editor/tablePlaces'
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
  /** Build a background editor before replacing the notebook's source preview. */
  preparing?: boolean
  type: CellType
  /** The tab's presentation. The shared code scratchpad always stays editable. */
  mode?: EditingMode
  language?: RunLanguage
  kernelName?: string
  initial: string
  path?: string
  markdownExtensions?: Extension
  /** Kept across viewing the rendered cell, never written into the notebook. */
  markdownState?: EditorState
  layout?: MarkdownLayout
  onSaveState?(state: EditorState): void
  /** A press on rendered text takes precedence over the last selection. */
  pendingSelection?: number | { anchor: number; head?: number }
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

/** Markdown cells share the note’s multiple selections and math-aware brackets. Search belongs to the notebook. */
function baseExtensions(type: CellType): Extension {
  if (type === 'markdown') return editorBaseExtensions(true)
  return [
    history(), drawSelection(), indentOnInput(), bracketMatching(), closeBrackets(), highlightSelectionMatches(),
    EditorState.tabSize.of(4), indentUnit.of('    '),
    keymap.of([...closeBracketsKeymap, ...editorKeymap, ...historyKeymap, indentWithTab])
  ]
}

const languages = new Map<RunLanguage, Extension>()

function kindExtensions(type: CellType, language: RunLanguage, code: () => NotebookCode | null, mode: EditingMode, syntax?: Extension): Extension {
  const settings = getSettings()
  if (type === 'code') {
    const reading = isReadingMode(mode)
    const kind = language === 'c' ? 'cpp' : language
    return [
      syntax ?? [],
      rightClickPlacesCursor,
      !reading && language === 'python' && settings.mathSnippets ? mathSnippets(() => getActiveSnippets().compiled, getSettings, 'python') : [],
      reading ? [] : completion(kind, settings.codeCompletion),
      settings.languageServices ? notebookCodeIntelligence(code) : [],
      language === 'c' ? notePath.of(() => 'cell.c') : [],
      reading ? [] : spellCheck(kind),
      editorTheme(false)
    ]
  }
  return [EditorView.lineWrapping, editorTheme(true)]
}

/**
 * The editor of one cell. It is made once for the cell and keeps its text
 * and undo history; the notebook reads the text through `onChange`.
 */
export function CellEditor({
  preparing = false, type, mode = 'live', language = 'python', kernelName, initial, placeholderText, onChange, onFocus, keys, onView, autoFocus,
  focusUnit, code, onCursor, path, layout, markdownExtensions, markdownState, onSaveState, pendingSelection
}: Props) {
  const host = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const base = useRef(new Compartment()).current
  const kind = useRef(new Compartment()).current
  const focus = useRef(new Compartment()).current
  const markdown = useRef(new Compartment()).current
  // The latest handlers, for the editor made once.
  const handlers = useRef({ type, onChange, onFocus, keys, code, onCursor, onSaveState })
  handlers.current = { type, onChange, onFocus, keys, code, onCursor, onSaveState }
  const { codeCompletion, languageServices, mathSnippets: snippetsOn, typewriterScroll, checkSteps, checkUnits, checkChemistry, valueScope } = useSettings()
  const [override, setOverride] = useState<EditingStyle>()
  const readOnly = isReadingMode(mode)
  // A local override expires on leaving this cell, even in a persistent source view.
  useLayoutEffect(() => setOverride(undefined), [mode, autoFocus])
  const presentation = type === 'markdown'
    ? readOnly ? mode : override ?? mode
    : readOnly ? 'read' : 'live'
  const style = editingStyle(presentation)
  const baseConfig = useMemo(() => [
    readOnly ? readingMode : [], baseExtensions(type), readOnly ? [] : placeholder(placeholderText)
  ], [type, placeholderText, readOnly])
  const cellConfig = useMemo(() => type === 'markdown'
    ? [notePath.of(() => path ?? ''), cellStyle.of({ style, setStyle: setOverride }), markdownExtensions ?? []]
    : [], [type, path, style, markdownExtensions])
  // Install the parser and decorations together. Otherwise a newly mounted
  // cell briefly lays out raw text and moves every cell below it.
  const markdownKind = useMemo(() => type === 'markdown'
    ? notebookMarkdownExtensions(markdownSupport(), presentation) : [],
    [type, presentation, codeCompletion, languageServices, snippetsOn, checkSteps, checkUnits, checkChemistry, valueScope])
  // After the parser has loaded, install the code extensions with the
  // initial state. Avoid a second full configuration and layout per cell.
  const codeKind = useMemo(() => {
    if (type === 'markdown') return null
    const syntax = languages.get(language)
    if (type === 'code' && !syntax) return null
    return kindExtensions(type, language, () => handlers.current.code?.() ?? null, presentation, syntax)
  }, [type, language, kernelName, codeCompletion, languageServices, snippetsOn, presentation, checkSteps, checkUnits, checkChemistry, valueScope])
  const focusLine = focusUnit === 'line'
  const centered = focusUnit !== undefined && typewriterScroll
  const focusExtensions = useMemo(() => cellFocus(focusLine, centered), [focusLine, centered])

  useLayoutEffect(() => {
    const move = (view: EditorView, direction: -1 | 1): boolean => {
      const { main } = view.state.selection
      if (!main.empty) return false
      if (handlers.current.type !== 'markdown') {
        const { doc } = view.state
        return doc.lineAt(main.head).number === (direction === 1 ? doc.lines : 1) && handlers.current.keys.move(direction)
      }
      if (view.plugin(shownCompletion)?.current) {
        // The list may still be updating. Never move the cursor or change cells underneath it.
        moveCompletionSelection(direction === 1)(view)
        return true
      }
      const edge = view.moveToLineBoundary(main, direction === 1, true)
      return edge.head === (direction === 1 ? view.state.doc.length : 0) && handlers.current.keys.move(direction)
    }
    const keymaps = Prec.highest(
      keymap.of([
        { key: 'Shift-Enter', run: () => (handlers.current.keys.run('next'), true) },
        { key: 'Mod-Enter', run: () => (handlers.current.keys.run('stay'), true) },
        { key: 'Alt-Enter', run: () => (handlers.current.keys.run('insert'), true) },
        {
          key: 'Escape',
          run: (view) => {
            if (handlers.current.type === 'markdown') {
              if (view.plugin(shownCompletion)?.current && closeCompletion(view)) return true
              if (dismissMathHint(view) || closeSearchPanel(view)) return true
            }
            handlers.current.keys.leave()
            return true
          }
        },
        {
          key: 'Ctrl-Shift--',
          run: () => {
            const { split } = handlers.current.keys
            split?.()
            return split !== undefined
          }
        },
        { key: 'ArrowUp', run: (view) => move(view, -1) },
        { key: 'ArrowDown', run: (view) => move(view, 1) }
      ])
    )
    const extensions = [
      keymaps,
      editMarker,
      base.of(baseConfig),
      markdown.of(cellConfig),
      // Only fall through to the notebook when historyKeymap has no text edit to apply.
      keymap.of([
        { key: 'Mod-z', run: () => handlers.current.keys.undoInsert?.() ?? false },
        { key: 'Mod-Shift-z', run: () => handlers.current.keys.redoInsert?.() ?? false }
      ]),
      kind.of(codeKind ?? markdownKind),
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
    let state = type === 'markdown' && markdownState?.doc.toString() === initial.replace(/\r\n?/g, '\n')
      ? markdownState.update({ effects: StateEffect.reconfigure.of(extensions) }).state
      : EditorState.create({ doc: initial, extensions })
    if (pendingSelection !== undefined) {
      const { anchor, head = anchor } = typeof pendingSelection === 'number' ? { anchor: pendingSelection } : pendingSelection
      const clamp = (at: number): number => Math.max(0, Math.min(state.doc.length, at))
      state = state.update({ selection: { anchor: clamp(anchor), head: clamp(head) } }).state
    }
    if (layout) state = layout.restore(state)
    const view = new EditorView({ parent: host.current ?? undefined, state })
    viewRef.current = view
    return () => {
      layout?.save(view)
      if (handlers.current.type === 'markdown') handlers.current.onSaveState?.(view.state)
      onView(null)
      viewRef.current = null
      view.destroy()
    }
    // Made once on purpose: see above.
  }, [])

  useLayoutEffect(() => {
    if (preparing) return
    const view = viewRef.current!
    if (!view.dom.parentNode) {
      host.current!.append(view.dom)
      if (typeof pendingSelection === 'number') {
        view.dispatch({ selection: { anchor: Math.min(pendingSelection, view.state.doc.length) } })
      }
    }
    onView(view)
    // Switching from reading to source can mount a cell underneath an active find bar.
    const findBar = host.current?.closest('.notebook-panel')?.querySelector('.nb-find')
    if (autoFocus && !findBar?.contains(document.activeElement)) {
      view.focus()
      if (type === 'markdown' && pendingSelection !== undefined && view.state.field(cellTable, false) !== undefined) {
        const { head } = view.state.selection.main
        const table = tableAt(view.state, head)
        const place = table && cellAt(view.state.doc, table, head)
        if (table && place && head >= place.from && head <= place.to) {
          startCell(view, table, place.row, place.column, head - place.from)
        }
      }
    }
    layout?.tables(view, false)
  }, [preparing])

  useLayoutEffect(() => {
    const view = viewRef.current
    if (!view) return
    if (base.get(view.state) !== baseConfig) view.dispatch({ effects: base.reconfigure(baseConfig) })
    if (type === 'markdown' && kind.get(view.state) !== markdownKind) {
      view.dispatch({ effects: kind.reconfigure(markdownKind) })
      refreshCells(view)
      if (view.hasFocus) menuChanged()
    }
    if (markdown.get(view.state) !== cellConfig) {
      view.dispatch({ effects: markdown.reconfigure(cellConfig) })
      menuChanged()
    }
  }, [baseConfig, cellConfig, base, markdown, type, kind, markdownKind])

  // The language and the keys follow the kind of cell and the settings.
  useEffect(() => {
    if (type === 'markdown') return
    let current = true
    const install = (extensions: Extension): void => {
      const view = viewRef.current
      if (!current || !view || kind.get(view.state) === extensions) return
      view.dispatch({ effects: kind.reconfigure(extensions) })
      if (view.hasFocus) menuChanged()
    }
    if (codeKind) install(codeKind)
    else void languageSupport(language === 'c' ? 'cpp' : language).then((syntax) => {
      languages.set(language, syntax)
      if (current) install(kindExtensions(type, language, () => handlers.current.code?.() ?? null, presentation, syntax))
    })
    return () => {
      current = false
    }
  }, [codeKind, type, language, kernelName, codeCompletion, languageServices, snippetsOn, presentation, checkSteps, checkUnits, checkChemistry, valueScope])

  // Switching cells or focus units leaves the language, selection and undo history intact.
  useEffect(() => {
    const view = viewRef.current
    if (view && focus.get(view.state) !== focusExtensions) view.dispatch({ effects: focus.reconfigure(focusExtensions) })
  }, [focusExtensions, focus])

  // A table has its own editor, where Shift+Enter would otherwise insert a soft break.
  // Stop IME confirmation keys before they reach either editor, leaving their native action alone.
  const capture = (event: KeyboardEvent<HTMLDivElement>): void => {
    const view = viewRef.current
    if (type !== 'markdown' || !view || !isTableInput(view, event.nativeEvent)) return
    const input = EditorView.findFromDOM(event.target as HTMLElement) ?? view
    if (event.nativeEvent.isComposing || event.keyCode === 229 || input.compositionStarted) {
      event.stopPropagation()
      return
    }
    // In the main editor the highest-priority keymap already handles modified Enter.
    if (input === view || event.key !== 'Enter') return
    const mod = window.stemma.platform === 'darwin' ? event.metaKey : event.ctrlKey
    if (Number(mod) + Number(event.shiftKey) + Number(event.altKey) !== 1) return
    event.stopPropagation()
    event.preventDefault()
    keys.run(event.shiftKey ? 'next' : mod ? 'stay' : 'insert')
  }

  return preparing ? null : <div className="nb-editor" ref={host} onKeyDownCapture={capture} />
}
