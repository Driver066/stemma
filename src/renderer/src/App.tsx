import { useCallback, useEffect, useRef, useState } from 'react'
import type { WorkspaceInfo } from '../../shared/api'
import { baseName } from '../../shared/paths'
import { FileTree } from './components/FileTree'
import type { FileTreeHandle } from './components/FileTree'
import { StatusBar } from './components/StatusBar'
import { TitleBar } from './components/TitleBar'
import { Workspace } from './components/Workspace'
import type { WorkspaceHandle } from './components/Workspace'
import { flushAllDocuments, flushDocument } from './editor/registry'
import { bindTabs, notices } from './fileOps'
import { t } from './i18n'
import { useSettings } from './settings'

export function App() {
  const [workspace, setWorkspace] = useState<WorkspaceInfo | null>(null)
  const [ready, setReady] = useState(false)
  const [sidebarVisible, setSidebarVisible] = useState(true)
  const [activePath, setActivePath] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const workspaceRef = useRef<WorkspaceHandle>(null)
  const treeRef = useRef<FileTreeHandle>(null)
  const { fontSize } = useSettings()

  useEffect(() => {
    document.documentElement.style.setProperty('--editor-font-size', `${fontSize}px`)
  }, [fontSize])
  // Set when "New File" is chosen while the sidebar is hidden.
  const [pendingNewFile, setPendingNewFile] = useState(false)

  useEffect(() => {
    bindTabs(() => workspaceRef.current)
    return notices.subscribe(setNotice)
  }, [])

  useEffect(() => {
    if (!pendingNewFile || !sidebarVisible) return
    setPendingNewFile(false)
    treeRef.current?.newFile()
  }, [pendingNewFile, sidebarVisible])

  useEffect(() => {
    void window.stemma.workspace.current().then((info) => {
      setWorkspace(info)
      setReady(true)
    })
  }, [])

  const openFolder = useCallback(async (): Promise<void> => {
    // Save first: the open documents belong to the folder that is being left.
    // If something cannot be saved, stay here so that nothing is lost.
    const unsaved = await flushAllDocuments()
    if (unsaved.length > 0) {
      setNotice(t('app.unsavedNotice', { files: unsaved.map(baseName).join(', ') }))
      return
    }
    const info = await window.stemma.workspace.pick()
    if (info) {
      setNotice(null)
      setActivePath(null)
      setWorkspace(info)
    }
  }, [])

  useEffect(
    () =>
      window.stemma.onMenuCommand((command) => {
        switch (command) {
          case 'open-folder':
            void openFolder()
            break
          case 'save': {
            const path = workspaceRef.current?.activeFile()
            if (path) void flushDocument(path)
            break
          }
          case 'toggle-sidebar':
            setSidebarVisible((visible) => !visible)
            break
          case 'settings':
            workspaceRef.current?.openSettings()
            break
          case 'new-file':
            // The name is typed in the sidebar, so make sure it is showing.
            setSidebarVisible(true)
            setPendingNewFile(true)
            break
        }
      }),
    [openFolder]
  )

  useEffect(() => window.stemma.onBeforeClose(flushAllDocuments), [])

  return (
    <div className="app">
      <TitleBar
        title={workspace?.name ?? null}
        sidebarVisible={sidebarVisible}
        onToggleSidebar={() => setSidebarVisible((visible) => !visible)}
        onOpenSettings={workspace ? () => workspaceRef.current?.openSettings() : undefined}
      />
      {notice && (
        <div className="app-notice" role="alert">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)}>
            {t('app.dismiss')}
          </button>
        </div>
      )}
      {ready && !workspace && (
        <main className="welcome">
          <h1>Stemma</h1>
          <p className="muted">{t('welcome.tagline')}</p>
          <button type="button" className="primary-button" onClick={() => void openFolder()}>
            {t('welcome.openFolder')}
          </button>
        </main>
      )}
      {workspace && (
        <div className="body">
          {sidebarVisible && (
            <aside className="sidebar">
              <FileTree
                ref={treeRef}
                root={workspace.root}
                activePath={activePath}
                onOpenFile={(path) => workspaceRef.current?.openFile(path)}
              />
            </aside>
          )}
          <main className="main">
            <Workspace
              key={workspace.root}
              ref={workspaceRef}
              root={workspace.root}
              onActiveFileChange={setActivePath}
            />
          </main>
        </div>
      )}
      {workspace && <StatusBar activePath={activePath} />}
    </div>
  )
}
