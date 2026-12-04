import { useCallback, useEffect, useRef, useState } from 'react'
import type { WorkspaceInfo } from '../../shared/api'
import { FileTree } from './components/FileTree'
import { TitleBar } from './components/TitleBar'
import { Workspace } from './components/Workspace'
import type { WorkspaceHandle } from './components/Workspace'
import { flushAllDocuments, flushDocument } from './editor/registry'
import { baseName } from './errors'

export function App() {
  const [workspace, setWorkspace] = useState<WorkspaceInfo | null>(null)
  const [ready, setReady] = useState(false)
  const [sidebarVisible, setSidebarVisible] = useState(true)
  const [activePath, setActivePath] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const workspaceRef = useRef<WorkspaceHandle>(null)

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
      setNotice(
        `Could not save ${unsaved.map(baseName).join(', ')}. ` +
          'Resolve this in the open tab before opening another folder.'
      )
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
      />
      {notice && (
        <div className="app-notice" role="alert">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      )}
      {ready && !workspace && (
        <main className="welcome">
          <h1>Stemma</h1>
          <p className="muted">Open a folder to browse and edit your notes and code.</p>
          <button type="button" className="primary-button" onClick={() => void openFolder()}>
            Open Folder…
          </button>
        </main>
      )}
      {workspace && (
        <div className="body">
          {sidebarVisible && (
            <aside className="sidebar">
              <FileTree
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
    </div>
  )
}
