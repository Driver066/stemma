import { studyTape } from '../editor/studyTape'
import { breakpointGutter, toggleBreakpoint } from '../editor/breakpointGutter'
import { debuggable } from '../run/breakpoints'
import { noteEndpiece } from '../illustrations/illustrationMotion'
import { SaveConflict, SaveIssue } from './SaveIssue'
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { history, historyKeymap, indentWithTab } from '@codemirror/commands'
import {
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit
} from '@codemirror/language'
import { setDiagnosticsEffect } from '@codemirror/lint'
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search'
import { Compartment, EditorState, Prec } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import {
  crosshairCursor,
  dropCursor,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  rectangularSelection
} from '@codemirror/view'
import type { IDockviewPanelProps } from 'dockview-react'
import { CodeXml, Eye, Table2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { editorKeymap } from '../editor/editorKeymap'
import type { FileContent } from '../../../shared/api'
import { EditorSelection } from '@codemirror/state'
import type { StateEffect } from '@codemirror/state'
import { editingStyle, isReadingMode } from '../../../shared/settings'
import type { EditingMode } from '../../../shared/settings'
import { baseName, joinPath, isValidName, parentDir, splitExtension } from '../../../shared/paths'
import { isJShellScript, runLanguageOfFile } from '../../../shared/run'
import type { RunAction, RunRequest } from '../../../shared/run'
import { codeRun, runBlockMark, selectedBlock } from '../editor/codeRun'
import { completion } from '../editor/completion'
import { rightClickPlacesCursor, showEditorMenu } from '../editor/contextMenu'
import { attachments, cellAttachments } from '../editor/attachments'
import { isTexFile } from '../../../shared/latex'
import { buildAfterSave, buildTex } from '../latex/builds'
import { texDiagnostics } from '../latex/diagnostics'
import { showInPdf } from '../latex/sync'
import { calloutSuggestions } from '../editor/calloutCompletion'
import { linkCompletion } from '../editor/linkCompletion'
import { linkPreview, setPreviewEditor } from '../editor/linkPreview'
import { pasteLink } from '../editor/pasteLink'
import { drawSelectionFixed } from '../editor/selectionLayer'
import { bracketMatchingOutsideMath } from '../editor/mathHighlight'
import { applyChange, Followers, mirrored, replaceText } from '../editor/docSync'
import { notePath } from '../editor/notePath'
import { onServersChange, serverExtension } from '../editor/languageServer'
import { fileCodeIntelligence } from '../editor/codeIntelligence'
import type { CodeBlock } from '../editor/codeRun'
import { findBar } from '../editor/findBar'
import { codeLandmarks } from '../editor/codeLandmarks'
import { latexFolding } from '../editor/latexLandmarks'
import { inlineTitle, setInlineTitle } from '../editor/inlineTitle'
import { headingPath } from '../editor/headingPath'
import { readingMode } from '../editor/reading'
import { focusMode } from '../editor/focus'
import { DelimitedTable } from './DelimitedTable'
import { HtmlPreview } from './HtmlPreview'
import { jsonEditing } from '../editor/jsonEditing'
import { fileExtension, fileKind, isProse, languageSupport, textFormat } from '../editor/languages'
import { tableEditing } from '../editor/tableEditing'
import { refreshCells, setCellExtensions } from '../editor/tableCells'
import { formatKeys } from '../editor/formatKeys'
import { remeasureOnResize } from '../editor/remeasure'
import { forgetKeptScroll, keepScroll } from '../editor/keepScroll'
import { chemistryCheck, chemistryHover } from '../editor/chemistry'
import { equationCheck } from '../editor/equationNumbers'
import { editMarker, revealEdit } from '../navigation/editMarker'
import { trackEdits } from '../navigation/editTrail'
import { flashMarks } from '../editor/flash'
import { stepCheck } from '../editor/stepCheck'
import { exercises } from '../editor/exercises'
import { fileEdited } from '../exercises/store'
import { spellCheck } from '../editor/spellCheck'
import { problemReporter } from '../problems/store'
import type { FileKind } from '../editor/languages'
import { detectLineBreak } from '../editor/lineBreaks'
import type { LineBreak } from '../editor/lineBreaks'
import {
  documentChanged,
  documentInPanel,
  editorsAt,
  isRegistered,
  noteFocus,
  registerDocument,
  subscribeStatus,
  takeStartingView,
  updateStatus
} from '../editor/registry'
import type { DocumentStatus, OpenDocument } from '../editor/registry'
import { useDocumentStatus } from '../hooks'
import { DocumentSaver } from '../editor/saver'
import { applyFormatById } from '../editor/formatting'
import { FormatBar } from './FormatBar'
import { insertionStops, mathSnippets } from '../editor/snippets'
import { getActiveSnippets } from '../editor/snippets/active'
import type { SaveState } from '../editor/saver'
import { cellStyle, modeOf, useMode } from '../editor/modes'
import { cellTheme, editorTheme, markdownTheme } from '../editor/theme'
import { describeError } from '../errors'
import { movePath, notices } from '../fileOps'
import { anchoredLine } from '../../../shared/textAnchor'
import { retranslate, t, translate, useLocale } from '../i18n'
import { debugSource, startRun } from '../run/runs'
import { recordCommand } from '../exercises/facts'
import { getSettings, useSettings } from '../settings'

/** Edits are saved this long after the last keystroke. */
const AUTOSAVE_DELAY_MS = 1200

const textLineTheme = EditorView.theme({
  '&.cm-focused .cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--accent) 6%, transparent)' },
  '&.cm-focused .cm-activeLineGutter': { color: 'var(--accent)', fontWeight: '600' }
})

