import { alerts } from '../notifications'
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import type { IDockviewPanelProps } from 'dockview-react'
import { useEffect, useRef, useState } from 'react'
import { drawingFileIds, embeddedFormula, formulaEntry, writeDrawing } from '../../../shared/drawing'
import type { DrawingDocument, DrawingScene, EmbeddedFile } from '../../../shared/drawing'
import { pastedImageName, wikiTargetFor } from '../../../shared/links'
import { baseName } from '../../../shared/paths'
import { describeError } from '../errors'
import { saveAttachments } from '../editor/attachments'
import { addSaver } from '../editor/registry'
import { ViewerAutosave } from '../editor/viewerAutosave'
import { diskChanges } from '../fileOps'
import { t, useLocale } from '../i18n'
import { workspaceFiles } from '../links/fileIndex'
import { DrawingCanvas } from './DrawingCanvas'
import { changedDrawing } from './changedDrawing'
import { fromText } from './excalidraw'
import type { LoadedDrawing } from './excalidraw'

/**
 * A drawing in a tab of its own: an Excalidraw board, saved to its file a
 * moment after each change, in the kind of file it was (Excalidraw's JSON,
 * or Obsidian's `.excalidraw.md`). A change made to the file elsewhere,
 * such as in Obsidian or another window, shows here while nothing is
 * waiting to be saved.
 */

type Props = IDockviewPanelProps<{ path: string }>

const SAVE_DELAY_MS = 600

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
  'image/avif': 'avif'
}

