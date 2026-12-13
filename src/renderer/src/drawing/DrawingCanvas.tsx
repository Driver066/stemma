import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import { Moon, Sigma, Sun } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { DrawingScene } from '../../../shared/drawing'
import { findWikiLinks } from '../../../shared/links'
import { describeError } from '../errors'
import { t, useLocale } from '../i18n'
import { openWikiLink } from '../links/openLink'
import { drawingLook, drawsDark, subscribeTheme } from '../theme'
import { loadExcalidraw } from './excalidraw'
import { FormulaDialog } from './FormulaDialog'
import { formulaPicture } from './formulaPicture'
import { notices } from '../fileOps'
import type { ExcalidrawModule } from './excalidraw'

/**
 * Excalidraw's board, in the app's look and language, for a drawing file's
 * tab and the scratchpad's drawing page. It tells of each change to what
 * is drawn, not of moves of the view or the selection.
 */

export interface DrawingCanvasProps {
  /** What the board starts with. Read once: a new scene goes in through the handle. */
  initial: DrawingScene
  onChange(scene: DrawingScene): void
  /**
   * Hands over the board, and a way to say that a scene put on it through
   * the handle is no change of the user's.
   */
  onReady?(api: ExcalidrawImperativeAPI, settle: (scene: DrawingScene) => void): void
  /** The note whose links a link on the board is read from, as Obsidian reads them. */
  linksFrom?: string
  /**
   * The LaTeX of a formula picture on the board that its element does not
   * say itself, as for the formulas of an Obsidian drawing, by the picture's id.
   */
  formulaOf?(fileId: string): string | null
}

/** What a formula picture's element keeps of it: its LaTeX, and the width it was set at, to keep its scale when changed. */
interface FormulaData {
  latex: string
  formulaWidth?: number
}

/** A new id for a picture on a board, as Excalidraw makes them. */
function pictureId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(20))
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** The elements still on the board, by id, to know a scene again after Excalidraw has taken it in. */
function idsOf(elements: readonly unknown[]): string {
  return (elements as { id: string; isDeleted?: boolean }[])
    .filter((element) => element.isDeleted !== true)
    .map((element) => element.id)
    .sort()
    .join(' ')
}

/** What of the board's settings is kept in the file. */
interface KeptState {
  viewBackgroundColor?: unknown
  gridModeEnabled?: unknown
  gridSize?: unknown
  gridStep?: unknown
}

/** What a scene's change shows in: its elements, its pictures, its background and its grid. */
function changeKey(module: ExcalidrawModule, elements: readonly unknown[], files: object, state: KeptState): string {
  const kept = [state.viewBackgroundColor, state.gridModeEnabled, state.gridSize, state.gridStep].map(String).join(':')
  return `${module.hashElementsVersion(elements as never)}:${Object.keys(files).length}:${kept}`
}

/**
 * Measures the text on the board again, now that its fonts are in. A
 * drawing written elsewhere, by hand or where other fonts were measured,
 * may give its text a box too small for these fonts, and the board cuts
 * the text at the box's edge. The new sizes are no change of the user's:
 * `settle` is told of the scene first, so that only opening a drawing
 * writes nothing.
 */
function fitTexts(module: ExcalidrawModule, api: ExcalidrawImperativeAPI, settle: (scene: DrawingScene) => void): void {
  const elements = api.getSceneElementsIncludingDeleted()
  const editing = api.getAppState().editingTextElement?.id
  const fitted = new Map(module.restoreElements(elements, null, { repairBindings: true, refreshDimensions: true }).map((element) => [element.id, element]))
  let changed = false
  const next = elements.map((element) => {
    if (element.type !== 'text' || element.isDeleted || element.id === editing) return element
    const fit = fitted.get(element.id)
    if (!fit || fit.type !== 'text') return element
    if (Math.abs(fit.width - element.width) < 0.5 && Math.abs(fit.height - element.height) < 0.5 && fit.text === element.text) return element
    changed = true
    return module.newElementWith(element, { x: fit.x, y: fit.y, width: fit.width, height: fit.height, text: fit.text })
  })
  if (!changed) return
  const state = api.getAppState()
  settle({
    elements: next as unknown as Record<string, unknown>[],
    appState: { viewBackgroundColor: state.viewBackgroundColor, gridSize: state.gridSize, gridStep: state.gridStep, gridModeEnabled: state.gridModeEnabled },
    files: api.getFiles() as unknown as DrawingScene['files']
  })
  api.updateScene({ elements: next, captureUpdate: module.CaptureUpdateAction.NEVER })
}