type LoadState = { kind: 'loading' } | { kind: 'ready' } | { kind: 'failed'; message: string }

/** The extensions that do not depend on what kind of file is being edited. */
function baseExtensions(inCell = false): Extension[] {
  return [
    history(),
    drawSelectionFixed(),
    dropCursor(),
    // Alt+drag selects a column: a cursor or selection on each line, as for the cells of a matrix.
    rectangularSelection(),
    crosshairCursor(),
    EditorState.allowMultipleSelections.of(true),
    indentOnInput(),
    // CodeMirror's own, except in math, where mathHighlight pairs brackets as TeX does.
    bracketMatchingOutsideMath(),
    closeBrackets(),
    highlightSelectionMatches(),
    inCell ? [] : findBar(),
    rightClickPlacesCursor,
    remeasureOnResize,
    inCell ? [] : keepScroll,
    EditorState.tabSize.of(4),
    indentUnit.of('    '),
    keymap.of([
      ...closeBracketsKeymap,
      ...editorKeymap,
      ...historyKeymap,
      // The notebook owns its search panel. Keep selection and go-to-line commands.
      ...(inCell ? searchKeymap.filter((binding) => !binding.scope?.includes('search-panel')) : searchKeymap),
      indentWithTab
    ])
  ]
}

/**
 * The extensions that depend on the kind of file and, for notes, on the
 * editing mode. They are swapped when a rename changes the kind, when the
 * mode is switched, and when a setting that affects them changes.
 */
function kindExtensions(
  kind: FileKind,
  language: Extension,
  mode: EditingMode,
  title: Extension,
  run: { note: Extension; file: Extension; tex: Extension },
  surface: 'tab' | 'preview' | 'notebook' | 'card' = 'tab',
  path = ''
): Extension[] {
  const inPreview = surface !== 'tab'
  const inCell = surface === 'notebook'
  const prose = isProse(kind, path)
  const latex = kind === 'latex'
  const bib = latex && fileExtension(path) === 'bib'
  const format = latex ? (bib ? 'BibTeX' : 'LaTeX') : kind === 'text' ? textFormat(path) : null
  const settings = getSettings()
  const style = editingStyle(mode)
  // A scratchpad draft stays editable even when notes open for reading.
  const reading = kind === 'markdown' && (!inPreview || inCell) && isReadingMode(mode)
  const readingSource = reading && style !== 'live'
  const numbered = [lineNumbers(), highlightActiveLineGutter()]
  const codeArt = !inPreview && !settings.focusMode && kind !== 'markdown'
  // LaTeX has source structure and long paragraphs. Folding and soft
  // wrapping are independent so a PDF split still fits the text.
  const source = !prose || latex
  return [
    // Cells install this synchronously, even while their language is loading.
    reading && !inCell ? readingMode : [],
    kind === 'markdown' && !inPreview ? studyTape(style) : [],
    // First, so that its keys come before the ones for Markdown lists and quotes.
    reading ? [] : (kind === 'markdown' || kind === 'python') && settings.mathSnippets
      ? mathSnippets(() => getActiveSnippets().compiled, () => getSettings(), kind === 'python' ? kind : undefined)
      : insertionStops(),
    kind === 'markdown' ? [runBlockMark, readingSource ? [] : run.note] : kind === 'python' || kind === 'cpp' || kind === 'java' ? run.file : kind === 'latex' ? run.tex : [],
    reading ? [] : formatKeys(kind),
    // The line-number preference belongs to Markdown alone. A wrapped line
    // of ordinary text still has one number in tabs and editable previews.
    kind !== 'markdown' || (settings.noteLineNumbers && !inPreview) ? numbered : [],
    prose ? EditorView.lineWrapping : [],
    source && !(latex && inPreview) ? [foldGutter(), keymap.of(foldKeymap)] : [],
    latex && !inPreview ? latexFolding(bib) : [],
    codeArt ? EditorView.editorAttributes.of({ 'data-code-art': source ? 'full' : 'margin' }) : [],
    codeArt ? (source ? codeLandmarks(format) : highlightActiveLine())
      : kind === 'text' ? [highlightActiveLine(), textLineTheme] : [],
    format === 'JSON' || format === 'JSONC'
      ? [Prec.high(indentUnit.of('  ')), jsonEditing(format === 'JSONC', inPreview, settings.focusMode)] : [],
    kind === 'markdown' && !inPreview ? noteEndpiece : [],
    // Notes show their name as a title above the text, as Obsidian does.
    kind === 'markdown' && settings.inlineTitle && !inPreview ? title : [],
    // The headings the top line is under, once the file is scrolled.
    // In a regular LaTeX tab the path shares the code header.
    (kind === 'markdown' || (latex && !codeArt)) && settings.headingPath && !inPreview ? headingPath : [],
    // The rest of the text dimmed around the part being written.
    settings.focusMode && !inPreview && !reading ? focusMode({ kind, unit: settings.focusUnit, typewriter: settings.typewriterScroll }) : [],
    // Both keymaps use high precedence. Let table Enter complete a quoted
    // header before Markdown continues the quote with just another '>'.
    kind === 'markdown' && !reading ? tableEditing : [],
    language,
    // Notebook Markdown must not replace the code cells in their language server.
    reading ? [] : completion(kind, settings.codeCompletion, settings.languageServices && !inCell),
    // Links are completed even without the rest of completion, as in Obsidian.
    kind === 'markdown' ? linkPreview : [],
    kind === 'markdown' && !reading ? [linkCompletion, calloutSuggestions, inCell ? [] : attachments, pasteLink] : [],
    kind === 'markdown' && !readingSource && (settings.checkSteps || settings.checkUnits)
      ? stepCheck(() => {
          const now = getSettings()
          return { steps: now.checkSteps, units: now.checkUnits, scope: now.valueScope }
        })
      : [],
    kind === 'markdown' && !readingSource && settings.checkChemistry ? chemistryCheck(() => getSettings().checkChemistry) : [],
    // A result written, or a step put right, lights up for a moment.
    kind === 'markdown' && !inPreview ? flashMarks() : [],
    kind === 'markdown' && !readingSource ? equationCheck : [],
    kind === 'markdown' ? chemistryHover : [],
    // Only a tab checks exercises and records progress.
    kind === 'markdown' && !inPreview ? exercises(style === 'live' || style === 'live-marks' ? 'live' : 'source') : [],
    // English spelling and grammar, apart from previews; it follows its settings by itself.
    (inPreview && !inCell) || reading ? [] : kind === 'markdown' ? spellCheck('note') : kind === 'python' || kind === 'cpp' || kind === 'java' ? spellCheck(kind) : [],
    kind === 'markdown' ? markdownTheme(style, reading, !inCell && surface !== 'card') : editorTheme(prose, latex && !inPreview)
  ]
}

