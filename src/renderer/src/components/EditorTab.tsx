import type { DockviewApi, DockviewPanelApi, IDockviewPanelHeaderProps } from 'dockview-react'
import { useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import type { ContextMenuItem } from '../../../shared/api'
import { baseName } from '../../../shared/paths'
import { accelerator } from '../../../shared/shortcuts'
import { copyPath, notices, openPathInView, renamePath, revealInTree, trashPath } from '../fileOps'
import { viewerFor } from './FileViewers'
import { useDocumentStatus } from '../hooks'
import { t, useLocale } from '../i18n'
import { FileIcon } from './FileIcon'
import { NameInput } from './FileTree'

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

  // The name is typed in the tab itself.
  const [renaming, setRenaming] = useState(false)
  // A tab can be dragged, which would take the presses meant for the field.
  useEffect(() => {
    const tab = root.current?.closest<HTMLElement>('.dv-tab')
    if (!renaming || !tab) return
    const draggable = tab.draggable
    tab.draggable = false
    return () => {
      tab.draggable = draggable
    }
  }, [renaming])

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
      onContextMenu={(event: MouseEvent) => {
        event.preventDefault()
        event.stopPropagation()
        void showTabMenu(api, containerApi, path, {
          // The list of tabs that do not fit closes when it loses the pointer,
          // so the name is typed in the file tree instead.
          rename: tabLocation === 'headerOverflow' ? undefined : () => setRenaming(true)
        })
      }}
    >
      {path !== null ? <FileIcon name={name} /> : params.url !== undefined ? <GlobeIcon /> : api.id === 'docs' ? <BookIcon /> : api.id === 'manual' ? <HelpIcon /> : api.id === 'periodic-table' ? <FlaskIcon /> : <GearIcon />}
      {renaming && path !== null ? (
        <span
          className="editor-tab-rename"
          style={{ width: `${Math.max(8, name.length + 2)}ch` }}
          // Pressing in the field neither starts a drag nor switches tabs.
          onPointerDown={(event) => event.stopPropagation()}
          onMouseDown={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <NameInput
            initial={name}
            onCommit={async (value) => {
              const error = await renamePath(path, value)
              if (error === null) setRenaming(false)
              else notices.publish(error)
              return error
            }}
            onCancel={() => setRenaming(false)}
          />
        </span>
      ) : (
        <span className="editor-tab-name">{name}</span>
      )}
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
 * The menu of a tab: closing it and its neighbours, splitting, and for a
 * file what the file tree offers for it too.
 */
async function showTabMenu(
  api: DockviewPanelApi,
  containerApi: DockviewApi,
  path: string | null,
  actions: { rename?: () => void }
): Promise<void> {
  const panel = containerApi.getPanel(api.id)
  if (!panel) return
  const siblings = panel.group.panels
  const index = siblings.indexOf(panel)
  const items: ContextMenuItem[] = [
    { id: 'close', label: t('tabMenu.close') },
    { id: 'close-others', label: t('tabMenu.closeOthers'), enabled: siblings.length > 1 },
    { id: 'close-right', label: t('tabMenu.closeRight'), enabled: index < siblings.length - 1 },
    { id: 'close-all', label: t('tabMenu.closeAll') },
    { type: 'separator' },
    { id: 'split-right', label: t('tabMenu.splitRight'), enabled: siblings.length > 1 }
  ]
  // Text can be shown twice, at two places, both editable.
  if (path !== null && viewerFor(path) === null) {
    items.push({ id: 'open-view', label: t('tabMenu.openView'), accelerator: accelerator('open-view', window.stemma.platform) })
  }
  if (path !== null) {
    items.push(
      { type: 'separator' },
      { id: 'rename', label: t('tabMenu.rename') },
      { id: 'show-in-tree', label: t('tabMenu.showInTree') },
      { id: 'reveal', label: t(window.stemma.platform === 'darwin' ? 'tree.revealMac' : 'tree.reveal') },
      { type: 'separator' },
      { id: 'copy-path', label: t('tree.copyPath') },
      { id: 'copy-relative-path', label: t('tree.copyRelativePath') },
      { type: 'separator' },
      { id: 'trash', label: t('tree.trash') }
    )
  }
  const url = (panel.params as { url?: unknown } | undefined)?.url
  if (typeof url === 'string' && url !== '') {
    items.push({ type: 'separator' }, { id: 'copy-address', label: t('tabMenu.copyAddress') })
  }

  const choice = await window.stemma.showContextMenu(items)
  // Closing goes through each tab's own close, as its close button does.
  const close = (panels: typeof siblings): void => {
    for (const other of [...panels]) other.api.close()
  }
  switch (choice) {
    case 'close':
      api.close()
      break
    case 'close-others':
      close(siblings.filter((other) => other !== panel))
      break
    case 'close-right':
      close(siblings.slice(index + 1))
      break
    case 'close-all':
      close(siblings)
      break
    case 'split-right':
      api.moveTo({ group: panel.group, position: 'right' })
      break
    case 'open-view':
      if (path !== null) openPathInView(path, { from: api.id })
      break
    case 'copy-address':
      if (typeof url === 'string') void navigator.clipboard.writeText(url)
      break
  }
  if (path === null) return
  switch (choice) {
    case 'rename':
      if (actions.rename) actions.rename()
      else revealInTree(path, 'file', true)
      break
    case 'show-in-tree':
      revealInTree(path, 'file')
      break
    case 'reveal':
      void window.stemma.fs.reveal(path)
      break
    case 'copy-path':
      copyPath(path, true)
      break
    case 'copy-relative-path':
      copyPath(path, false)
      break
    case 'trash':
      void trashPath(path)
      break
  }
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
