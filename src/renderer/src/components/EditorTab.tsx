import type { IDockviewPanelHeaderProps } from 'dockview-react'
import { useEffect, useRef, useState } from 'react'
import { baseName } from '../../../shared/paths'
import { useDocumentStatus } from '../hooks'
import { t, useLocale } from '../i18n'
import { FileIcon } from './FileIcon'

/**
 * A tab: file icon, name, and one control that is a dot while the document
 * has unsaved changes and a close button otherwise and on hover.
 */
export function EditorTab({
  api,
  containerApi,
  params,
  tabLocation
}: IDockviewPanelHeaderProps<{ path?: string; url?: string }>) {
  useLocale()
  const root = useRef<HTMLDivElement>(null)
  // The list of tabs that do not fit is built once when it opens, so a tab
  // closed from it takes its own row out.
  useEffect(() => {
    if (tabLocation !== 'headerOverflow') return
    const subscription = containerApi.onDidRemovePanel((panel) => {
      if (panel.id === api.id) removeOverflowRow(root.current)
    })
    return () => subscription.dispose()
  }, [api, containerApi, tabLocation])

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

  // A browser tab is named after its page, which changes as it browses.
  const [title, setTitle] = useState(api.title ?? '')
  useEffect(() => {
    setTitle(api.title ?? '')
    const subscription = api.onDidTitleChange((event) => setTitle(event.title))
    return () => subscription.dispose()
  }, [api])

  const status = useDocumentStatus(path)
  const unsaved = status !== undefined && status.saveState !== 'saved'
  // The settings tab is named in the current interface language, not the
  // language it had when it was opened.
  const name = path !== null ? baseName(path) : api.id === 'settings' ? t('settings.title') : api.id === 'docs' ? t('docs.title') : api.id === 'manual' ? t('manual.title') : api.id === 'periodic-table' ? t('chem.periodicTable') : title

  return (
    <div
      ref={root}
      className="editor-tab"
      data-unsaved={unsaved}
      title={path ?? (params.url || name)}
      onAuxClick={(event) => {
        if (event.button === 1) api.close()
      }}
    >
      {path !== null ? <FileIcon name={name} /> : params.url !== undefined ? <GlobeIcon /> : api.id === 'docs' ? <BookIcon /> : api.id === 'manual' ? <HelpIcon /> : api.id === 'periodic-table' ? <FlaskIcon /> : <GearIcon />}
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

/**
 * Takes a closed tab's row out of the open overflow list, and hides the list
 * once no row is left in it.
 */
function removeOverflowRow(element: HTMLElement | null): void {
  const row = element?.closest('.dv-tab')
  const list = row?.closest('.dv-tabs-overflow-container')
  if (!row || !list) return
  row.remove()
  if (list.querySelector('.dv-tab') !== null) return
  // The list sits in a wrapper of its own. With the wrapper gone the list is
  // closed for good the next time dockview would close it, by a press
  // elsewhere or Escape, which then has nothing left to remove.
  const wrapper = list.parentElement
  if (wrapper !== null && wrapper.childElementCount === 1) wrapper.remove()
  else list.remove()
}

/** An open book, for the documentation. */
/** A question mark in a circle, for the manual. */
export function HelpIcon({ size = 16 }: { size?: number }) {
  return (
    <svg className="gear-icon" viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="8" cy="8" r="6" />
      <path d="M6.3 6.3a1.8 1.8 0 113 1.3c-.6.4-1.3.8-1.3 1.7" />
      <circle cx="8" cy="11.4" r=".35" fill="currentColor" />
    </svg>
  )
}

/** A flask, for the periodic table. */
function FlaskIcon() {
  return (
    <svg className="gear-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 2.5h4M6.8 2.5v4L3.2 12.6c-.4.7.1 1.4.9 1.4h7.8c.8 0 1.3-.7.9-1.4L9.2 6.5v-4M4.6 10h6.8" />
    </svg>
  )
}

function BookIcon() {
  return (
    <svg className="gear-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round">
      <path d="M8 4.2C6.6 3.2 4.6 2.8 2 3v9.3c2.6-.2 4.6.2 6 1.2 1.4-1 3.4-1.4 6-1.2V3c-2.6-.2-4.6.2-6 1.2zM8 4.2v9.3" />
    </svg>
  )
}

export function GearIcon() {
  return (
    <svg
      className="gear-icon"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
    >
      {/* A cog with eight teeth around a hub. */}
      <path d="M6.79 3.15L6.92 1.49L9.08 1.49L9.21 3.15L10.58 3.72L11.84 2.63L13.37 4.16L12.28 5.42L12.85 6.79L14.51 6.92L14.51 9.08L12.85 9.21L12.28 10.58L13.37 11.84L11.84 13.37L10.58 12.28L9.21 12.85L9.08 14.51L6.92 14.51L6.79 12.85L5.42 12.28L4.16 13.37L2.63 11.84L3.72 10.58L3.15 9.21L1.49 9.08L1.49 6.92L3.15 6.79L3.72 5.42L2.63 4.16L4.16 2.63L5.42 3.72Z" />
      <circle cx="8" cy="8" r="2.1" />
    </svg>
  )
}

export function GlobeIcon() {
  return (
    <svg
      className="globe-icon"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
    >
      <circle cx="8" cy="8" r="6.2" />
      <path d="M1.8 8h12.4M8 1.8c-3.6 3.6-3.6 8.8 0 12.4M8 1.8c3.6 3.6 3.6 8.8 0 12.4" />
    </svg>
  )
}
