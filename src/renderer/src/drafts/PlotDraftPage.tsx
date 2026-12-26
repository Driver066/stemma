import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { history, historyKeymap } from '@codemirror/commands'
import { Compartment, EditorSelection, EditorState } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { Decoration, drawSelection, EditorView, keymap } from '@codemirror/view'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { editorKeymap } from '../editor/editorKeymap'
import { isTextNote } from '../../../shared/drawing'
import { mathTypingCompletion } from '../editor/completion'
import { languageSupport } from '../editor/languages'
import { plotPreview } from '../editor/plotPreview'
import { editDocument } from '../editor/registry'
import { insertionStops, mathSnippets } from '../editor/snippets'
import { getActiveSnippets } from '../editor/snippets/active'
import { editorTheme } from '../editor/theme'
import { t, useLocale } from '../i18n'
import { getSettings, useSettings } from '../settings'
import { plotDraft } from './plotDraft'
import type { DraftPageHandle, DraftPageProps } from './types'

/**
 * The plot draft: the lines of a plot block, with the picture below them as
 * a note shows a block being edited: sliders, points under the pointer,
 * dragging and moving all work as there. The editor holds the block with
 * its fences, which are hidden and cannot be changed, so that the plot is
 * drawn by the same code as in a note.
 */

const OPEN = '```plot\n'
const CLOSE = '\n```'

/** Where the lines of the plot are in the editor's text, between the fences. */
function inner(state: EditorState): { from: number; to: number } {
  return { from: OPEN.length, to: Math.max(OPEN.length, state.doc.length - CLOSE.length) }
}

/** The fences: hidden, kept as they are, and never under the cursor. */
const fences: Extension = [
  EditorView.decorations.compute(['doc'], (state) => {
    const { from, to } = inner(state)
    return Decoration.set([
      Decoration.replace({ block: true }).range(0, from - 1),
      Decoration.replace({ block: true }).range(to + 1, state.doc.length)
    ])
  }),
  // The fences with the line breaks that part them from the lines: a change there is dropped, while typing right
  // after the opening fence or right before the closing one still goes in.
  EditorState.changeFilter.of((tr) => {
    const { from, to } = inner(tr.startState)
    return [0, from, to, tr.startState.doc.length]
  }),
  EditorState.transactionFilter.of((tr) => {
    if (!tr.selection && !tr.docChanged) return tr
    const { from, to } = inner(tr.state)
    const selection = tr.state.selection
    const clamp = (at: number): number => Math.min(to, Math.max(from, at))
    if (selection.ranges.every((range) => clamp(range.anchor) === range.anchor && clamp(range.head) === range.head)) return tr
    return [tr, { selection: EditorSelection.create(selection.ranges.map((range) => EditorSelection.range(clamp(range.anchor), clamp(range.head))), selection.mainIndex), sequential: true }]
  })
]

const PlotDraftPage = forwardRef<DraftPageHandle, DraftPageProps>(function PlotDraftPage({ activePath }, ref) {
  useLocale()
  const placeholder = t('drafts.plot.placeholder')
  const { mathSnippets: snippetsOn, codeCompletion } = useSettings()
  const typing = useRef(new Compartment()).current
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const [empty, setEmpty] = useState(plotDraft.isEmpty())
  /** What this page last kept: anything else came from the bar, which cleared the draft. */
  const kept = useRef(plotDraft.text())

  useImperativeHandle(ref, () => ({ focus: () => view.current?.focus() }), [])

  useEffect(() => {
    const language = new Compartment()
    const text = plotDraft.text()
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: OPEN + text + CLOSE,
        selection: { anchor: OPEN.length + text.length },
        extensions: [
          history(),
          drawSelection(),
          EditorState.allowMultipleSelections.of(true),
          closeBrackets(),
          keymap.of([...closeBracketsKeymap, ...editorKeymap, ...historyKeymap]),
          typing.of([]),
          EditorView.lineWrapping,
          language.of([]),
          editorTheme(false),
          plotPreview,
          fences,
          EditorView.updateListener.of((update) => {
            if (!update.docChanged) return
            const { from, to } = inner(update.state)
            const next = update.state.sliceDoc(from, to)
            kept.current = next
            plotDraft.setText(next)
            setEmpty(plotDraft.isEmpty())
          })
        ]
      })
    })
    view.current = editor
    // The fences are found by the Markdown parser, as in a note.
    void languageSupport('markdown').then((support) => {
      if (view.current === editor) editor.dispatch({ effects: language.reconfigure(support) })
    })
    // Cleared by the bar: the lines go.
    const stop = plotDraft.subscribe(() => {
      setEmpty(plotDraft.isEmpty())
      if (plotDraft.text() === kept.current) return
      kept.current = plotDraft.text()
      const { from, to } = inner(editor.state)
      editor.dispatch({ changes: { from, to, insert: kept.current }, filter: false })
    })
    return () => {
      stop()
      view.current = null
      editor.destroy()
    }
  }, [typing])

  useEffect(() => {
    view.current?.dispatch({
      effects: typing.reconfigure([
        // The hidden plot fences keep the document nonempty, so the usual
        // CodeMirror placeholder cannot tell when the input line is blank.
        EditorView.contentAttributes.of({ 'aria-placeholder': placeholder }),
        snippetsOn ? mathSnippets(() => getActiveSnippets().compiled, getSettings) : insertionStops(),
        codeCompletion ? mathTypingCompletion() : []
      ])
    })
  }, [typing, snippetsOn, codeCompletion, placeholder])

  /** Puts the plot block into the note in front, at the cursor. */
  const insertIntoNote = (): void => {
    if (!activePath) return
    const text = plotDraft.text()
    editDocument(activePath, (state) => {
      const { from, to } = state.selection.main
      const line = state.doc.lineAt(from)
      const before = from === line.from ? '' : '\n'
      const block = `${before}\`\`\`plot\n${text}\n\`\`\`\n`
      return { changes: { from, to, insert: block }, selection: { anchor: from + block.length }, scrollIntoView: true }
    })
  }
  const canInsert = activePath !== null && isTextNote(activePath) && !empty

  return (
    <div className="draft-plot">
      <div className="draft-toolbar">
        <button
          type="button"
          className="draft-text-button"
          disabled={!canInsert}
          title={activePath !== null && isTextNote(activePath) ? t('drafts.plot.insertHint') : t('drafts.noNote')}
          onClick={insertIntoNote}
        >
          {t('drafts.plot.insert')}
        </button>
      </div>
      <div className="draft-plot-editor" data-empty={empty || undefined} ref={host} />
    </div>
  )
})

export default PlotDraftPage
