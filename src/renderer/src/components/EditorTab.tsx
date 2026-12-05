import type { IDockviewPanelHeaderProps } from 'dockview-react'
import { useEffect, useState } from 'react'
import { baseName } from '../../../shared/paths'
import { useDocumentStatus } from '../hooks'
import { t } from '../i18n'
import { FileIcon } from './FileIcon'

/**
 * A tab: file icon, name, and one control that is a dot while the document
 * has unsaved changes and a close button otherwise and on hover.
 */
export function EditorTab({ api, params }: IDockviewPanelHeaderProps<{ path: string }>) {
  // The path changes when the file is renamed.
  const [path, setPath] = useState(params.path)
  useEffect(() => {
    setPath(params.path)
    const subscription = api.onDidParametersChange((next) => {
      if (typeof next.path === 'string') setPath(next.path)
    })
    return () => subscription.dispose()
  }, [api, params.path])

  const status = useDocumentStatus(path)
  const unsaved = status !== undefined && status.saveState !== 'saved'
  const name = baseName(path)

  return (
    <div
      className="editor-tab"
      data-unsaved={unsaved}
      title={path}
      onAuxClick={(event) => {
        if (event.button === 1) api.close()
      }}
    >
      <FileIcon name={name} />
      <span className="editor-tab-name">{name}</span>
      <button
        type="button"
        className="editor-tab-close"
        aria-label={t('editor.closeTab')}
        // Keep the press from starting a tab drag.
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation()
          api.close()
        }}
      >
        <svg className="editor-tab-dot" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <circle cx="8" cy="8" r="3.2" fill="currentColor" />
        </svg>
        <svg className="editor-tab-cross" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  )
}
