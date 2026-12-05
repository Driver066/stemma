import { DockviewReact, themeDark, themeLight } from 'dockview-react'
import type { DockviewApi, DockviewReadyEvent } from 'dockview-react'
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react'
import { baseName } from '../errors'
import { usePrefersDark } from '../hooks'
import { t } from '../i18n'
import { EditorPanel } from './EditorPanel'

export interface WorkspaceHandle {
  /** Opens a file in a tab, or brings its tab to the front if it is already open. */
  openFile(path: string): void
  /** The path of the file in the active tab, if any. */
  activeFile(): string | null
}

interface WorkspaceProps {
  /** Absolute path of the workspace, used to keep one saved layout per folder. */
  root: string
  onActiveFileChange(path: string | null): void
}

const components = { editor: EditorPanel }

function panelId(path: string): string {
  return `file:${path}`
}

function layoutKey(root: string): string {
  return `stemma.layout:${root}`
}

function Watermark() {
  return (
    <div className="watermark">
      <p>{t('workspace.emptyTitle')}</p>
      <p className="muted">{t('workspace.emptyHint')}</p>
    </div>
  )
}

export const Workspace = forwardRef<WorkspaceHandle, WorkspaceProps>(function Workspace(
  { root, onActiveFileChange },
  ref
) {
  const apiRef = useRef<DockviewApi | null>(null)
  const disposers = useRef<Array<() => void>>([])
  const dark = usePrefersDark()

  const activeFile = useCallback((): string | null => {
    const params = apiRef.current?.activePanel?.params as { path?: string } | undefined
    return params?.path ?? null
  }, [])

  useImperativeHandle(
    ref,
    () => ({
      openFile(path) {
        const api = apiRef.current
        if (!api) return
        const existing = api.getPanel(panelId(path))
        if (existing) {
          existing.api.setActive()
          return
        }
        api.addPanel({
          id: panelId(path),
          component: 'editor',
          title: baseName(path),
          params: { path }
        })
      },
      activeFile
    }),
    [activeFile]
  )

  const onReady = (event: DockviewReadyEvent): void => {
    const api = event.api
    apiRef.current = api

    // Restore the arrangement of tabs and splits from the last session.
    const saved = localStorage.getItem(layoutKey(root))
    if (saved) {
      try {
        api.fromJSON(JSON.parse(saved))
      } catch {
        localStorage.removeItem(layoutKey(root))
        api.clear()
      }
    }

    let saveTimer: ReturnType<typeof setTimeout> | undefined
    const layoutSubscription = api.onDidLayoutChange(() => {
      clearTimeout(saveTimer)
      saveTimer = setTimeout(() => {
        localStorage.setItem(layoutKey(root), JSON.stringify(api.toJSON()))
      }, 300)
    })
    const activeSubscription = api.onDidActivePanelChange(() => onActiveFileChange(activeFile()))
    onActiveFileChange(activeFile())

    disposers.current = [
      () => layoutSubscription.dispose(),
      () => activeSubscription.dispose(),
      () => clearTimeout(saveTimer)
    ]
  }

  useEffect(
    () => () => {
      for (const dispose of disposers.current) dispose()
      disposers.current = []
    },
    []
  )

  return (
    <DockviewReact
      className="workspace"
      theme={dark ? themeDark : themeLight}
      components={components}
      watermarkComponent={Watermark}
      onReady={onReady}
    />
  )
})
