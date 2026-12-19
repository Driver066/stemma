import { Fragment, Suspense, useEffect, useRef, useState } from 'react'
import type { DragEvent, ReactNode } from 'react'
import { X } from 'lucide-react'
import { recordEvent } from '../exercises/facts'
import { ALL_PANELS, DEFAULT_PANEL_LAYOUT, draftOf, isHidden, panelKind, sideOf } from '../../../shared/panels'
import type { PanelId, Side, ViewPanelId } from '../../../shared/panels'
import type { ContextMenuItem } from '../../../shared/api'
import { t, useLocale } from '../i18n'
import { ClearButton, SaveButton, saveAs, useEmpty } from '../drafts/DraftActions'
import { DRAFT_TABS } from '../drafts/tabs'
import type { DraftPageHandle, DraftTab } from '../drafts/types'
import { barPanels, hasPanel, panelInfo } from './panels'
import type { Panels } from './panels'

/** The type of the data a dragged tab carries. */
const PANEL_DRAG_TYPE = 'application/x-stemma-panel'

/** The tab being dragged, if any: a drag's data cannot be read until the drop. */
let dragging: PanelId | null = null

function draftTab(panel: PanelId): DraftTab | undefined {
  const draft = draftOf(panel)
  return draft === null ? undefined : DRAFT_TABS.find(({ id }) => id === draft)
}

/** The dot of a tab whose draft holds something. */
function DraftDot({ tab, children }: { tab: DraftTab; children(filled: boolean): ReactNode }) {
  const empty = useEmpty(tab.draft)
  return <>{children(!empty)}</>
}

interface TabProps {
  panel: PanelId
  selected: boolean
  /** The tab is the place a dragged tab would go before. */
  dropBefore: boolean
  activePath: string | null
  onSelect(): void
  onMenu(): void
}

function Tab({ panel, selected, dropBefore, activePath, onSelect, onMenu }: TabProps) {
  const info = panelInfo(panel)
  const tab = draftTab(panel)
  if (!info) return null
  const draft = draftOf(panel)
  const button = (filled: boolean) => (
    <button
      type="button"
      role="tab"
      className={draft === null ? 'icon-button side-tab' : 'icon-button side-tab draft-tab'}
      data-panel={panel}
      data-view={draft === null ? panel : undefined}
      data-draft={draft ?? undefined}
      data-filled={filled || undefined}
      data-drop-before={dropBefore || undefined}
      aria-selected={selected}
      title={t(info.label)}
      aria-label={t(info.label)}
      draggable
      onDragStart={(event) => {
        dragging = panel
        event.dataTransfer.setData(PANEL_DRAG_TYPE, panel)
        event.dataTransfer.effectAllowed = 'move'
      }}
      onDragEnd={() => {
        dragging = null
      }}
      onClick={onSelect}
      onContextMenu={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onMenu()
      }}
    >
      <info.Icon size={16} />
      {info.Badge && <info.Badge activePath={activePath} />}
    </button>
  )
  return tab ? <DraftDot tab={tab}>{button}</DraftDot> : button(false)
}

interface SideBarProps {
  side: Side
  panels: Panels
  /** Hidden, but kept with all its pages. */
  hidden: boolean
  width: number
  root: string
  activePath: string | null
  /** Draws a view panel; `active` is whether it is in front of a bar that shows. */
  renderView(panel: ViewPanelId, active: boolean): ReactNode
}

/**
 * A side bar: a row of tabs, one for each of its panels, and the panel in
 * front. Tabs are dragged to another place in the row or to the other bar,
 * and their context menu moves or hides them. Views are kept while another
 * panel is in front; a draft's page is made the first time it shows and
 * kept too, so that nothing in it, such as a running kernel, is lost.
 */
