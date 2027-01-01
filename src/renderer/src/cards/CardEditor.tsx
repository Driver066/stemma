import { Compartment, EditorState, StateField } from '@codemirror/state'
import type { Range } from '@codemirror/state'
import { Decoration, EditorView, placeholder } from '@codemirror/view'
import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { gaps } from '../../../shared/studyCards'
import { cardNoteExtensions, editorBaseExtensions } from '../components/EditorPanel'
import { showEditorMenu } from '../editor/contextMenu'
import { mirrored, replaceText } from '../editor/docSync'
import { markdownSupport } from '../editor/languages'
import { notePath } from '../editor/notePath'
import { readingField, setReading } from '../editor/reading'
import { useSettings } from '../settings'

/** The answer stays editable. Only the numbered delimiters are atomic. */
function blankMarks(state: EditorState) {
  const marks: Range<Decoration>[] = []
  const hidden: Range<Decoration>[] = []
  for (const gap of gaps(state.doc.toString())) {
    const end = gap.to - 2, start = end - gap.text.length
    hidden.push(Decoration.replace({}).range(gap.from, start), Decoration.replace({}).range(end, gap.to))
    marks.push(Decoration.mark({ class: 'card-blank' }).range(start, end))
  }
  return { marks: Decoration.set(marks), hidden: Decoration.set(hidden) }
}

const blanks = StateField.define({
  create: blankMarks,
  update: (current, tr) => tr.docChanged ? blankMarks(tr.state) : current,
  provide: (field) => [
    EditorView.decorations.from(field, (v) => v.marks),
    EditorView.decorations.from(field, (v) => v.hidden),
    EditorView.atomicRanges.of((view) => view.state.field(field).hidden)
  ]
})

interface Props {
  label: string
  value: string
  source?: string
  hint?: string
  cloze?: boolean
  editorRef?: RefObject<EditorView | null>
  change: (value: string) => void
}

/** A note field has its own selection and history, independent of the source tab. */
export function CardEditor({ label, value, source, hint, cloze, editorRef, change }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const local = useRef<EditorView | null>(null)
  const view = editorRef ?? local
  const current = useRef({ value, source, change })
  const config = useRef(new Compartment()).current
  const { editingMode, mathSnippets, codeCompletion, languageServices, checkSteps, checkUnits, checkChemistry, valueScope } = useSettings()

  useLayoutEffect(() => {
    current.current = { value, source, change }
    if (view.current) replaceText(view.current, value, true)
  }, [value, source, change, view])

  useLayoutEffect(() => {
    if (!host.current) return
    const editor = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: current.current.value,
        extensions: [
          editorBaseExtensions(true),
          config.of([]),
          notePath.of(() => current.current.source ?? ''),
          EditorView.contentAttributes.of({ 'aria-label': label }),
          hint ? placeholder(hint) : [],
          readingField.init(() => true),
          EditorView.focusChangeEffect.of((_, focused) => setReading.of(!focused)),
          // Like a link preview, refresh the markers and formula tooltip
          // even if focus moved without changing the cursor position.
          EditorState.transactionFilter.of((tr) =>
            tr.effects.some((e) => e.is(setReading)) ? [tr, { selection: tr.newSelection }] : tr),
          cloze ? blanks : [],
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !update.transactions.some((tr) => tr.annotation(mirrored))) {
              current.current.change(update.state.doc.toString())
            }
          })
        ]
      })
    })
    view.current = editor
    return () => {
      view.current = null
      editor.destroy()
    }
  }, [view, label, hint, cloze, config])

  useLayoutEffect(() => {
    view.current?.dispatch({ effects: config.reconfigure(cardNoteExtensions(markdownSupport())) })
  }, [view, label, hint, cloze, config, editingMode, mathSnippets, codeCompletion, languageServices,
    checkSteps, checkUnits, checkChemistry, valueScope])

  return <div className="card-editor" ref={host} onContextMenu={(event) => {
    const editor = view.current
    if (!editor || event.defaultPrevented || (event.target as Element).closest('input, textarea, select, .cm-tooltip')) return
    event.preventDefault()
    void showEditorMenu({ view: editor, kind: 'markdown', tabId: null, beside: !editor.contentDOM.contains(event.target as Node) })
  }} />
}
