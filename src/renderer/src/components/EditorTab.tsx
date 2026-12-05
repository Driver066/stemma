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
export function EditorTab({ api, params }: IDockviewPanelHeaderProps<{ path?: string }>) {
  // The path changes when the file is renamed. A tab without one is not a
  // file, for example the settings.
  const [path, setPath] = useState(params.path ?? null)
  useEffect(() => {
    setPath(params.path ?? null)
    const subscription = api.onDidParametersChange((next) => {
      if (typeof next.path === 'string') setPath(next.path)
    })
    return () => subscription.dispose()
  }, [api, params.path])

  const status = useDocumentStatus(path)
  const unsaved = status !== undefined && status.saveState !== 'saved'
  const name = path === null ? (api.title ?? '') : baseName(path)

  return (
    <div
      className="editor-tab"
      data-unsaved={unsaved}
      title={path ?? name}
      onAuxClick={(event) => {
        if (event.button === 1) api.close()
      }}
    >
      {path === null ? <GearIcon /> : <FileIcon name={name} />}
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

export function GearIcon() {
  return (
    <svg
      className="gear-icon"
      viewBox="0 0 16 16"
      width="15"
      height="15"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="8" cy="8" r="2.1" />
      <path d="M8 1.8v1.7M8 12.5v1.7M1.8 8h1.7M12.5 8h1.7M3.6 3.6l1.2 1.2M11.2 11.2l1.2 1.2M12.4 3.6l-1.2 1.2M4.8 11.2l-1.2 1.2" />
    </svg>
  )
}
