import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { t, useLocale } from '../i18n'

const WIDTH_KEY = 'stemma.sidebarWidth'
export const DEFAULT_SIDEBAR_WIDTH = 248
const MIN_WIDTH = 160
const MAX_WIDTH = 640
/** The part of the window the sidebar may take at most, so that some room is left for the notes. */
const MAX_SHARE = 0.6
const KEY_STEP = 16

/** The widest the sidebar may be in a window of this width. */
function widest(): number {
  return Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.round(window.innerWidth * MAX_SHARE)))
}

function clamp(width: number): number {
  return Math.min(widest(), Math.max(MIN_WIDTH, Math.round(width)))
}

function savedWidth(): number {
  const saved = Number(localStorage.getItem(WIDTH_KEY))
  return Number.isFinite(saved) && saved > 0 ? saved : DEFAULT_SIDEBAR_WIDTH
}

/**
 * The width of the sidebar, as last set, kept within the window; it is
 * remembered across starts.
 */
export function useSidebarWidth(): [number, (width: number) => void] {
  const [width, setWidth] = useState(() => clamp(savedWidth()))
  // A smaller window leaves the sidebar its share; a larger one gives back what was set.
  useEffect(() => {
    const fit = (): void => setWidth(clamp(savedWidth()))
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  const change = useCallback((next: number) => {
    const clamped = clamp(next)
    setWidth(clamped)
    localStorage.setItem(WIDTH_KEY, String(clamped))
  }, [])
  return [width, change]
}

interface Props {
  width: number
  onChange(width: number): void
}

/**
 * The edge between the sidebar and the notes: drag it to change the
 * sidebar's width, double-click it to go back to the usual width, or use
 * the arrow keys when it has the focus.
 */
export function SidebarResizer({ width, onChange }: Props) {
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
    onChange(drag.current.width + event.clientX - drag.current.x)
  }
  const end = (): void => {
    drag.current = null
    setDragging(false)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const step = event.shiftKey ? KEY_STEP * 4 : KEY_STEP
    if (event.key === 'ArrowLeft') onChange(width - step)
    else if (event.key === 'ArrowRight') onChange(width + step)
    else if (event.key === 'Home') onChange(MIN_WIDTH)
    else if (event.key === 'End') onChange(widest())
    else if (event.key === 'Enter') onChange(DEFAULT_SIDEBAR_WIDTH)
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
      aria-label={t('sidebar.resize')}
      aria-valuenow={width}
      aria-valuemin={MIN_WIDTH}
      aria-valuemax={widest()}
      tabIndex={0}
      data-dragging={dragging || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onDoubleClick={() => onChange(DEFAULT_SIDEBAR_WIDTH)}
      onKeyDown={onKeyDown}
    />
  )
}
