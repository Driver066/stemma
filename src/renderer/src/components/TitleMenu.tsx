import { Check, ChevronLeft, ChevronRight, Ellipsis } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { TitleMenuItem } from '../../../shared/api'
import { TITLE_MENU_KEY } from '../../../shared/shortcuts'
import { browserMenu } from '../pageCommands'
import { t, useLocale } from '../i18n'

interface OpenMenu {
  top: number
  path: TitleMenuItem[]
}

/** The title bar and its dropdown share one copy of the focused window's application menu. */
export function TitleMenu({ onWidth }: { onWidth(width: number): void }) {
  useLocale()
  const [menus, setMenus] = useState<TitleMenuItem[]>([])
  const [count, setCount] = useState(0)
  const [open, setOpen] = useState<OpenMenu | null>(null)
  const bar = useRef<HTMLDivElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  function close(): void {
    setOpen(null)
    const target = previousFocus.current
    previousFocus.current = null
    target?.focus({ preventScroll: true })
  }

  useEffect(() => window.stemma.menu.onBar((items) => {
    close()
    setMenus(items)
  }), [])

  // Keep the hidden buttons in the flex row to measure translations, font changes and zoom.
  useLayoutEffect(() => {
    const row = bar.current!
    const buttons = Array.from(row.querySelectorAll<HTMLButtonElement>(':scope > button'))
    const more = buttons.pop()!
    const measure = (): void => {
      const available = row.getBoundingClientRect().width
      const widths = buttons.map((button) => button.getBoundingClientRect().width)
      let width = widths.reduce((sum, value) => sum + value, 0)
      // Allow the search field to yield space before folding the last menus.
      onWidth(Math.ceil(width))
      let fit = widths.length
      if (width > available) {
        width += more.getBoundingClientRect().width
        while (fit > 0 && width > available) width -= widths[--fit]
      }
      setCount(fit)
    }
    measure()
    const observer = new ResizeObserver(measure)
    for (const node of [row, ...buttons, more]) observer.observe(node)
    return () => observer.disconnect()
  }, [menus, onWidth])

  const overflow = count < menus.length
  const total = count + Number(overflow)
  const parent = open?.path.at(-1) ?? (open && open.top < count ? menus[open.top] : null)
  const items = parent?.items ?? menus.slice(count)

  function show(top: number): void {
    setOpen({ top, path: [] })
  }

  function choose(item: TitleMenuItem): void {
    if (!open || !item.enabled) return
    if (item.items) setOpen({ ...open, path: [...open.path, item] })
    else {
      close()
      window.stemma.menu.choose(item.id)
    }
  }

  function back(): void {
    if (open) setOpen({ ...open, path: open.path.slice(0, -1) })
  }

  // Mouse use leaves the editor's selection and focus alone. On keyboard navigation
  // restore focus before even a native editing role (Copy, Paste, etc.) is dispatched.
  function focusItem(direction: number): void {
    const buttons = Array.from(popup.current!.querySelectorAll<HTMLButtonElement>('button:enabled'))
    if (!buttons.length) return
    if (!previousFocus.current && document.activeElement instanceof HTMLElement) previousFocus.current = document.activeElement
    const index = buttons.findIndex((button) => button === document.activeElement)
    const first = open?.path.length && buttons.length > 1 ? 1 : 0
    const next = index < 0 ? (direction > 0 ? first : buttons.length - 1) : (index + direction + buttons.length) % buttons.length
    buttons[next].focus({ preventScroll: true })
    buttons[next].scrollIntoView({ block: 'nearest' })
  }

  useLayoutEffect(() => {
    if (!open || !popup.current) return
    const anchor = bar.current!.querySelector('[aria-expanded="true"]')?.getBoundingClientRect()
    if (!anchor) return close()
    const panel = popup.current
    panel.style.left = Math.max(4, Math.min(anchor.left, window.innerWidth - panel.offsetWidth - 4)) + 'px'
    panel.style.top = anchor.bottom + 'px'
    panel.scrollTop = 0
    if (previousFocus.current) focusItem(1)
  }, [open, count])

  // F10 from a webview arrives over IPC. Bind the keys before the menu paints
  // so an immediate Escape sees the open menu even on the first frame.
  useLayoutEffect(() => {
    function outside(event: PointerEvent): void {
      if (!bar.current?.contains(event.target as Node)) close()
    }
    function toggle(target: Element | null = document.activeElement): void {
      if (!total || document.querySelector('[aria-modal="true"], dialog[open]')) return
      if (open) return close()
      if (target instanceof HTMLElement) previousFocus.current = target
      show(0)
    }
    // A focused webview receives its own keyboard events outside this document.
    const stop = browserMenu.subscribe(toggle)
    function key(event: KeyboardEvent): void {
      if (event.key === TITLE_MENU_KEY && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        if (!event.repeat) toggle()
      } else if (!open && event.target instanceof HTMLButtonElement && event.target.parentElement === bar.current && event.key === 'ArrowDown') {
        previousFocus.current = event.target
        show(0)
      } else if (!open) return
      else if (event.key === 'Escape') close()
      else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') focusItem(event.key === 'ArrowDown' ? 1 : -1)
      else if (event.key === 'ArrowLeft' && open.path.length) back()
      else if (event.key === 'ArrowRight' && event.target instanceof HTMLButtonElement && event.target.matches('.title-menu-popup [aria-haspopup]')) {
        event.target.click()
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        show((open.top + (event.key === 'ArrowLeft' ? -1 : 1) + total) % total)
      } else {
        if (event.key === 'Enter' || event.key === ' ') {
          if (popup.current?.contains(event.target as Node)) return
          focusItem(1)
          event.preventDefault()
          event.stopPropagation()
        } else close()
        return
      }
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener('keydown', key, true)
    if (open) {
      window.addEventListener('pointerdown', outside, true)
      window.addEventListener('blur', close)
      window.addEventListener('resize', close)
    }
    return () => {
      stop()
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', close)
    }
  }, [open, total])

  function heading(index: number, item?: TitleMenuItem) {
    const hidden = item ? index >= count : !overflow
    return (
      <button
        key={item?.id ?? 'more'}
        type="button"
        role="menuitem"
        aria-hidden={hidden}
        aria-label={item ? undefined : t('titleBar.more')}
        aria-haspopup="menu"
        aria-expanded={!hidden && open?.top === index}
        tabIndex={index === 0 && !hidden ? 0 : -1}
        onMouseEnter={() => { if (open && open.top !== index) show(index) }}
        onClick={(event) => {
          if (open?.top === index) return close()
          if (event.detail === 0) previousFocus.current = event.currentTarget
          show(index)
        }}
      >
        {item ? item.label : <Ellipsis size={16} />}
      </button>
    )
  }

  return (
    <div className="title-menu" role="menubar" aria-label={t('titleBar.menu')} ref={bar} onMouseDown={(e) => { if ((e.target as Element).closest('button')) e.preventDefault() }}>
      {menus.map((item, index) => heading(index, item))}
      {heading(count)}
      {open && (
        <div key={parent?.id ?? 'overflow'} ref={popup} className="title-menu-popup" role="menu" aria-label={parent?.label ?? t('titleBar.more')}>
          {open.path.length > 0 && (
            <button type="button" role="menuitem" tabIndex={-1} className="title-menu-back" onClick={back}>
              <ChevronLeft size={14} /> {t('titleBar.back')} · {parent?.label}
            </button>
          )}
          {items.map((item) => item.type === 'separator' ? <hr key={item.id} /> : (
            <button
              key={item.id}
              type="button"
              role={item.type === 'checkbox' ? 'menuitemcheckbox' : item.type === 'radio' ? 'menuitemradio' : 'menuitem'}
              aria-checked={item.checked}
              aria-haspopup={item.items ? 'menu' : undefined}
              tabIndex={-1}
              disabled={!item.enabled}
              onClick={() => choose(item)}
            >
              <span>{item.checked && <Check size={14} />}</span>
              <span>{item.label}</span>
              {item.items ? <ChevronRight size={14} /> : item.shortcut && <kbd>{item.shortcut}</kbd>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
