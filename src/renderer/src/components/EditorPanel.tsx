import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit
} from '@codemirror/language'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
import { EditorState } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import {
  drawSelection,
  dropCursor,
  EditorView,
  highlightActiveLineGutter,
  keymap,
  lineNumbers
} from '@codemirror/view'
import type { IDockviewPanelProps } from 'dockview-react'
import { useEffect, useRef, useState } from 'react'
import { fileKind, isProse, languageSupport } from '../editor/languages'
import { detectLineBreak } from '../editor/lineBreaks'
import type { LineBreak } from '../editor/lineBreaks'
import { registerSaver } from '../editor/registry'
import { DocumentSaver } from '../editor/saver'
import type { SaveState } from '../editor/saver'
import { editorTheme } from '../editor/theme'
import { baseName, describeError } from '../errors'
import { t } from '../i18n'

/** Edits are saved this long after the last keystroke. */
const AUTOSAVE_DELAY_MS = 1200

type LoadState = { kind: 'loading' } | { kind: 'ready' } | { kind: 'failed'; message: string }

function editorExtensions(prose: boolean, language: Extension): Extension[] {
  return [
    history(),
    drawSelection(),
    dropCursor(),
    EditorState.allowMultipleSelections.of(true),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    highlightSelectionMatches(),
    search({ top: true }),
    EditorState.tabSize.of(4),
    indentUnit.of('    '),
    prose
      ? EditorView.lineWrapping
      : [lineNumbers(), highlightActiveLineGutter(), foldGutter(), keymap.of(foldKeymap)],
    keymap.of([
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...historyKeymap,
      ...searchKeymap,
      indentWithTab
    ]),
    language,
    editorTheme(prose)
  ]
}

export function EditorPanel({ params, api }: IDockviewPanelProps<{ path: string }>) {
  const { path } = params
  const host = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const saverRef = useRef<DocumentSaver | null>(null)
  // The line ending of the file on disk. The editor works with plain "\n".
  const lineBreakRef = useRef<LineBreak>('\n')
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' })
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    let disposed = false
    let cleanup = (): void => undefined

    void (async () => {
      try {
        const kind = fileKind(path)
        const [file, language] = await Promise.all([
          window.stemma.fs.read(path),
          languageSupport(kind)
        ])
        if (disposed || !host.current) return
        lineBreakRef.current = detectLineBreak(file.content)

        let view: EditorView
        const saver = new DocumentSaver({
          getContent: () => view.state.doc.sliceString(0, undefined, lineBreakRef.current),
          write: (content, expectedMtimeMs) => window.stemma.fs.write(path, content, expectedMtimeMs),
          mtimeMs: file.mtimeMs,
          delayMs: AUTOSAVE_DELAY_MS,
          onStateChange: (state, message) => {
            setSaveState(state)
            setSaveError(message ?? null)
          }
        })
        view = new EditorView({
          parent: host.current,
          state: EditorState.create({
            doc: file.content,
            extensions: [
              editorExtensions(isProse(kind), language),
              EditorView.updateListener.of((update) => {
                if (update.docChanged) saver.markChanged()
              })
            ]
          })
        })
        const unregister = registerSaver(path, saver)
        viewRef.current = view
        saverRef.current = saver
        setLoad({ kind: 'ready' })

        cleanup = () => {
          viewRef.current = null
          saverRef.current = null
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
  }, [path])

  // Focus the editor when its tab becomes the active one.
  useEffect(() => {
    const subscription = api.onDidActiveChange((event) => {
      if (event.isActive) viewRef.current?.focus()
    })
    return () => subscription.dispose()
  }, [api])

  const unsaved = saveState !== 'saved'
  useEffect(() => {
    api.setTitle(unsaved ? `${baseName(path)} •` : baseName(path))
  }, [api, path, unsaved])

  const reloadFromDisk = async (): Promise<void> => {
    const view = viewRef.current
    const saver = saverRef.current
    if (!view || !saver) return
    try {
      const file = await window.stemma.fs.read(path)
      lineBreakRef.current = detectLineBreak(file.content)
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: file.content } })
      saver.reloaded(file.mtimeMs)
    } catch (error) {
      setSaveError(describeError(error))
    }
  }

  return (
    <div className="editor-panel" data-path={path} data-save-state={saveState}>
      {saveState === 'conflict' && (
        <div className="editor-banner" role="alert">
          <span>{t('editor.conflict')}</span>
          <button type="button" onClick={() => void reloadFromDisk()}>
            {t('editor.reload')}
          </button>
          <button type="button" onClick={() => void saverRef.current?.overwrite()}>
            {t('editor.keepMine')}
          </button>
        </div>
      )}
      {saveState === 'error' && (
        <div className="editor-banner" role="alert">
          <span>{t('editor.saveFailed', { message: saveError ?? '' })}</span>
          <button type="button" onClick={() => void saverRef.current?.flush()}>
            {t('editor.retry')}
          </button>
        </div>
      )}
      {load.kind === 'failed' && (
        <div className="editor-message">
          <p>{t('editor.cannotOpen', { name: baseName(path) })}</p>
          <p className="muted">{load.message}</p>
        </div>
      )}
      <div className="editor-host" ref={host} hidden={load.kind === 'failed'} />
    </div>
  )
}
