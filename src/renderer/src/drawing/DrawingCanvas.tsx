import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import { useEffect, useRef, useState } from 'react'
import type { DrawingScene } from '../../../shared/drawing'
import { findWikiLinks } from '../../../shared/links'
import { describeError } from '../errors'
import { t, useLocale } from '../i18n'
import { openWikiLink } from '../links/openLink'
import { useDarkTheme } from '../theme'
import { loadExcalidraw } from './excalidraw'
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

export function DrawingCanvas({ initial, onChange, onReady, linksFrom }: DrawingCanvasProps) {
  const locale = useLocale()
  const dark = useDarkTheme()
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
        excalidrawAPI={(api) => {
          board.current = api
          onReady?.(api, (scene) => {
            expected.current = scene
            last.current = null
          })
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
    </div>
  )
}
