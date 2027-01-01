import { createChannel } from '../events'
import { fileActions } from '../fileActions'
import { browserCommands } from '../pageCommands'
import { recordCommand, recordEvent } from '../exercises/facts'
import type { DockviewApi, DockviewPanelApi, IDockviewPanelHeaderProps } from 'dockview-react'
import { BookOpen, CircleHelp, Files, FlaskConical, Globe, Layers, Settings, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import type { ContextMenuItem } from '../../../shared/api'
import { baseName } from '../../../shared/paths'
import { accelerator } from '../../../shared/shortcuts'
import { copyPaths, notices, openPathInView, renamePath, revealInTree, trashPaths } from '../fileOps'
import { viewerFor } from './FileViewers'
import { useDocumentStatus } from '../hooks'
import { attachFilePreview } from '../editor/linkPreview'
import { confirmCloseTabs } from '../editor/unsaved'
import { motionLevel } from '../motion'
import { getSettings } from '../settings'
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
  useLayoutEffect(() => {
    if (!root.current || !path || renaming || tabLocation !== 'header') return
    return attachFilePreview(root.current, path, () => api.setActive(), 'tab')
  }, [api, path, renaming, tabLocation])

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
  // A save asked for, without saving by itself, turns the dot into a tick for a moment.
  const saveState = status?.saveState
  const lastSaveState = useRef(saveState)
  const [justSaved, setJustSaved] = useState(false)
  useEffect(() => {
    const before = lastSaveState.current
    lastSaveState.current = saveState
    // Edited again: the tick goes at once, for the dot of what is unsaved.
    if (saveState !== 'saved') setJustSaved(false)
    if (before !== 'saving' || saveState !== 'saved' || getSettings().autoSave || motionLevel() === 'off') return
    setJustSaved(true)
    const timer = setTimeout(() => setJustSaved(false), 1100)
    return () => clearTimeout(timer)
  }, [saveState])
  // The settings tab is named in the current interface language, not the
  // language it had when it was opened.
  const name = path !== null ? baseName(path) : api.id === 'settings' ? t('settings.title') : api.id === 'docs' ? t('docs.title') : api.id === 'study' ? t('cards.tab') : api.id === 'manual' ? t('manual.title') : api.id === 'periodic-table' ? t('chem.periodicTable') : title

  return (
    <div
      ref={root}
      className="editor-tab"
      data-unsaved={unsaved}
      data-saved={justSaved || undefined}
      title={path ?? (params.url || name)}
      onAuxClick={(event) => {
        if (event.button === 1) void closeTabs([{ api, path }])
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
      {path !== null ? <FileIcon name={name} /> : params.url !== undefined ? <GlobeIcon /> : api.id === 'docs' ? <BookIcon /> : api.id === 'study' ? <Layers className="gear-icon" /> : api.id === 'manual' ? <HelpIcon /> : api.id === 'periodic-table' ? <FlaskIcon /> : api.component === 'pdfTools' ? <ToolboxIcon /> : <GearIcon />}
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
          void closeTabs([{ api, path }])
        }}
      >
        <svg className="editor-tab-dot" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <circle cx="8" cy="8" r="3.2" fill="currentColor" />
        </svg>
        <X className="editor-tab-cross" size={14} />
        <svg className="editor-tab-tick motion-tick" viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
          <path d="M2.5 7.5l3 3L11.5 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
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
  const file = path ? fileActions(path, true) : null
  if (path !== null && file) {
    items.push(
      { type: 'separator' },
      ...file.items,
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
    items.push(
      { type: 'separator' },
      { id: 'reload', label: t('browser.reload') },
      { id: 'mute', label: t('browser.mute') },
      { id: 'clip', label: t('browser.clipPage') },
      { id: 'copy-address', label: t('tabMenu.copyAddress') }
    )
  }

  const choice = await window.stemma.showContextMenu(items)
  if (!containerApi.getPanel(api.id) || pathOfPanel(panel.params) !== path) return
  if (choice === 'reload' || choice === 'mute' || choice === 'clip') {
    browserCommands.publish({ tabId: api.id, action: choice })
  }
  await file?.choose(choice)
  // Closing goes through each tab's own close, as its close button does.
  const close = (panels: typeof siblings): void =>
    void closeTabs(panels.map((other) => ({ api: other.api, path: pathOfPanel(other.params) })))
  switch (choice) {
    case 'close':
      void closeTabs([{ api, path }])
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
      if (path !== null) {
        recordCommand('open-view')
        openPathInView(path, { from: api.id })
      }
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
      recordEvent('tab:show-in-tree')
      revealInTree(path, 'file')
      break
    case 'reveal':
      void window.stemma.fs.reveal(path)
      break
    case 'copy-path':
      copyPaths([path], true)
      break
    case 'copy-relative-path':
      copyPaths([path], false)
      break
    case 'trash':
      void trashPaths([path])
      break
  }
}

export type ClosedTab = { path: string } | { url: string }
export const closedTabs = createChannel<ClosedTab>()

/**
 * Closes tabs, once the user has said what to do with unsaved edits, if
 * edits are not saved by themselves. None closes if the user cancels.
 */
export async function closeTabs(tabs: readonly { api: DockviewPanelApi; path: string | null }[]): Promise<void> {
  const closing = [...tabs]
  if (!(await confirmCloseTabs(closing.map((tab) => ({ id: tab.api.id, path: tab.path }))))) return
  for (const tab of closing) {
    const url = (tab.api.getParameters() as { url?: string } | undefined)?.url
    if (tab.path) closedTabs.publish({ path: tab.path })
    else if (typeof url === 'string') closedTabs.publish({ url })
    tab.api.close()
  }
}

function pathOfPanel(params: unknown): string | null {
  const path = (params as { path?: unknown } | undefined)?.path
  return typeof path === 'string' ? path : null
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

/** A question mark in a circle, for the manual. */
export function HelpIcon({ size = 16 }: { size?: number }) {
  return <CircleHelp className="gear-icon" size={size} />
}

/** A flask, for the periodic table. */
function FlaskIcon() {
  return <FlaskConical className="gear-icon" />
}

/** Pages stacked, for the PDF toolbox. */
function ToolboxIcon() {
  return <Files className="gear-icon" />
}

/** An open book, for the documentation. */
function BookIcon() {
  return <BookOpen className="gear-icon" />
}

export function GearIcon() {
  return <Settings className="gear-icon" />
}

export function GlobeIcon() {
  return <Globe className="globe-icon" />
}
