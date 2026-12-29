import { useEffect, useRef, useState } from 'react'
import { FOCUS_UNITS, nextFocusUnit } from '../../../shared/settings'
import type { FocusUnit } from '../../../shared/settings'
import { recordEvent } from '../exercises/facts'
import { t } from '../i18n'
import { updateSettings } from '../settings'

const HOLD_MS = 350

/** A brief click cycles as before. Holding reveals the active pane without changing editor settings. */
export function FocusButton({ unit, notebook }: { unit: FocusUnit; notebook: boolean }) {
  const [peek, setPeek] = useState(false)
  const press = useRef<{ source: number | 'space'; timer: number; held: boolean } | null>(null)
  const skipClick = useRef(false)

  function begin(source: number | 'space'): void {
    if (press.current) return
    const timer = window.setTimeout(() => {
      if (!press.current) return
      press.current.held = true
      setPeek(true)
      recordEvent('focus:peek')
    }, HOLD_MS)
    press.current = { source, timer, held: false }
  }

  function end(cancelled: boolean): void {
    const current = press.current
    if (!current) return
    clearTimeout(current.timer)
    press.current = null
    setPeek(false)
    if (current.source === 'space') {
      if (!cancelled && !current.held) void updateSettings({ focusUnit: nextFocusUnit(unit) })
    } else {
      // A captured pointer can still click after a hold or after dragging off the button.
      skipClick.current = cancelled || current.held
    }
  }

  useEffect(() => {
    const cancel = (): void => end(true)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('blur', cancel)
      clearTimeout(press.current?.timer)
    }
  }, [])

  async function choose(): Promise<void> {
    end(true)
    const chosen = await window.stemma.showContextMenu(
      FOCUS_UNITS.map((id) => ({ id, label: t(`focus.unit.${id}`), radio: true, checked: id === unit }))
    )
    const focusUnit = FOCUS_UNITS.find((each) => each === chosen)
    if (focusUnit) await updateSettings({ focusUnit })
  }

  const hint = t(notebook ? 'status.nb.focusHint' : 'status.focusHint')
  return (
    <button
      type="button"
      className="status-language status-focus"
      title={hint}
      aria-description={hint}
      aria-haspopup="menu"
      data-peek={peek || undefined}
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary || press.current) return
        skipClick.current = false
        event.currentTarget.setPointerCapture(event.pointerId)
        begin(event.pointerId)
      }}
      onPointerUp={(event) => {
        if (press.current?.source !== event.pointerId) return
        const box = event.currentTarget.getBoundingClientRect()
        end(event.clientX < box.left || event.clientX >= box.right || event.clientY < box.top || event.clientY >= box.bottom)
      }}
      onPointerCancel={(event) => {
        if (press.current?.source === event.pointerId) end(true)
      }}
      onLostPointerCapture={(event) => {
        if (press.current?.source === event.pointerId) end(true)
      }}
      onBlur={() => end(true)}
      onKeyDown={(event) => {
        if (event.key === ' ') {
          event.preventDefault()
          if (!event.repeat) begin('space')
        } else if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
          event.preventDefault()
          if (!event.repeat) void choose()
        } else if (event.key === 'Escape') end(true)
      }}
      onKeyUp={(event) => {
        if (event.key === ' ' && press.current?.source === 'space') {
          event.preventDefault()
          end(false)
        }
      }}
      onClick={(event) => {
        // Enter and assistive technology activate the button without a pointer.
        if (event.detail === 0 || !skipClick.current) void updateSettings({ focusUnit: nextFocusUnit(unit) })
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        void choose()
      }}
    >
      {t('status.focus', { unit: t(`focus.unit.${unit}`) })}
    </button>
  )
}
