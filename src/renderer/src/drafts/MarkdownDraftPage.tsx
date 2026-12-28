import { NotebookPen } from 'lucide-react'
import { Compartment, EditorSelection, EditorState } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { MARKDOWN_DRAFT_PATH } from '../../../shared/drafts'
import { isTextNote } from '../../../shared/drawing'
import { draftNoteExtensions, editorBaseExtensions } from '../components/EditorPanel'
import { showEditorMenu } from '../editor/contextMenu'
import { replaceText } from '../editor/docSync'
import { languageSupport } from '../editor/languages'
import { notePath } from '../editor/notePath'
import { refreshCells } from '../editor/tableCells'
import { editDocument, registerScratchEditor } from '../editor/registry'
import { PanelEmpty } from '../panels/PanelHeader'
import { t, useLocale } from '../i18n'
import { useSettings } from '../settings'
import { carryLinks, followDraftFocus, markdownDraft, markdownDraftAppended } from './markdownDraft'
import type { DraftPageHandle, DraftPageProps } from './types'

/**
 * The Markdown draft: a note beside the one being written, edited as notes
 * are, with their math, snippets and checking. The commands of the menus
 * that act on the note in front, such as working out math or symbolic
 * math, act on the draft while it has the focus. What it holds can go into
 * the note in front, and a note's selection can be copied to its end.
 */
const MarkdownDraftPage = forwardRef<DraftPageHandle, DraftPageProps>(function MarkdownDraftPage({ activePath }, ref) {
  useLocale()
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const [ready, setReady] = useState(markdownDraft.loaded())
  const [empty, setEmpty] = useState(markdownDraft.isEmpty())
  const [selected, setSelected] = useState(false)
  /** What this page last kept: anything else came from the bar or another window. */
  const kept = useRef(markdownDraft.get())
  const kind = useRef(new Compartment()).current
  const language = useRef<Extension>([])
  const {
    editingMode,
    mathSnippets: snippetsOn,
    codeCompletion,
    languageServices,
    checkSteps,
    checkUnits,
    valueScope,
    checkChemistry
  } = useSettings()

  useImperativeHandle(ref, () => ({ focus: () => view.current?.focus() }), [])

  useEffect(() => {
    if (!ready) void markdownDraft.ready().then(() => setReady(true))
  }, [ready])

  useEffect(() => {
    if (!ready || !host.current) return
    const text = markdownDraft.get()
    kept.current = text
    setEmpty(markdownDraft.isEmpty())
    const editor = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: text,
        selection: { anchor: text.length },
        extensions: [
          editorBaseExtensions(),
          kind.of(draftNoteExtensions(language.current)),
          notePath.of(() => MARKDOWN_DRAFT_PATH),
          EditorView.updateListener.of((update) => {
            if (update.selectionSet || update.docChanged) setSelected(!update.state.selection.main.empty)
            if (!update.docChanged) return
            const next = update.state.doc.toString()
            kept.current = next
            markdownDraft.set(next)
            setEmpty(markdownDraft.isEmpty())
          })
        ]
      })
    })
    view.current = editor
    // The end, where the cursor is and where copied text goes, is what is shown.
    editor.dispatch({ effects: EditorView.scrollIntoView(text.length, { y: 'end' }) })
    void languageSupport('markdown').then((support) => {
      language.current = support
      if (view.current === editor) editor.dispatch({ effects: kind.reconfigure(draftNoteExtensions(support)) })
    })
    const stops = [
      followDraftFocus(editor.dom),
      // The commands that act on the note in front reach the draft by its name.
      registerScratchEditor(MARKDOWN_DRAFT_PATH, {
        edit(change) {
          const spec = change(editor.state)
          if (spec) editor.dispatch(spec)
          editor.focus()
        },
        text: () => editor.state.doc.toString(),
        view: () => editor
      }),
      // Cleared by the bar, changed in another window, or added to from a note.
      markdownDraft.subscribe(() => {
        setEmpty(markdownDraft.isEmpty())
        const next = markdownDraft.get()
        if (next === kept.current) return
        kept.current = next
        replaceText(editor, next)
      }),
      // What was added is at the end: show it.
      markdownDraftAppended.subscribe(() => {
        const end = editor.state.doc.length
        editor.dispatch({ selection: EditorSelection.cursor(end), effects: EditorView.scrollIntoView(end, { y: 'end' }) })
      })
    ]
    return () => {
      stops.forEach((stop) => stop())
      view.current = null
      editor.destroy()
    }
  }, [ready, kind])

  // The settings that change how a note is edited change the draft too.
  useEffect(() => {
    const editor = view.current
    if (!editor) return
    editor.dispatch({ effects: kind.reconfigure(draftNoteExtensions(language.current)) })
    // A table cell being edited takes the new settings too.
    refreshCells(editor)
  }, [kind, editingMode, snippetsOn, codeCompletion, languageServices, checkSteps, checkUnits, valueScope, checkChemistry])

  /** Puts the selection, or the whole draft, into the note in front at its cursor. */
  const insertIntoNote = (): void => {
    const editor = view.current
    if (!activePath || !editor) return
    const { from, to } = editor.state.selection.main
    const text = (from === to ? editor.state.doc.toString() : editor.state.sliceDoc(from, to)).replace(/\s+$/, '')
    if (text.trim() === '') return
    const insert = carryLinks(text, MARKDOWN_DRAFT_PATH, activePath)
    editDocument(activePath, (state) => {
      const range = state.selection.main
      return {
        changes: { from: range.from, to: range.to, insert },
        selection: { anchor: range.from + insert.length },
        scrollIntoView: true
      }
    })
  }

  /** The editor's own menu, as in a note, for a right-click on the text or beside it. */
  const openMenu = (event: React.MouseEvent<HTMLDivElement>): void => {
    const editor = view.current
    const target = event.target as HTMLElement
    if (!editor || event.defaultPrevented || target.closest('input, textarea, select, .cm-panels, .cm-tooltip')) return
    const editable = target.closest('[contenteditable]:not([contenteditable="false"])')
    // A table cell being edited has the draft's menu: the draft's cursor is in the cell.
    if (editable && editable !== editor.contentDOM && !editable.closest('.cm-table-cell-active')) return
    event.preventDefault()
    const beside = !editor.contentDOM.contains(target)
    if (beside) editor.focus()
    void showEditorMenu({ view: editor, kind: 'markdown', tabId: null, beside })
  }

  const noteInFront = activePath !== null && isTextNote(activePath)

  return (
    <div className="draft-markdown">
      <div className="draft-toolbar">
        <button
          type="button"
          className="draft-text-button"
          disabled={!noteInFront || empty}
          title={noteInFront ? t('drafts.markdown.insertHint') : t('drafts.noNote')}
          onClick={insertIntoNote}
        >
          {t(selected ? 'drafts.markdown.insertSelection' : 'drafts.markdown.insert')}
        </button>
      </div>
      {!ready && <p className="drafts-loading muted">{t('drafts.loading')}</p>}
      <div className="draft-writing">
        <div className="draft-markdown-editor" ref={host} onContextMenu={openMenu} />
        {ready && empty && <PanelEmpty icon={NotebookPen}>{t('drafts.markdown.empty')}</PanelEmpty>}
      </div>
    </div>
  )
})

export default MarkdownDraftPage
