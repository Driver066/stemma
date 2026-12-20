import { Bell, CheckCircle2, CircleAlert, Info, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { addMessage, alerts, computing, inlineMessages, notices, resetNotifications, toasts } from '../notifications'
import type { Kind, Message } from '../notifications'

function MessageText({ item }: { item: Message }) {
  const Icon = item.kind === 'toast' ? CheckCircle2 : item.kind === 'alert' ? CircleAlert : Info
  return <>
    <Icon size={16} aria-hidden="true" />
    <span>{item.text}{item.count > 1 && <strong> (×{item.count})</strong>}</span>
  </>
}

function Card({ item, dismiss }: { item: Message; dismiss: (id: number) => void }) {
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const sticky = item.kind === 'alert'
  useEffect(() => {
    setLeaving(false)
    if (sticky || hover || focus) return
    const timer = setTimeout(() => setLeaving(true), item.kind === 'toast' ? 3000 : 5000)
    return () => clearTimeout(timer)
  }, [item, sticky, hover, focus])
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => dismiss(item.id), 360)
    return () => clearTimeout(timer)
  }, [leaving, dismiss, item.id])
  return (
    <div className={item.kind === 'toast' ? 'app-toast' : 'app-notice'} role={sticky ? 'alert' : 'status'}
      data-kind={item.kind} data-leaving={leaving}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}>
      <MessageText item={item} />
      <button type="button" aria-label={t('app.dismiss')} onMouseDown={(event) => event.preventDefault()}
        onClick={() => dismiss(item.id)}><X size={15} /></button>
    </div>
  )
}

export function Notifications() {
  const [items, setItems] = useState<Message[]>([])
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(false)
  const [jobs, setJobs] = useState(0)
  const bell = useRef<HTMLButtonElement>(null)
  const history = useRef<HTMLDivElement>(null)
  const sequence = useRef(0)
  const dismiss = useCallback((id: number) => {
    setItems((list) => list.map((item) => item.id === id ? { ...item, visible: false } : item))
  }, [])
  useEffect(() => {
    const receive = (kind: Kind) => (text: string): void => {
      const id = ++sequence.current
      const reading = !!history.current
      setItems((list) => {
        const messages = addMessage(list, id, kind, text)
        if (reading && kind !== 'alert') messages[0].visible = false
        return messages
      })
      setUnread(!reading)
    }
    const stops = [
      notices.subscribe(receive('notice')), toasts.subscribe(receive('toast')),
      alerts.subscribe(receive('alert')), inlineMessages.subscribe(receive('inline')),
      computing.subscribe((delta) => setJobs((count) => count + delta)),
      resetNotifications.subscribe(() => {
        setItems([])
        setUnread(false)
        setOpen(false)
      })
    ]
    return () => stops.forEach((stop) => stop())
  }, [])
  const latest = items.find((item) => item.visible)
  useEffect(() => {
    if (!latest && !open) return
    const escape = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.repeat) return
      if (document.querySelector('[aria-modal="true"], dialog[open], [role="menu"], .cm-tooltip-autocomplete')) return
      if (open) {
        setOpen(false)
        bell.current?.focus()
      } else if (latest) dismiss(latest.id)
      event.preventDefault()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [latest, open, dismiss])
  useEffect(() => {
    if (!open) return
    const outside = (event: Event): void => {
      if (!history.current?.contains(event.target as Node) && !bell.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  const warning = items.some((item) => item.kind === 'alert' && item.visible)
  return <>
    {jobs > 0 && <span className="status-computing" role="status">{t('symbolic.working')}</span>}
    <button type="button" className="status-bell" ref={bell} data-unread={unread} data-warning={warning}
      title={t('notifications.title')} aria-label={t('notifications.title')} aria-expanded={open}
      onClick={() => {
        if (!open) setItems((list) => list.map((item) => item.kind === 'alert' ? item : { ...item, visible: false }))
        setOpen(!open)
        setUnread(false)
      }}>
      <Bell size={15} />
    </button>
    {open ? (
      <div className="notification-history" role="region" aria-label={t('notifications.title')} ref={history}>
        <header>{t('notifications.title')}
          <button type="button" disabled={!items.some((item) => item.kind !== 'alert' || !item.visible)}
            onClick={() => setItems((list) => list.filter((item) => item.kind === 'alert' && item.visible))}>
            {t('notifications.clear')}
          </button>
        </header>
        {!items.length && <p>{t('notifications.empty')}</p>}
        {items.map((item) => <div key={item.id} data-kind={item.kind}>
          <MessageText item={item} />
          {item.visible && item.kind === 'alert' && <button type="button" aria-label={t('app.dismiss')}
            onClick={() => dismiss(item.id)}><X size={15} /></button>}
        </div>)}
      </div>
    ) : (
      <div className="notification-stack">
        {items.filter((item) => item.visible).map((item) => <Card key={item.id} item={item} dismiss={dismiss} />)}
      </div>
    )}
  </>
}