export function SideBar({ side, panels, hidden, width, root, activePath, renderView }: SideBarProps) {
  useLocale()
  const { layout } = panels
  const shown = barPanels(layout, side)
  const current = panels.active[side]
  const [made, setMade] = useState<ReadonlySet<PanelId>>(() => new Set(current ? [current] : []))
  const handles = useRef(new Map<PanelId, DraftPageHandle>()).current
  /** Where a dragged tab would go: before a panel, or at the end (null). Undefined while nothing is dragged over. */
  const [drop, setDrop] = useState<PanelId | null | undefined>(undefined)
  const tabsRef = useRef<HTMLDivElement>(null)

  // An exercise may ask for a panel to be shown.
  useEffect(() => {
    if (current && !hidden) recordEvent(`panel:${current}`)
  }, [current, hidden])

  useEffect(() => {
    if (current !== null && !made.has(current)) setMade((before) => new Set([...before, current]))
  }, [current, made])

  // A drag that ends anywhere, or is called off, leaves no mark of where it would have gone.
  useEffect(() => {
    const clear = (): void => setDrop(undefined)
    window.addEventListener('dragend', clear)
    window.addEventListener('drop', clear)
    return () => {
      window.removeEventListener('dragend', clear)
      window.removeEventListener('drop', clear)
    }
  }, [])

  // The page asked for takes the focus, once it is there: a lazy one may take a moment.
  const focusRequest = panels.focus[side]
  useEffect(() => {
    if (focusRequest === 0 || current === null) return
    let tries = 0
    const timer = setInterval(() => {
      const handle = handles.get(current)
      if (handle || ++tries > 50) clearInterval(timer)
      handle?.focus()
    }, 40)
    return () => clearInterval(timer)
  }, [focusRequest])

  /** The panel a tab dropped at the pointer would go before, or null for the end. */
  const dropTarget = (event: DragEvent): PanelId | null => {
    const tabs = [...(tabsRef.current?.querySelectorAll<HTMLElement>('[data-panel]') ?? [])]
    for (const tab of tabs) {
      const box = tab.getBoundingClientRect()
      // The row wraps: a tab on a lower line, or to the right on the pointer's line.
      if (event.clientY < box.top || (event.clientY <= box.bottom && event.clientX < box.left + box.width / 2)) {
        return tab.dataset.panel as PanelId
      }
    }
    return null
  }

  const other: Side = side === 'left' ? 'right' : 'left'
  const menu = async (panel: PanelId | null): Promise<void> => {
    const items: ContextMenuItem[] = []
    const draft = panel && draftTab(panel)?.draft
    if (draft) {
      items.push(
        { id: 'save', label: t('drafts.saveAs'), enabled: !draft.isEmpty() },
        { label: t('drafts.clear'), enabled: !draft.isEmpty(), items: [{ id: 'clear', label: t('ctx.clear') }] },
        { type: 'separator' }
      )
    }
    if (panel !== null) {
      items.push(
        { id: 'move', label: t(other === 'right' ? 'panels.moveRight' : 'panels.moveLeft') },
        { id: 'hide', label: t('panels.hide') },
        { type: 'separator' }
      )
    }
    items.push({
      label: t('panels.showTabs'),
      items: ALL_PANELS.filter(hasPanel).map((each) => ({
        id: `toggle:${each}`,
        label: `${t(panelInfo(each)!.label)}  ·  ${t(sideOf(layout, each) === 'left' ? 'panels.left' : 'panels.right')}`,
        checked: !isHidden(layout, each)
      }))
    })
    items.push({ id: 'reset', label: t('panels.reset') })
    const chosen = await window.stemma.showContextMenu(items)
    if (chosen === 'save' && draft) void saveAs(draft)
    else if (chosen === 'clear' && draft) draft.reset()
    else if (chosen === 'move' && panel) panels.move(panel, other, null)
    else if (chosen === 'hide' && panel) {
      panels.setHidden(panel, true)
      recordEvent(`panel-hidden:${panel}`)
    } else if (chosen === 'reset') {
      panels.setLayout(DEFAULT_PANEL_LAYOUT)
      recordEvent('panels:reset')
    } else if (chosen?.startsWith('toggle:')) {
      const each = chosen.slice('toggle:'.length) as PanelId
      panels.setHidden(each, !isHidden(layout, each))
    }
  }

  const currentDraft = current === null ? undefined : draftTab(current)
  const label = side === 'left' ? t('panels.leftBar') : t('panels.rightBar')
  const closeLabel = t('titleBar.hideDrafts')
  const views = shown.filter((panel) => draftOf(panel) === null) as ViewPanelId[]

  return (
    <aside
      className={side === 'left' ? 'side-bar sidebar' : 'side-bar drafts'}
      data-side={side}
      style={{ width }}
      hidden={hidden}
      aria-label={label}
    >
      <div className="side-bar-header">
        <div
          ref={tabsRef}
          className="sidebar-tabs"
          role="tablist"
          aria-label={label}
          data-drop-end={drop === null || undefined}
          onDragOver={(event) => {
            if (dragging === null) return
            event.preventDefault()
            event.dataTransfer.dropEffect = 'move'
            setDrop(dropTarget(event))
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDrop(undefined)
          }}
          onDrop={(event) => {
            const panel = dragging ?? (event.dataTransfer.getData(PANEL_DRAG_TYPE) as PanelId)
            setDrop(undefined)
            dragging = null
            if (!hasPanel(panel)) return
            event.preventDefault()
            panels.move(panel, side, dropTarget(event))
          }}
          onContextMenu={(event) => {
            event.preventDefault()
            void menu(null)
          }}
        >
          {shown.map((panel, index) => (
            <Fragment key={panel}>
              {index > 0 && panelKind(shown[index - 1]) !== panelKind(panel) && <span className="side-tab-divider" aria-hidden="true" />}
              <Tab
                panel={panel}
                selected={panel === current}
                dropBefore={drop === panel}
                activePath={activePath}
                onSelect={() => panels.show(panel)}
                onMenu={() => void menu(panel)}
              />
            </Fragment>
          ))}
          {shown.length === 0 && <span className="side-bar-empty">{t('panels.dropHere')}</span>}
        </div>
        {side === 'right' && (
          <button type="button" className="icon-button side-bar-close" title={closeLabel} aria-label={closeLabel} onClick={() => panels.setVisible(side, false)}>
            <X size={15} />
          </button>
        )}
      </div>
      {currentDraft && (
        <div className="drafts-header">
          <span className="drafts-name">{t(currentDraft.label)}</span>
          <div className="drafts-actions">
            <SaveButton draft={currentDraft.draft} />
            <ClearButton draft={currentDraft.draft} />
          </div>
        </div>
      )}
      {views.map((panel) => (
        <div key={panel} className="sidebar-view" data-panel={panel} hidden={panel !== current}>
          {renderView(panel, !hidden && panel === current)}
        </div>
      ))}
      {shown
        .filter((panel) => made.has(panel))
        .map((panel) => {
          const tab = draftTab(panel)
          if (!tab) return null
          const { Page } = tab
          return (
            <div key={panel} className="drafts-page" data-draft={tab.id} hidden={panel !== current}>
              <Suspense fallback={<p className="muted drafts-loading">{t('drafts.loading')}</p>}>
                <Page
                  ref={(handle: DraftPageHandle | null) => {
                    if (handle) handles.set(panel, handle)
                    else handles.delete(panel)
                  }}
                  active={!hidden && panel === current}
                  activePath={activePath}
                  root={root}
                />
              </Suspense>
            </div>
          )
        })}
    </aside>
  )
}
