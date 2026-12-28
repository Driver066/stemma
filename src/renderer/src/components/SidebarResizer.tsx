import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { t, useLocale } from '../i18n'

const WIDTH_KEY = 'stemma.sidebarWidth'
export const DEFAULT_SIDEBAR_WIDTH = 248
const MIN_WIDTH = 160
const RAIL_WIDTH = 40
const MAX_WIDTH = 640
const KEY_STEP = 16
const READING_WIDTH = 360

/** Zoom changes the usable width in CSS pixels, just like resizing the window. */
export function useWorkspaceWidth(): number {
  const [width, setWidth] = useState(window.innerWidth)
  useEffect(() => {
    const fit = (): void => setWidth(window.innerWidth)
    window.addEventListener('resize', fit)
    // On startup the OS can fit the window to the screen between the
    // initial render and this subscription. Reconcile that missed resize.
    fit()
    return () => window.removeEventListener('resize', fit)
  }, [])
  return width
}

/** Both bars draw from the same budget. At high zoom keep the left bar
 * available and give the right tools a rail until the user expands one. */
export function barLimits(viewport: number, left: boolean, right: boolean) {
  // Allow a slightly narrower note before resorting to a compact rail.
  const rail = right && viewport < 280 + (left ? 2 : 1) * MIN_WIDTH
  const rightMinimum = !right ? 0 : rail ? RAIL_WIDTH : MIN_WIDTH
  const budget = Math.max(viewport - READING_WIDTH, (left ? MIN_WIDTH : 0) + rightMinimum)
  const limit = Math.min(MAX_WIDTH, Math.round(viewport * 0.6))
  return {
    rail,
    railWidth: RAIL_WIDTH,
    leftMax: Math.max(MIN_WIDTH, Math.min(limit, budget - rightMinimum)),
    rightMax: (leftWidth: number) => Math.max(MIN_WIDTH, Math.min(limit, budget - (left ? leftWidth : 0)))
  }
}

/** Constrain the displayed width, not the user's preference. In particular
 * switching right panels must never save the previous panel's width. */
export function useSidebarWidth(max: number, key = WIDTH_KEY, usual = DEFAULT_SIDEBAR_WIDTH): [number, (width: number) => void] {
  const [saved, setSaved] = useState<{ key: string; width: number } | null>(null)
  const wanted = useMemo(() => {
    if (saved?.key === key) return saved.width
    const value = Number(localStorage.getItem(key))
    return Number.isFinite(value) && value > 0 ? value : usual
  }, [key, usual, saved])
  const change = useCallback(
    (next: number) => {
      const width = Math.max(MIN_WIDTH, Math.min(max, Math.round(next)))
      setSaved({ key, width })
      localStorage.setItem(key, String(width))
    },
    [key, max]
  )
  return [Math.min(max, Math.max(MIN_WIDTH, Math.round(wanted))), change]
}

interface Props {
  width: number
  max: number
  onChange(width: number): void
  /** The side of the window the bar is on: the left sidebar, or the scratchpad on the right. */
  side?: 'left' | 'right'
  /** The width a double-click goes back to. */
  usual?: number
}

/**
 * The edge between a bar and the notes: drag it to change the bar's width,
 * double-click it to go back to the usual width, or use the arrow keys
 * when it has the focus.
 */
export function SidebarResizer({ width, max, onChange, side = 'left', usual = DEFAULT_SIDEBAR_WIDTH }: Props) {
  // Follows a change of the interface language.
  useLocale()
  const drag = useRef<{ x: number; width: number } | null>(null)
  const [dragging, setDragging] = useState(false)

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, width }
    setDragging(true)
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    if (!drag.current) return
    const moved = event.clientX - drag.current.x
    onChange(drag.current.width + (side === 'left' ? moved : -moved))
  }
  const end = (): void => {
    drag.current = null
    setDragging(false)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    // The arrows move the edge: on the right, the bar grows to the left.
    const step = (event.shiftKey ? KEY_STEP * 4 : KEY_STEP) * (side === 'left' ? 1 : -1)
    if (event.key === 'ArrowLeft') onChange(width - step)
    else if (event.key === 'ArrowRight') onChange(width + step)
    else if (event.key === 'Home') onChange(MIN_WIDTH)
    else if (event.key === 'End') onChange(max)
    else if (event.key === 'Enter') onChange(usual)
    else return
    event.preventDefault()
  }

  // While dragging, the whole window shows the resize cursor and nothing gets selected.
  useEffect(() => {
    if (!dragging) return
    document.body.classList.add('resizing-sidebar')
    return () => document.body.classList.remove('resizing-sidebar')
  }, [dragging])

  return (
    <div
      className="sidebar-resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label={t(side === 'left' ? 'sidebar.resize' : 'drafts.resize')}
      aria-valuenow={width}
      aria-valuemin={MIN_WIDTH}
      aria-valuemax={max}
      tabIndex={0}
      data-dragging={dragging || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onDoubleClick={() => onChange(usual)}
      onKeyDown={onKeyDown}
    />
  )
}
