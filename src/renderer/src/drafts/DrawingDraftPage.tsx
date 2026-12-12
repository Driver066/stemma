import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { drawingName, isEmptyScene, isTextNote, serializeScene } from '../../../shared/drawing'
import type { DrawingScene } from '../../../shared/drawing'
import { DrawingCanvas } from '../drawing/DrawingCanvas'
import { saveAttachments } from '../editor/attachments'
import { editDocument } from '../editor/registry'
import { describeError } from '../errors'
import { notices } from '../fileOps'
import { t, useLocale } from '../i18n'
import { drawingDraft } from './drawingDraft'
import type { DraftPageHandle, DraftPageProps } from './types'

/**
 * The drawing draft: an Excalidraw board in the scratchpad, for a sketch
 * that needs no file. What is drawn is kept as the draft at each change,
 * and it can go into the note in front: saved as a drawing file in the
 * note's attachment folder and embedded at the cursor.
 */
const DrawingDraftPage = forwardRef<DraftPageHandle, DraftPageProps>(function DrawingDraftPage({ activePath }, ref) {
  useLocale()
  const [ready, setReady] = useState(drawingDraft.loaded())
  /** Counts the times the board starts over, as when the bar clears the draft. */
  const [round, setRound] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  /** What this page last kept as the draft: anything else came from the bar or another window. */
  const kept = useRef<DrawingScene | null>(null)
  const [empty, setEmpty] = useState(drawingDraft.isEmpty())

  useImperativeHandle(ref, () => ({ focus: () => root.current?.querySelector<HTMLElement>('.excalidraw')?.focus() }), [])

  useEffect(() => {
    if (!ready) void drawingDraft.ready().then(() => setReady(true))
  }, [ready])

  useEffect(
    () =>
      drawingDraft.subscribe(() => {
        setEmpty(drawingDraft.isEmpty())
        if (drawingDraft.get() === kept.current) return
        // Cleared, or changed in another window: the board starts over with it.
        kept.current = drawingDraft.get()
        setRound((value) => value + 1)
      }),
    []
  )

  const changed = (scene: DrawingScene): void => {
    kept.current = scene
    drawingDraft.set(scene)
  }

  /** Saves the board as a drawing beside the note in front and embeds it at the cursor. */
  const insertIntoNote = async (): Promise<void> => {
    const scene = drawingDraft.get()
    if (!activePath || !isTextNote(activePath) || isEmptyScene(scene)) return
    try {
      const data = new TextEncoder().encode(serializeScene(scene))
      const [saved] = await saveAttachments([{ name: drawingName(new Date()), data }], activePath)
      if (!saved) return
      editDocument(activePath, (state) => {
        const { from, to } = state.selection.main
        const line = state.doc.lineAt(from)
        const text = `${from === line.from ? '' : '\n'}${saved.link}\n`
        return { changes: { from, to, insert: text }, selection: { anchor: from + text.length }, scrollIntoView: true }
      })
    } catch (error) {
      notices.publish(describeError(error))
    }
  }

  const canInsert = activePath !== null && isTextNote(activePath) && !empty

  return (
    <div className="draft-drawing" ref={root}>
      <div className="draft-toolbar">
        <button
          type="button"
          className="draft-text-button"
          disabled={!canInsert}
          title={activePath !== null && isTextNote(activePath) ? t('drafts.drawing.insertHint') : t('drafts.noNote')}
          onClick={() => void insertIntoNote()}
        >
          {t('drafts.drawing.insert')}
        </button>
      </div>
      <div className="drawing-panel draft-drawing-board">
        {!ready ? (
          <p className="muted drawing-message">{t('drawing.loading')}</p>
        ) : (
          <DrawingCanvas key={round} initial={drawingDraft.get()} onChange={changed} />
        )}
      </div>
    </div>
  )
})

export default DrawingDraftPage