// The editor in a link preview is the editor of a tab without the tab: no
// title or running of code, and a note always in live preview, without
// line numbers.
setPreviewEditor(async (kind, path) => {
  const language = await languageSupport(kind, path)
  const mode = getSettings().editingMode === 'live-marks' ? 'live-marks' : 'live'
  const noRun = { note: [], file: [], tex: [] }
  return [baseExtensions(), kindExtensions(kind, language, mode, [], noRun, 'preview', path), kind === 'markdown' ? exercises('preview') : []]
})

/**
 * The editor of the scratchpad's Markdown draft: a note's, as in a link
 * preview, in the editing mode chosen in the settings.
 */
export function draftNoteExtensions(language: Extension): Extension[] {
  const noRun = { note: [], file: [], tex: [] }
  return [noteEndpiece, kindExtensions('markdown', language, getSettings().editingMode, [], noRun, 'preview')]
}

// Cards use live Markdown even if file tabs default to source or reading mode.
// Like an editable preview they have no title, run commands or line numbers.
export function cardNoteExtensions(language: Extension): Extension[] {
  const mode = getSettings().editingMode === 'live-marks' ? 'live-marks' : 'live'
  return kindExtensions('markdown', language, mode, [], { note: [], file: [], tex: [] }, 'card')
}

/** A cell uses note editing, with its own keys, attachment storage and scroll container. */
export function notebookMarkdownExtensions(language: Extension, mode: EditingMode): Extension[] {
  const noRun = { note: [], file: [], tex: [] }
  return kindExtensions('markdown', language, mode, [], noRun, 'notebook')
}

// The editor in a table cell being edited in live preview: the note's
// typing aids and look, for one line of text.
setCellExtensions((marks, main, start) => {
  const settings = getSettings()
  return [
    settings.mathSnippets ? mathSnippets(() => getActiveSnippets().compiled, () => getSettings()) : insertionStops(),
    // Centering takes in the whole table: the note's, not the cell's.
    Prec.highest(
      keymap.of([
        {
          key: 'Shift-Mod-c',
          run: () => {
            const spec = applyFormatById(main.state, 'md.center', 'markdown')
            if (spec) main.dispatch(spec)
            return true
          }
        }
      ])
    ),
    formatKeys('markdown'),
    completion('markdown', settings.codeCompletion, settings.languageServices && !main.state.facet(cellStyle).length),
    linkCompletion,
    linkPreview,
    cellAttachments(main, start),
    pasteLink,
    cellTheme(marks)
  ]
}, () => {
  const settings = getSettings()
  return `${settings.mathSnippets} ${settings.codeCompletion} ${settings.languageServices}`
})

export { baseExtensions as editorBaseExtensions }

/** Where the cursor is and what is selected, for the status bar. */
function cursorStatus(state: EditorState, lineBreak: LineBreak): Partial<DocumentStatus> {
  const { main, ranges } = state.selection
  const line = state.doc.lineAt(main.head)
  let selectedChars = 0
  let selectedLines = 0
  for (const range of ranges) {
    if (range.empty) continue
    selectedChars += range.to - range.from
    selectedLines += state.doc.lineAt(range.to).number - state.doc.lineAt(range.from).number + 1
  }
  return {
    line: line.number,
    column: main.head - line.from + 1,
    // Enough to count the words of any selection worth counting.
    selection: main.empty ? '' : state.sliceDoc(main.from, Math.min(main.to, main.from + 500_000)),
    selectedChars,
    selectedLines,
    ranges: ranges.length,
    lines: state.doc.lines,
    lineBreak
  }
}

/** The title shown above a note: its file name without the extension. */
function titleOf(path: string): { name: string; merge: boolean } {
  return { name: splitExtension(baseName(path)).stem, merge: getSettings().mergeMatchingTitle }
}

