import { useEffect, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import { getSettings } from '../settings'

const isMac = /Mac/.test(navigator.platform)

/** Whether Cmd (Ctrl on Windows and Linux), which shows previews of links, is held. */
const modifierHeld = (event: { metaKey: boolean; ctrlKey: boolean }): boolean => (isMac ? event.metaKey : event.ctrlKey)

/** How long the mouse rests on an item before its preview shows, as for links. */
const PEEK_DELAY = { hover: 450, key: 60 }
/** How long a preview stays after the mouse leaves, so that it can move into it. */
const PEEK_HIDE_DELAY = 200

/** Show a preview for the hovered item according to the link preview setting. */
export function usePeek<T>(): {
  shown: { id: T; anchor: HTMLElement } | null
  hover(event: ReactMouseEvent<HTMLElement>, id: T): void
  leave(): void
  keep(): void
  hide(): void
} {
  const [shown, setShown] = useState<{ id: T; anchor: HTMLElement } | null>(null)
  const hovered = useRef<{ id: T; anchor: HTMLElement } | null>(null)
  const showTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const shownRef = useRef(shown)
  shownRef.current = shown

  const clear = (timer: typeof showTimer): void => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
  }
  const show = (): void => {
    clear(showTimer)
    clear(hideTimer)
    if (hovered.current?.anchor.isConnected) setShown({ ...hovered.current })
  }

  useEffect(() => {
    // Pressing the key while the mouse rests on an item shows its preview.
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        clear(showTimer)
        setShown(null)
        return
      }
      if (event.key !== (isMac ? 'Meta' : 'Control') || getSettings().linkPreview !== 'modifier') return
      if (hovered.current && shownRef.current?.id !== hovered.current.id) show()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      clear(showTimer)
      clear(hideTimer)
    }
  }, [])

  return {
    shown,
    hover(event, id) {
      const anchor = event.currentTarget
      clear(hideTimer)
      if (hovered.current?.id !== id) {
        clear(showTimer)
        hovered.current = { id, anchor }
        if (shownRef.current && shownRef.current.id !== id) setShown(null)
      }
      if (shownRef.current?.id === id) return
      const mode = getSettings().linkPreview
      if (mode === 'off' || (mode === 'modifier' && !modifierHeld(event))) return
      if (showTimer.current === null) showTimer.current = setTimeout(show, mode === 'modifier' ? PEEK_DELAY.key : PEEK_DELAY.hover)
    },
    leave() {
      hovered.current = null
      clear(showTimer)
      if (hideTimer.current === null) {
        hideTimer.current = setTimeout(() => {
          hideTimer.current = null
          setShown(null)
        }, PEEK_HIDE_DELAY)
      }
    },
    keep() {
      clear(hideTimer)
    },
    hide() {
      hovered.current = null
      clear(showTimer)
      clear(hideTimer)
      setShown(null)
    }
  }
}