export function DrawingCanvas({ initial, onChange, onReady, linksFrom, formulaOf }: DrawingCanvasProps) {
  const locale = useLocale()
  // Dark in the dark look unless the settings keep boards light; the button on the board switches this one.
  const look = useSyncExternalStore(subscribeTheme, drawingLook)
  const [darkChoice, setDarkChoice] = useState<boolean | null>(null)
  const dark = darkChoice ?? drawsDark()
  // A change of the look, or of the setting, goes for every board again, even when boards open as before.
  useEffect(() => setDarkChoice(null), [look])
  const [module, setModule] = useState<ExcalidrawModule | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  /** The key of what was last told of, or null until the scene put on the board shows there. */
  const last = useRef<string | null>(null)
  /** The scene put on the board, at the start or through the handle, which is no change. */
  const expected = useRef<DrawingScene>(initial)
  const board = useRef<ExcalidrawImperativeAPI | null>(null)
  // Until the board is there, a newer scene to start with replaces the one given first.
  if (board.current === null) expected.current = initial
  const changed = useRef(onChange)
  changed.current = onChange
  /** Says that a scene put on the board through the handle is no change of the user's. */
  const settle = (scene: DrawingScene): void => {
    expected.current = scene
    last.current = null
  }
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null)
  /** The formula being written: new, or the selected element's, by its id. */
  const [formula, setFormula] = useState<{ tex: string; element: string | null } | null>(null)

  /** The formula picture selected on the board, alone, and its LaTeX. */
  const selectedFormula = (): { tex: string; element: string } | null => {
    if (!api) return null
    const ids = Object.keys(api.getAppState().selectedElementIds).filter((id) => api.getAppState().selectedElementIds[id])
    if (ids.length !== 1) return null
    const element = api.getSceneElements().find((each) => each.id === ids[0])
    if (!element || element.type !== 'image' || !element.fileId) return null
    const data = element.customData as Partial<FormulaData> | undefined
    const tex = typeof data?.latex === 'string' ? data.latex : (formulaOf?.(element.fileId) ?? null)
    return tex === null ? null : { tex, element: element.id }
  }

  /** Puts the formula on the board, or changes the selected one, as a picture. */
  const placeFormula = async (tex: string, elementId: string | null): Promise<void> => {
    if (!api || !module) return
    let picture
    try {
      picture = await formulaPicture(tex)
    } catch (error) {
      notices.publish(t('drawing.formulaFailed', { error: describeError(error) }))
      return
    }
    const fileId = pictureId()
    api.addFiles([{ id: fileId, mimeType: 'image/svg+xml', dataURL: picture.dataURL, created: Date.now() }] as never)
    const elements = api.getSceneElementsIncludingDeleted()
    const old = elementId === null ? undefined : elements.find((element) => element.id === elementId)
    const customData: FormulaData = { latex: tex, formulaWidth: picture.width }
    let next
    let placed: string
    if (old && old.type === 'image') {
      // Changed in place, at the scale it was drawn at.
      const before = (old.customData as Partial<FormulaData> | undefined)?.formulaWidth
      // A formula set elsewhere, as by Obsidian, keeps its height.
      const scale = before ? old.width / before : old.height / Math.max(1, picture.height)
      next = elements.map((element) =>
        element.id === old.id
          ? module.newElementWith(old, {
              fileId: fileId as never,
              width: picture.width * scale,
              height: picture.height * scale,
              customData: { ...old.customData, ...customData }
            })
          : element
      )
      placed = old.id
    } else {
      // In the middle of what the board shows.
      const state = api.getAppState()
      const zoom = state.zoom.value
      const x = -state.scrollX + state.width / 2 / zoom - picture.width / 2
      const y = -state.scrollY + state.height / 2 / zoom - picture.height / 2
      const [element] = module.convertToExcalidrawElements([
        { type: 'image', fileId: fileId as never, x, y, width: picture.width, height: picture.height, customData } as never
      ])
      next = [...elements, element]
      placed = element.id
    }
    api.updateScene({
      elements: next,
      appState: { selectedElementIds: { [placed]: true } } as never,
      captureUpdate: module.CaptureUpdateAction.IMMEDIATELY
    })
  }

  // Once the fonts the text needs are in, and whenever more come in, the text is measured with them.
  useEffect(() => {
    if (!api || !module) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const fit = (): void => {
      clearTimeout(timer)
      timer = setTimeout(() => fitTexts(module, api, settle), 50)
    }
    void document.fonts.ready.then(fit)
    document.fonts.addEventListener('loadingdone', fit)
    return () => {
      clearTimeout(timer)
      document.fonts.removeEventListener('loadingdone', fit)
    }
    // settle only touches refs.
  }, [api, module])

  useEffect(() => {
    let current = true
    loadExcalidraw().then(
      (loaded) => current && setModule(() => loaded),
      (error: unknown) => current && setFailed(describeError(error))
    )
    return () => {
      current = false
    }
  }, [])

  if (failed !== null) return <p className="muted drawing-message" role="alert">{t('drawing.cannotLoad', { error: failed })}</p>
  if (!module) return <p className="muted drawing-message">{t('drawing.loading')}</p>
  const { Excalidraw, MainMenu } = module

  return (
    <div className="drawing-canvas">
      <Excalidraw
        initialData={{
          elements: initial.elements as never,
          appState: { ...initial.appState, theme: dark ? 'dark' : 'light' } as never,
          files: initial.files as never,
          scrollToContent: true
        }}
        theme={dark ? 'dark' : 'light'}
        langCode={locale === 'zh-CN' ? 'zh-CN' : 'en'}
        excalidrawAPI={(handle) => {
          board.current = handle
          setApi(handle)
          onReady?.(handle, settle)
        }}
        onChange={(elements, appState, files) => {
          const key = changeKey(module, elements, files, appState)
          if (last.current === null) {
            // Excalidraw gives the elements of a scene it takes in new versions, so what it holds once the
            // scene is in is the start, not a change: nothing is saved for only opening a drawing.
            const scene = expected.current
            if (idsOf(elements) === idsOf(scene.elements)) {
              last.current = key
              return
            }
            // Not in yet.
            if (elements.length === 0 && scene.elements.length > 0) return
          }
          if (key === last.current) return
          last.current = key
          changed.current({
            elements: elements as unknown as Record<string, unknown>[],
            appState: { viewBackgroundColor: appState.viewBackgroundColor, gridSize: appState.gridSize, gridStep: appState.gridStep, gridModeEnabled: appState.gridModeEnabled },
            files: files as unknown as DrawingScene['files']
          })
        }}
        onLinkOpen={(element, event) => {
          // A link to a note, as Obsidian's drawings have them, opens in the app.
          const [wiki] = findWikiLinks(element.link ?? '')
          if (!wiki || linksFrom === undefined) return
          event.preventDefault()
          void openWikiLink(wiki.target, wiki.heading, linksFrom, false)
        }}
        renderTopRightUI={() => (
          <>
          <button
            type="button"
            className="drawing-look drawing-formula-button"
            aria-label={t('drawing.addFormula')}
            title={t('drawing.formulaButton')}
            onClick={() => {
              const selected = selectedFormula()
              setFormula(selected ?? { tex: '', element: null })
            }}
          >
            <Sigma size={16} />
          </button>
          <button
            type="button"
            className="drawing-look"
            aria-pressed={dark}
            aria-label={t('drawing.darkBoard')}
            title={dark ? t('drawing.toLight') : t('drawing.toDark')}
            onClick={() => setDarkChoice(!dark)}
          >
            {dark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          </>
        )}
        UIOptions={{
          canvasActions: { loadScene: false, saveToActiveFile: false, toggleTheme: false, export: { saveFileToDisk: true } }
        }}
      >
        <MainMenu>
          <MainMenu.DefaultItems.Export />
          <MainMenu.DefaultItems.SaveAsImage />
          <MainMenu.DefaultItems.ClearCanvas />
          <MainMenu.Separator />
          <MainMenu.DefaultItems.ChangeCanvasBackground />
        </MainMenu>
      </Excalidraw>
      {formula && (
        <FormulaDialog
          initial={formula.tex}
          editing={formula.element !== null}
          onDone={(tex) => {
            const element = formula.element
            setFormula(null)
            if (tex !== null) void placeFormula(tex, element)
          }}
        />
      )}
    </div>
  )
}