export function EditorPanel({ params, api }: IDockviewPanelProps<{ path: string }>) {
  const locale = useLocale()
  const { path } = params
  const host = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const documentRef = useRef<OpenDocument | null>(null)
  const kindRef = useRef<FileKind>(fileKind(path))
  const languageRef = useRef<Extension>([])
  const extensionRef = useRef(fileExtension(path))
  const format = textFormat(path)
  const alternate = format === 'CSV' || format === 'TSV' ? 'table' : format === 'HTML' ? 'preview' : null
  const [surface, setSurface] = useState<'source' | 'table' | 'preview'>(alternate === 'table' ? 'table' : 'source')
  const [revision, setRevision] = useState(0)
  // Keep CodeMirror mounted as the single document, even while the alternate
  // view is in front. Revealing a search hit or a line shows the source.
  const showSource = useCallback((focus = true) => {
    setSurface('source')
    if (focus) requestAnimationFrame(() => {
      const view = viewRef.current
      if (!view || host.current?.hidden || !api.isActive) return
      view.requestMeasure()
      view.focus()
    })
  }, [api])
  const mode = useMode(api.id)
  const {
    inlineTitle: showTitle,
    mergeMatchingTitle,
    noteLineNumbers,
    mathSnippets: snippetsOn,
    codeCompletion,
    languageServices,
    checkSteps,
    checkUnits,
    valueScope,
    checkChemistry,
    headingPath: showHeadingPath,
    focusMode: focusOn,
    focusUnit,
    typewriterScroll,
    formatBar: showFormatBar
  } = useSettings()
  // The line ending of the file on disk. The editor works with plain "\n".
  const lineBreakRef = useRef<LineBreak>('\n')
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' })
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [saveError, setSaveError] = useState<string | null>(null)
  // True while this tab is a second view of a file that another tab saves.
  const [following, setFollowing] = useState(false)
  const sharedStatus = useDocumentStatus(following ? path : null)
  const shownSaveState: SaveState = following ? sharedStatus?.saveState ?? 'saved' : saveState

  // The kind-specific extensions live in a compartment so that they can be
  // replaced without rebuilding the editor.
  const breakpointCompartment = useRef(new Compartment()).current
  const kindCompartment = useRef(new Compartment()).current
  // The connection to the language server, once it runs, for Python and C++ files.
  const serverCompartment = useRef(new Compartment()).current
  const serverKey = useRef('')
  const titleExtension = useRef(
    inlineTitle({
      label: (field) => translate(field, { 'aria-label': 'editor.title' }),
      onRename(title, revert) {
        const current = documentRef.current?.path
        if (!current) return
        const name = title + splitExtension(baseName(current)).extension
        if (!isValidName(name)) {
          notices.publish(t('error.invalid-name'))
          revert()
          return
        }
        void movePath(current, joinPath(parentDir(current), name)).then((error) => {
          if (error === null) return
          notices.publish(error)
          revert()
        })
      }
    })
  ).current

  /** A code block of the note as a run request. */
  const blockRequest = (block: CodeBlock, action: RunAction): RunRequest | null =>
    block.language
      ? {
          language: block.language,
          action,
          source: { kind: 'block', note: currentPath(), line: block.codeLine, code: block.code }
        }
      : null

  /** See `OpenDocument.runRequest`. */
  const runRequest = (action: RunAction): RunRequest | null => {
    const view = viewRef.current
    const latest = currentPath()
    const language = runLanguageOfFile(latest)
    if (language) return { language, action, source: { kind: 'file', path: latest } }
    if (!view || kindRef.current !== 'markdown') return null
    const block = selectedBlock(view.state, true)
    return block ? blockRequest(block, action) : null
  }

  const runExtensions = useRef({
    note: codeRun({
      run(block, action) {
        // The block's own button counts as the command, for the sandbox's exercises.
        recordCommand(action)
        const request = blockRequest(block, action)
        if (request) void startRun(request)
      }
    }),
    file: Prec.high(
      keymap.of(
        [{
          key: 'Shift-F9',
          run: (view) => {
            if (!debuggable(currentPath())) return false
            toggleBreakpoint(currentPath(), view.state.doc.lineAt(view.state.selection.main.head).number)
            return true
          }
        }, {
          key: 'F9',
          run: (view) => {
            if (!debuggable(currentPath())) return false
            void debugSource(currentPath(), view.state.doc.lineAt(view.state.selection.main.head).number)
            return true
          }
        }, ...(['run', 'check'] as const).map((action) => ({
          key: action === 'run' ? 'Mod-Enter' : 'Shift-Mod-Enter',
          run: () => {
            const request = runRequest(action)
            if (request) void startRun(request)
            return request !== null
          }
        }))]
      )
    ),
    tex: [
      Prec.high(
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              const latest = currentPath()
              if (!isTexFile(latest)) return false
              void buildTex(latest)
              return true
            }
          },
          {
            key: 'Mod-Alt-j',
            run: (view) => {
              const latest = currentPath()
              if (!isTexFile(latest)) return false
              void showInPdf(latest, view.state.doc.lineAt(view.state.selection.main.head).number)
              return true
            }
          }
        ])
      ),
      texDiagnostics(() => currentPath())
    ]
  }).current

  /**
   * The file's path right now. A rename reaches the panel's own record at
   * once but `params` only with the next render, and that record is empty
   * until the first rename.
   */
  const pathRef = useRef(path)
  pathRef.current = path
  const currentPath = (): string =>
    (api.getParameters<{ path?: string }>() as { path?: string } | undefined)?.path ??
    pathRef.current

  /** Applies the extensions for the file's kind, the tab's mode and the settings. */
  const configure = (view: EditorView): void => {
    const nextMode = modeOf(api.id)
    const reading = kindRef.current === 'markdown' && isReadingMode(nextMode)
    view.dispatch({
      // Refresh cursor-sensitive decorations even when the cursor did not move.
      selection: reading !== view.state.readOnly ? view.state.selection : undefined,
      effects: kindCompartment.reconfigure(
        kindExtensions(
          kindRef.current,
          languageRef.current,
          nextMode,
          titleExtension,
          runExtensions,
          'tab',
          currentPath()
        )
      )
    })
    // The title field may only exist since the line above, so it is set after it.
    view.dispatch({ effects: setInlineTitle.of(titleOf(currentPath())) })
    // A table cell being edited takes the new settings too.
    refreshCells(view)
    connectServer(view)
  }

  /** Connects the editor to its language server, or disconnects it, when that changed. */
  const connectServer = (view: EditorView): void => {
    const kind = kindRef.current
    const wanted = !isJShellScript(currentPath()) && getSettings().languageServices && (kind === 'python' || kind === 'cpp' || kind === 'java')
    const { key, extension } = wanted ? serverExtension(kind, currentPath(), kind === 'java' ? view.state.doc.toString() : undefined) : { key: '', extension: [] }
    if (key === serverKey.current) return
    serverKey.current = key
    view.dispatch({ effects: serverCompartment.reconfigure(key ? [extension, fileCodeIntelligence] : []) })
  }

  /**
   * Brings the editor in line with the file's current name: the title above
   * the text, and the kind of editing if the extension changed, for example
   * from notes.txt to notes.md.
   */
  const followPath = (view: EditorView): void => {
    const latest = currentPath()
    view.dispatch({ effects: [
      setInlineTitle.of(titleOf(latest)),
      breakpointCompartment.reconfigure(breakpointGutter(latest))
    ] })
    const kind = fileKind(latest)
    const ext = fileExtension(latest)
    if (ext === extensionRef.current) {
      connectServer(view)
      return
    }
    extensionRef.current = ext
    kindRef.current = kind
    setSurface('source')
    // A language with no lint sources will not replace the old diagnostics.
    view.dispatch({ effects: setDiagnosticsEffect.of([]) })
    languageRef.current = []
    configure(view)
    void languageSupport(kind, latest).then((language) => {
      if (viewRef.current !== view || extensionRef.current !== ext) return
      languageRef.current = language
      configure(view)
    })
  }

  // A panel shows the same document for its whole life. Renaming the file
  // changes `path` but keeps the editor, its undo history and its cursor.
  useEffect(() => {
    let disposed = false
    let cleanup = (): void => undefined

    void (async () => {
      try {
        const kind = fileKind(path)
        const readFile = async (): Promise<FileContent> => {
          // The file can be renamed while it is being read. Then read it
          // again from where it is now.
          for (;;) {
            const from = currentPath()
            try {
              return await window.stemma.fs.read(from)
            } catch (error) {
              if (disposed || currentPath() === from) throw error
            }
          }
        }
        const [file, language] = await Promise.all([readFile(), languageSupport(kind, path)])
        if (disposed || !host.current) return
        lineBreakRef.current = detectLineBreak(file.content)
        kindRef.current = kind
        languageRef.current = language

        let view: EditorView
        let lastState: SaveState = 'saved'
        const followers = new Followers()
        const makeSaver = (mtimeMs: number): DocumentSaver =>
          new DocumentSaver({
            getContent: () => view.state.doc.sliceString(0, undefined, lineBreakRef.current),
            write: (content, expectedMtimeMs) =>
              window.stemma.fs.write(openDocument.path, content, expectedMtimeMs),
            mtimeMs,
            delayMs: AUTOSAVE_DELAY_MS,
            autoSave: () => getSettings().autoSave,
            onStateChange: (state, message) => {
              // A save that went through builds a LaTeX document again.
              if (state === 'saved' && lastState === 'saving') buildAfterSave(currentPath())
              lastState = state
              setSaveState(state)
              setSaveError(message ?? null)
              updateStatus(openDocument, { saveState: state })
            }
          })

        // A second view of a file that another tab has open follows that
        // tab's editor, which saves the file: each change made in one is
        // made in the other. Should that tab close, this one saves the file.
        /** The editor followed, while this one follows another. */
        let source: OpenDocument | null = null
        let stopFollowing: (() => void) | null = null
        /** The saver of this editor, once it saves the file itself. */
        let ownSaver: DocumentSaver | null = null
        /** The saver of the editor followed, or last followed while this one takes over. */
        let borrowed: DocumentSaver | null = null
        /** Set while this editor takes over from a closing tab, until it has a saver of its own. */
        let takingOver: { edited: boolean } | null = null
        /** Resolves once a takeover under way, and the save of a tab closed during it, are done. */
        let settling: Promise<void> = Promise.resolve()
        /** Called once this editor, closed while taking over, has saved what was typed in it. */
        let finishClosing: (() => void) | null = null
        /** Another tab's editor of the file that this one can follow. */
        const leader = (): OpenDocument | null =>
          editorsAt(currentPath()).find(
            (other) =>
              other !== openDocument &&
              other.panelId !== undefined &&
              !other.follower &&
              !other.closing &&
              other.follow !== undefined &&
              other.mirror !== undefined
          ) ?? null

        // Picks up a change made by another program, as long as there are no
        // unsaved edits here. With unsaved edits the next save reports a conflict.
        const syncWithDisk = async (look: number): Promise<void> => {
          const saver = ownSaver
          if (disposed || !saver || saver.currentState !== 'saved') return
          // What the editor holds when the look at the disk starts. If the
          // user edits or saves while the answer is on its way, the answer
          // is out of date and must not replace the newer text.
          const text = view.state.doc
          const basis = saver.diskMtimeMs
          const unchanged = (): boolean =>
            !disposed &&
            saver.currentState === 'saved' &&
            saver.diskMtimeMs === basis &&
            view.state.doc === text &&
            ownSaver === saver

          const mtimeMs = await window.stemma.fs.mtime(openDocument.path).catch(() => undefined)
          if (!unchanged()) return
          // Some programs replace a file by deleting and recreating it, so look
          // again before deciding that the file is really gone. On Windows a
          // file that is being deleted can also refuse to be looked at for a
          // moment, and no further change is reported once it is gone.
          if (mtimeMs === null && look > 0) {
            api.close()
            return
          }
          if (mtimeMs === undefined || mtimeMs === null) {
            if (look < 3) setTimeout(() => void syncWithDisk(look + 1), 500)
            return
          }
          if (mtimeMs === basis) return
          const latest = await window.stemma.fs.read(openDocument.path).catch(() => undefined)
          if (!latest || !unchanged()) return
          lineBreakRef.current = detectLineBreak(latest.content)
          replaceText(view, latest.content)
          saver.reloaded(latest.mtimeMs)
        }
        const openDocument: OpenDocument = {
          path: currentPath(),
          get saver() {
            // Through the editor followed, which may itself have taken over since.
            return (ownSaver ?? source?.saver ?? borrowed) as DocumentSaver
          },
          panelId: api.id,
          active: () => api.isActive,
          view: () => view,
          syncWithDisk: () => void syncWithDisk(0),
          reveal: ({ line, column = 0, length = 0, place, edit, keepFocus = false, taskAnchor }) => {
            if (host.current?.hidden) showSource(!keepFocus)
            if (edit) return revealEdit(view, edit)
            const { doc } = view.state
            forgetKeptScroll(view)
            if (place) {
              const clamp = (pos: number): number => Math.min(Math.max(pos, 0), doc.length)
              const top = doc.lineAt(clamp(place.top)).from
              // Several cursors come back as they were.
              const selection =
                place.ranges && place.ranges.length > 1
                  ? EditorSelection.create(
                      place.ranges.map((range) => EditorSelection.range(clamp(range.anchor), clamp(range.head))),
                      Math.min(place.main ?? 0, place.ranges.length - 1)
                    )
                  : { anchor: clamp(place.anchor), head: clamp(place.head) }
              view.dispatch({
                selection,
                userEvent: 'select.reveal',
                effects: EditorView.scrollIntoView(top, { y: 'start' })
              })
              if (!keepFocus) view.focus()
              return
            }
            if (taskAnchor) {
              const located = anchoredLine(doc, line, taskAnchor)
              if (located === null) {
                notices.publish(t('tasks.changed'))
                column = length = 0
              } else line = located
            }
            const target = doc.line(Math.min(Math.max(line, 1), doc.lines))
            const from = Math.min(target.from + column, target.to)
            view.dispatch({
              selection: { anchor: from, head: Math.min(from + length, target.to) },
              userEvent: 'select.reveal',
              effects: EditorView.scrollIntoView(from, { y: 'center' })
            })
            if (!keepFocus) view.focus()
          },
          place: () => {
            const { main, ranges, mainIndex } = view.state.selection
            const rect = view.scrollDOM.getBoundingClientRect()
            // The first line whose text shows, below anything over the top edge.
            const top = view.lineBlockAtHeight(rect.top - view.documentTop + 1).from
            const several = ranges.length > 1 ? { ranges: ranges.map((range) => ({ anchor: range.anchor, head: range.head })), main: mainIndex } : {}
            return { anchor: main.anchor, head: main.head, top, ...several }
          },
          runRequest,
          edit: (change) => {
            if (view.state.readOnly) return
            const spec = change(view.state)
            // Commands such as Insert into Note from a draft omit the event.
            // Keep explicit events, including the formatter's format.save.
            if (spec) view.dispatch(spec.changes && !spec.userEvent ? { ...spec, userEvent: 'input.command' } : spec)
            view.focus()
          },
          editInPlace: (change) => {
            // Workspace replacements, like edits in another tab, update all views.
            const spec = change(view.state)
            if (spec) view.dispatch(view.state.readOnly ? { ...spec, filter: false } : spec)
          },
          text: () => view.state.doc.toString(),
          state: () => view.state,
          setText: (text) => replaceText(view, text),
          follow: (listener) => followers.add(listener),
          mirror: (changes, before, after) => applyChange(view, changes, before, after),
          snapshot: () => ({ selection: view.state.selection, scroll: view.scrollSnapshot() }),
          settled: () => settling
        }

        const first = leader()
        // A view opened beside another starts where that one is.
        const startFrom = takeStartingView(api.id)
        const start = startFrom === undefined ? undefined : (documentInPanel(startFrom)?.snapshot?.() as
          | { selection: EditorSelection; scroll: StateEffect<unknown> }
          | undefined)
        const startText = first ? first.text() : file.content
        view = new EditorView({
          parent: host.current,
          state: EditorState.create({
            doc: startText,
            selection: start && start.selection.main.to <= startText.length ? start.selection : undefined,
            extensions: [
              baseExtensions(),
              breakpointCompartment.of(breakpointGutter(openDocument.path)),
              kindCompartment.of(
                kindExtensions(
                  kind,
                  language,
                  modeOf(api.id),
                  titleExtension,
                  runExtensions,
                  'tab',
                  path
                )
              ),
              serverCompartment.of([]),
              notePath.of(() => openDocument.path),
              editMarker,
              problemReporter(openDocument),
              EditorView.updateListener.of((update) => {
                if (update.docChanged) {
                  if (host.current?.hidden) setRevision((value) => value + 1)
                  trackEdits(update, openDocument.path, kindRef.current)
                  fileEdited(openDocument.path)
                  if (ownSaver) ownSaver.markChanged()
                  else if (takingOver) takingOver.edited = true
                  else if (source && !update.transactions.some((transaction) => transaction.annotation(mirrored))) {
                    source.mirror?.(update.changes, update.startState.doc, update.state.doc)
                  }
                }
                if (update.focusChanged && view.hasFocus) noteFocus(openDocument)
                followers.notify(update)
                if (update.docChanged || update.selectionSet) {
                  updateStatus(openDocument, cursorStatus(update.state, lineBreakRef.current))
                }
              })
            ]
          })
        })
        if (start) view.dispatch({ effects: start.scroll })

        /** Follows the editor `next` from now on. */
        const follow = (next: OpenDocument): void => {
          stopFollowing?.()
          source = next
          borrowed = next.saver
          openDocument.follower = true
          setFollowing(true)
          replaceText(view, next.text(), true)
          stopFollowing = next.follow?.((changes, before, after) => applyChange(view, changes, before, after)) ?? null
        }

        /** Saves the file from now on, in place of the closing tab followed so far. */
        const takeOver = async (): Promise<void> => {
          const previous = source
          stopFollowing?.()
          stopFollowing = null
          source = null
          openDocument.follower = false
          takingOver = { edited: false }
          // Other views of the file follow this one now.
          documentChanged()
          let mtimeMs: number | null | undefined = previous?.saver.diskMtimeMs
          if (previous) {
            // What the closing tab had left to save is saved first, after the
            // takeover it may itself have been in the middle of; when edits are
            // not saved by themselves, they stay unsaved here instead.
            await previous.settled?.()
            if (getSettings().autoSave) await previous.saver.flush().catch(() => undefined)
            mtimeMs = previous.saver.diskMtimeMs
          } else {
            mtimeMs = await window.stemma.fs.mtime(openDocument.path).catch(() => undefined)
          }
          const edited = takingOver.edited || (previous?.saver.isDirty ?? false)
          takingOver = null
          ownSaver = makeSaver(mtimeMs ?? 0)
          borrowed = null
          if (disposed) {
            // The tab closed meanwhile: what was typed in it is saved before it goes.
            const saver = ownSaver
            if (edited) saver.markChanged()
            await saver.flush().catch(() => undefined)
            saver.dispose()
            finishClosing?.()
            return
          }
          setFollowing(false)
          if (edited) ownSaver.markChanged()
          updateStatus(openDocument, { saveState: ownSaver.currentState })
          // The file may have changed, or gone, meanwhile.
          void syncWithDisk(0)
        }

        if (first) {
          follow(first)
        } else {
          ownSaver = makeSaver(file.mtimeMs)
        }
        const unregister = registerDocument(openDocument)
        if (first) updateStatus(openDocument, { saveState: first.saver.currentState })
        // A view that starts where another is shows that cursor and selection from the start.
        updateStatus(openDocument, cursorStatus(view.state, lineBreakRef.current))
        // The editor followed may close, or another may become the one to follow.
        const stopWatching = subscribeStatus(() => {
          if (disposed || !openDocument.follower) return
          if (source && isRegistered(source) && !source.follower && source.path === openDocument.path) return
          const next = leader()
          if (next) follow(next)
          else settling = takeOver()
        })
        viewRef.current = view
        documentRef.current = openDocument
        followPath(view)
        connectServer(view)
        const stopFollowingServers = onServersChange(() => connectServer(view))
        setLoad({ kind: 'ready' })
        if (api.isActive) {
          if (host.current.hidden) noteFocus(openDocument)
          else view.focus()
        }

        cleanup = () => {
          stopFollowingServers()
          stopWatching()
          stopFollowing?.()
          viewRef.current = null
          documentRef.current = null
          const saver = ownSaver
          if (!saver && takingOver) {
            // Taking over from a closing tab: it goes once what was typed meanwhile is saved; see `takeOver`.
            openDocument.closing = true
            documentChanged()
            finishClosing = unregister
            view.destroy()
            return
          }
          if (!saver) {
            unregister()
            view.destroy()
            return
          }
          // When edits are not saved by themselves, another view of the file
          // that takes over keeps them unsaved, rather than this one saving them.
          const handOver =
            !getSettings().autoSave &&
            editorsAt(openDocument.path).some((other) => other !== openDocument && !other.closing && other.panelId !== undefined)
          // Another view of the file takes over from here.
          openDocument.closing = true
          documentChanged()
          if (handOver) {
            saver.dispose()
            unregister()
            view.destroy()
            return
          }
          // Save what is left before the panel goes away. The editor state
          // stays readable after the view is destroyed.
          void saver.flush().finally(() => {
            saver.dispose()
            unregister()
          })
          view.destroy()
        }
      } catch (error) {
        if (!disposed) setLoad({ kind: 'failed', message: describeError(error) })
      }
    })()

    return () => {
      disposed = true
      cleanup()
    }
    // Runs once on purpose: see the comment above this effect.
  }, [])

  // Follow a rename.
  useEffect(() => {
    if (viewRef.current) followPath(viewRef.current)
    // `followPath` reads the current path itself; `path` is what triggers it.
  }, [path])

  // Follow a switch of editing mode and the settings that change the editor.
  useEffect(() => {
    if (viewRef.current) configure(viewRef.current)
  }, [mode, showTitle, mergeMatchingTitle, noteLineNumbers, snippetsOn, codeCompletion, languageServices, checkSteps, checkUnits, valueScope, checkChemistry, showHeadingPath, focusOn, focusUnit, typewriterScroll])

  // A tab in the background is not in the page, so the language of its
  // buttons and labels is changed here.
  useEffect(() => {
    if (viewRef.current) retranslate(viewRef.current.dom)
  }, [locale])

  // Focus the editor when its tab becomes the active one.
  useEffect(() => {
    const subscription = api.onDidActiveChange((event) => {
      if (!event.isActive) return
      // A press inside the other pane's hover card can start a text selection.
      const view = viewRef.current
      if (view && !host.current?.hidden && !view.dom.querySelector('.cm-lsp-hover-tooltip:active')) view.focus()
      if (documentRef.current) noteFocus(documentRef.current)
    })
    return () => subscription.dispose()
  }, [api])

  useEffect(() => {
    api.setTitle(baseName(path))
  }, [api, path])

  const applyFormat = useCallback((id: string) => {
    documentRef.current?.edit((state) => applyFormatById(state, id, kindRef.current))
  }, [])
  /** The editor's own menu for a right-click on the text or beside it. */
  const openMenu = (event: React.MouseEvent<HTMLDivElement>): void => {
    const view = viewRef.current
    const target = event.target as HTMLElement
    // Fields, the note's title, the find bar and tooltips keep the system's menu.
    if (!view || event.defaultPrevented || target.closest('input, textarea, select, .cm-panels, .cm-tooltip')) return
    // Native selections in a rendered table or calculation have their own Copy menu.
    if (view.state.readOnly && target.closest('.cm-content [tabindex="-1"]') && window.getSelection()?.toString()) return
    const editable = target.closest('[contenteditable]:not([contenteditable="false"])')
    // A table cell being edited has the note's menu: the note's cursor is in the cell.
    if (editable && editable !== view.contentDOM && !editable.closest('.cm-table-cell-active')) return
    event.preventDefault()
    const beside = !view.contentDOM.contains(target)
    if (beside) view.focus()
    void showEditorMenu({ view, script: isJShellScript(currentPath()), kind: kindRef.current, tabId: api.id, beside })
  }

  const kind = fileKind(path)
  const view = load.kind === 'ready' ? viewRef.current : null
  const showingAlternate = alternate !== null && surface === alternate
  const barKind = kind === 'latex' || (kind === 'markdown' && !isReadingMode(mode)) ? kind : null

  return (
    <div
      className="editor-panel"
      data-path={path}
      data-kind={kind}
      data-save-state={shownSaveState}
      data-second-view={following || undefined}
      // Only notes have editing modes.
      data-mode={fileKind(path) === 'markdown' ? mode : undefined}
    >
      {shownSaveState === 'conflict' && (
        <SaveConflict path={path} reload={(content) => {
          lineBreakRef.current = detectLineBreak(content)
          if (viewRef.current) replaceText(viewRef.current, content)
        }} />
      )}
      {shownSaveState === 'error' && (
        <SaveIssue path={path}>
          <span>{t('editor.saveFailed', { message: saveError ?? '' })}</span>
          <button type="button" onClick={() => void documentRef.current?.saver.flush()}>
            {t('editor.retry')}
          </button>
        </SaveIssue>
      )}
      {load.kind === 'failed' && (
        <div className="editor-message">
          <p>{t('editor.cannotOpen', { name: baseName(path) })}</p>
          <p className="muted">{load.message}</p>
        </div>
      )}
      {alternate && view && (
        <div className="text-view-bar">
          <button type="button" className="text-view-source" aria-pressed={!showingAlternate} onClick={() => showSource()}>
            <CodeXml size={15} />{t('textView.source')}
          </button>
          <button type="button" className={'text-view-' + alternate} aria-pressed={showingAlternate} onClick={() => setSurface(alternate)}>
            {alternate === 'table' ? <Table2 size={15} /> : <Eye size={15} />}
            {t(alternate === 'table' ? 'textView.table' : 'textView.preview')}
          </button>
          {alternate === 'preview' && showingAlternate && <small>{t('textView.static')}</small>}
        </div>
      )}
      <div className="editor-body" hidden={load.kind === 'failed'}>
        <div className="editor-host" ref={host} onContextMenu={openMenu} hidden={showingAlternate} />
        {view && showingAlternate && (alternate === 'table'
          ? <DelimitedTable view={view} path={path} revision={revision} locale={locale} onSource={showSource} />
          : <HtmlPreview view={view} path={path} revision={revision} locale={locale} />)}
        {barKind && showFormatBar && load.kind === 'ready' && <FormatBar kind={barKind} onApply={applyFormat} />}
      </div>
    </div>
  )
}
