import { useCallback, useMemo, useRef, useState } from 'react'
import { Atom, CircleAlert, FlaskConical, Folder, Globe, Layers, Link, ListChecks, ListTodo, ListTree, Sigma, SquareFunction, Tablet, Timer, Variable } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ComponentType } from 'react'
import { DRAFT_LABELS, isDraftId } from '../../../shared/drafts'
import type { MessageKey } from '../../../shared/i18n'
import {
  draftOf,
  draftPanel,
  isHidden,
  isPanelId,
  movePanel,
  setPanelHidden,
  shownPanels,
  sideOf
} from '../../../shared/panels'
import type { PanelId, PanelLayout, Side, ViewPanelId } from '../../../shared/panels'
import { DRAFT_TABS } from '../drafts/tabs'
import { ProblemsBadge } from '../components/ProblemsPanel'
import { TimerBadge } from '../components/TimerStatus'
import { TasksBadge } from '../components/TasksPanel'
import { WebBadge } from '../components/WebPanel'
import { updateSettings, useSettings, getSettings } from '../settings'

/** How a panel's tab looks. */
export interface PanelInfo {
  label: MessageKey
  Icon: LucideIcon
  /** A count on the tab, for the file in front. */
  Badge?: ComponentType<{ activePath: string | null }>
}

const VIEW_INFO: Record<ViewPanelId, PanelInfo> = {
  files: { label: 'tree.title', Icon: Folder },
  outline: { label: 'outline.title', Icon: ListTree },
  links: { label: 'links.title', Icon: Link },
  formulas: { label: 'formulas.title', Icon: Sigma },
  constants: { label: 'constants.title', Icon: Atom },
  chemistry: { label: 'chem.title', Icon: FlaskConical },
  functions: { label: 'functions.title', Icon: SquareFunction },
  variables: { label: 'variables.title', Icon: Variable },
  problems: { label: 'problems.title', Icon: CircleAlert, Badge: ProblemsBadge },
  timer: { label: 'timer.title', Icon: Timer, Badge: TimerBadge },
  tasks: { label: 'tasks.title', Icon: ListTodo, Badge: TasksBadge },
  web: { label: 'web.title', Icon: Globe, Badge: WebBadge },
  samples: { label: 'samples.title', Icon: ListChecks },
  cards: { label: 'cards.title', Icon: Layers },
  tablet: { label: 'ipad.title', Icon: Tablet }
}

/** The tab of a panel, or undefined for a draft this build does not have. */
export function panelInfo(panel: PanelId): PanelInfo | undefined {
  const draft = draftOf(panel)
  if (draft === null) return VIEW_INFO[panel as ViewPanelId]
  const tab = DRAFT_TABS.find(({ id }) => id === draft)
  return tab ? { label: DRAFT_LABELS[draft], Icon: tab.Icon } : undefined
}

/** Whether this build has the panel: every view, and the drafts the scratchpad has. */
export function hasPanel(panel: PanelId): boolean {
  return panelInfo(panel) !== undefined
}

/** Held a view's id before the panels could change sides, and holds any panel's id now. */
const LEFT_ACTIVE_KEY = 'stemma.sidebarView'
const RIGHT_ACTIVE_KEY = 'stemma.rightPanel'
/** The scratchpad's draft in front, from when the right bar held only drafts: read once, never written. */
const LEGACY_DRAFT_KEY = 'stemma.draftTab'
const RIGHT_VISIBLE_KEY = 'stemma.draftsVisible'
const ACTIVE_KEYS: Record<Side, string> = { left: LEFT_ACTIVE_KEY, right: RIGHT_ACTIVE_KEY }

function savedActive(side: Side): PanelId | null {
  const saved = localStorage.getItem(ACTIVE_KEYS[side])
  if (isPanelId(saved)) return saved
  // A draft's id alone, such as "chemistry", is a draft only under the old key: under the others it names a view.
  if (side === 'right') {
    const legacy = localStorage.getItem(LEGACY_DRAFT_KEY)
    if (isDraftId(legacy)) return draftPanel(legacy)
  }
  return null
}

/** The panels a bar shows, leaving out drafts this build lacks. */
export function barPanels(layout: PanelLayout, side: Side): PanelId[] {
  return shownPanels(layout, side).filter(hasPanel)
}

