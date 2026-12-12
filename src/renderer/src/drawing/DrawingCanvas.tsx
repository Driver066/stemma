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
  onReady?(api: ExcalidrawImperativeAPI): void
  /** The note whose links a link on the board is read from, as Obsidian reads them. */
  linksFrom?: string
}

/** What a scene's change shows in: its elements, its pictures and its background. */
function changeKey(module: ExcalidrawModule, elements: readonly unknown[], files: object, background: unknown): string {
  return `${module.hashElementsVersion(elements as never)}:${Object.keys(files).length}:${String(background)}`
}

export function DrawingCanvas({ initial, onChange, onReady, linksFrom }: DrawingCanvasProps) {
  const locale = useLocale()
  const dark = useDarkTheme()
  const [module, setModule] = useState<ExcalidrawModule | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const last = useRef<string | null>(null)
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
          // What is there at the start is no change.
          last.current = changeKey(module, initial.elements, initial.files, initial.appState.viewBackgroundColor)
          onReady?.(api)
        }}
        onChange={(elements, appState, files) => {
          const key = changeKey(module, elements, files, appState.viewBackgroundColor)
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