function bytesOf(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export function DrawingPanel({ params, api }: Props) {
  useLocale()
  const { path } = params
  const [loaded, setLoaded] = useState<LoadedDrawing | { failed: string } | null>(null)
  const document = useRef<DrawingDocument | null>(null)
  const scene = useRef<DrawingScene | null>(null)
  const canvas = useRef<{ board: ExcalidrawImperativeAPI; settle: (scene: DrawingScene) => void } | null>(null)
  const mtime = useRef(0)
  /** The text last written to or read from the file. */
  const text = useRef<string | null>(null)
  const saving = useRef<Promise<void>>(Promise.resolve())
  const failed = useRef(false)
  /** Whether what is drawn is not in the file yet: waiting, being saved, or refused. */
  const dirty = useRef(false)

  const pathNow = (): string => (api.getParameters() as { path?: string } | undefined)?.path ?? path

  useEffect(() => {
    api.setTitle(baseName(path))
  }, [api, path])

  useEffect(() => {
    let current = true
    window.stemma.fs
      .read(path)
      .then(async (file) => {
        const drawing = await fromText(path, file.content)
        if (!current) return
        document.current = drawing.document
        scene.current = drawing.scene
        mtime.current = file.mtimeMs
        text.current = file.content
        setLoaded(drawing)
      })
      .catch((error: unknown) => current && setLoaded({ failed: describeError(error) }))
    return () => {
      current = false
    }
    // Read once: a rename keeps what is drawn.
  }, [])

  /**
   * Pictures put on an Obsidian drawing become files of the vault, as the
   * plugin keeps them, rather than going into the note as text.
   */
  const savePictures = async (target: string, kind: DrawingDocument, drawn: DrawingScene): Promise<EmbeddedFile[]> => {
    if (kind.kind !== 'obsidian' || !kind.obsidian) return []
    const known = new Set(kind.obsidian.embedded.map((file) => file.id))
    const used = drawingFileIds(drawn)
    // A formula is named by its LaTeX, as the plugin keeps formulas, and set again when read.
    const formulas = new Map<string, string>()
    for (const element of drawn.elements) {
      if (element.type !== 'image' || element.isDeleted === true) continue
      const latex = (element.customData as { latex?: unknown } | undefined)?.latex
      if (typeof latex === 'string') formulas.set(String(element.fileId), latex)
    }
    const added: EmbeddedFile[] = []
    for (const [id, file] of Object.entries(drawn.files)) {
      if (known.has(id) || !used.has(id)) continue
      const latex = formulas.get(id)
      if (latex !== undefined) {
        added.push({ id, written: formulaEntry(latex) })
        continue
      }
      const extension = EXTENSIONS[file.mimeType] ?? 'png'
      const [saved] = await saveAttachments([{ name: pastedImageName(new Date(), extension), data: bytesOf(file.dataURL) }], target)
      if (!saved) throw new Error(t('drawing.cannotSavePicture'))
      // Remember attachments so they are only written once. New formulas
      // come from the live elements on each save, including undo and redo.
      kind.obsidian.embedded.push({ id, written: `[[${wikiTargetFor(saved.path, workspaceFiles())}]]` })
    }
    return added
  }

  const write = async (): Promise<void> => {
    const kind = document.current
    const drawn = scene.current
    if (!kind || !drawn) return
    const target = pathNow()
    try {
      const formulas = await savePictures(target, kind, drawn)
      const next = writeDrawing(kind, drawn, formulas)
      // Saved, unless more was drawn meanwhile, which a later save takes.
      const saved = (): void => {
        failed.current = false
        if (scene.current === drawn) dirty.current = false
      }
      if (next === text.current) return saved()
      const result = await window.stemma.fs.write(target, next, mtime.current)
      if (result.ok) {
        mtime.current = result.mtimeMs
        text.current = next
        saved()
      } else {
        failed.current = true
        alerts.publish(t('drawing.saveConflict', { file: baseName(target) }))
      }
    } catch (error) {
      failed.current = true
      alerts.publish(t('drawing.saveFailed', { file: baseName(target), error: describeError(error) }))
    }
  }

  // One save at a time, each after the one before, so that the file ends as drawn last.
  const save = (): Promise<void> => {
    autosave.cancel()
    saving.current = saving.current.then(write)
    return saving.current
  }
  const [autosave] = useState(() => new ViewerAutosave(SAVE_DELAY_MS, save))

  useEffect(() => {
    // Before the window closes or another folder opens, what is drawn is saved, and the file named if it could not be.
    const removeSaver = addSaver(async () => {
      autosave.cancel()
      await saving.current
      // Tried again if a save before failed, which may work now.
      if (dirty.current) await save()
      return failed.current ? [pathNow()] : []
    }, {
      path: pathNow,
      autosave,
      settled: () => saving.current,
      revision: () => dirty.current ? autosave.editCount : undefined
    })
    return () => {
      removeSaver()
      // What is not saved yet is saved when the tab closes.
      if (!autosave.paused && (autosave.pending || dirty.current)) void save()
    }
  }, [])

  // Changed elsewhere: shown here, unless a change of this tab's is still to be saved, which then wins.
  useEffect(() => {
    let generation = 0
    const unsubscribe = diskChanges.subscribe((paths, notifiedTime) => {
      const target = pathNow()
      if (!paths.some((changed) => changed === '' || changed === target)) return
      const run = ++generation
      void (async () => {
        // An edit or a newer notification invalidates every pending read,
        // including one waiting for a previous save or for embedded pictures.
        const saved = saving.current
        // The index may have checked before a pending save reached disk.
        // In that case check again after the write, never against its old time.
        const check = dirty.current ? window.stemma.fs : { mtime: notifiedTime, read: window.stemma.fs.read }
        await saved
        const basis = text.current === null ? null : mtime.current
        const current = (): boolean => run === generation && pathNow() === target && saved === saving.current &&
          !dirty.current && (basis === null || mtime.current === basis)
        const file = await changedDrawing(check, target, basis, current)
        if (!file || !current()) return
        if (file.content === text.current) {
          // A sync tool may replace the file with an identical copy.
          mtime.current = file.mtimeMs
          return
        }
        const drawing = await fromText(target, file.content).catch(() => null)
        if (!drawing || !current()) return
        document.current = drawing.document
        scene.current = drawing.scene
        mtime.current = file.mtimeMs
        text.current = file.content
        if (!canvas.current) {
          // The board is still loading: it starts with this version.
          setLoaded(drawing)
          return
        }
        const { board, settle } = canvas.current
        // Shown as it is in the file, and not saved again for that.
        settle(drawing.scene)
        board.addFiles(Object.values(drawing.scene.files) as never)
        board.updateScene({
          elements: drawing.scene.elements as never,
          appState: {
            viewBackgroundColor: drawing.scene.appState.viewBackgroundColor ?? '#ffffff',
            // The grid as the file has it, so that the next save keeps it.
            ...(['gridModeEnabled', 'gridSize', 'gridStep'] as const).reduce<Record<string, unknown>>((kept, key) => {
              if (drawing.scene.appState[key] !== undefined) kept[key] = drawing.scene.appState[key]
              return kept
            }, {})
          } as never
        })
      })()
    })
    return () => {
      generation++
      unsubscribe()
    }
  }, [])

  const changed = (next: DrawingScene): void => {
    scene.current = next
    dirty.current = true
    autosave.changed()
  }

  return (
    <div className="drawing-panel" data-path={path}>
      {loaded === null ? (
        <p className="muted drawing-message">{t('drawing.loading')}</p>
      ) : 'failed' in loaded ? (
        <p className="muted drawing-message" role="alert">
          {t('drawing.cannotOpen', { file: baseName(path), error: loaded.failed })}
        </p>
      ) : (
        <DrawingCanvas
          initial={loaded.scene}
          onChange={changed}
          onReady={(board, settle) => (canvas.current = { board, settle })}
          linksFrom={path}
          formulaOf={(fileId) => {
            const entry = document.current?.obsidian?.embedded.find((file) => file.id === fileId)
            return entry ? embeddedFormula(entry.written) : null
          }}
        />
      )}
    </div>
  )
}