/** The panel a bar has in front: the one chosen last, if the bar still shows it, or its first. */
function inFront(layout: PanelLayout, side: Side, chosen: PanelId | null): PanelId | null {
  const shown = barPanels(layout, side)
  return chosen !== null && shown.includes(chosen) ? chosen : (shown[0] ?? null)
}

export interface Panels {
  layout: PanelLayout
  visible: Record<Side, boolean>
  /** The panel in front on each side, if the side has any. */
  active: Record<Side, PanelId | null>
  /** Counts up when a side's panel in front should take the focus. */
  focus: Record<Side, number>
  setVisible(side: Side, visible: boolean): void
  /** Brings a panel to the front of its bar, showing the bar and the panel if hidden. */
  show(panel: PanelId, options?: { focus?: boolean; toggle?: boolean }): void
  /** Whether a panel is in front of a bar that shows. */
  showing(panel: PanelId): boolean
  /** Puts a panel on a side, before another panel or at the end, and brings it to the front there. */
  move(panel: PanelId, side: Side, before: PanelId | null): void
  setHidden(panel: PanelId, hidden: boolean): void
  setLayout(layout: PanelLayout): void
}

/**
 * The state of the two side bars: the arrangement of panels (kept in the
 * settings, so every window has the same), whether each bar shows, and
 * which panel each has in front (both kept across starts).
 */
export function usePanels(): Panels {
  const { panelLayout: layout } = useSettings()
  const [leftVisible, setLeftVisible] = useState(true)
  const [rightVisible, setRightVisible] = useState(() => localStorage.getItem(RIGHT_VISIBLE_KEY) === 'true')
  const [chosen, setChosen] = useState<Record<Side, PanelId | null>>(() => ({ left: savedActive('left'), right: savedActive('right') }))
  const [focus, setFocus] = useState<Record<Side, number>>({ left: 0, right: 0 })

  const visible = useMemo(() => ({ left: leftVisible, right: rightVisible }), [leftVisible, rightVisible])
  const active = useMemo(
    () => ({ left: inFront(layout, 'left', chosen.left), right: inFront(layout, 'right', chosen.right) }),
    [layout, chosen]
  )
  // The commands of the menus read the state as it is when they come.
  const current = useRef({ visible, active })
  current.current = { visible, active }

  const setVisible = useCallback((side: Side, shown: boolean) => {
    if (side === 'left') setLeftVisible(shown)
    else {
      setRightVisible(shown)
      localStorage.setItem(RIGHT_VISIBLE_KEY, String(shown))
    }
  }, [])

  const choose = useCallback((side: Side, panel: PanelId) => {
    setChosen((before) => ({ ...before, [side]: panel }))
    localStorage.setItem(ACTIVE_KEYS[side], panel)
  }, [])

  const setLayout = useCallback((next: PanelLayout) => void updateSettings({ panelLayout: next }), [])

  const show = useCallback(
    (panel: PanelId, options: { focus?: boolean; toggle?: boolean } = {}) => {
      let arrangement = getSettings().panelLayout
      if (isHidden(arrangement, panel)) {
        arrangement = setPanelHidden(arrangement, panel, false)
        setLayout(arrangement)
      }
      const side = sideOf(arrangement, panel)
      if (options.toggle && current.current.visible[side] && current.current.active[side] === panel) {
        setVisible(side, false)
        return
      }
      setVisible(side, true)
      choose(side, panel)
      if (options.focus) setFocus((before) => ({ ...before, [side]: before[side] + 1 }))
    },
    [choose, setLayout, setVisible]
  )

  const move = useCallback(
    (panel: PanelId, side: Side, before: PanelId | null) => {
      const arrangement = getSettings().panelLayout
      const index = before === null ? undefined : arrangement[side].indexOf(before)
      setLayout(movePanel(arrangement, panel, side, index === -1 ? undefined : index))
      setVisible(side, true)
      choose(side, panel)
    },
    [choose, setLayout, setVisible]
  )

  const setHidden = useCallback(
    (panel: PanelId, hidden: boolean) => {
      if (!hidden) show(panel)
      else setLayout(setPanelHidden(getSettings().panelLayout, panel, true))
    },
    [setLayout, show]
  )

  const showing = useCallback(
    (panel: PanelId) => {
      const side = sideOf(layout, panel)
      return visible[side] && active[side] === panel
    },
    [layout, visible, active]
  )

  return { layout, visible, active, focus, setVisible, show, showing, move, setHidden, setLayout }
}
