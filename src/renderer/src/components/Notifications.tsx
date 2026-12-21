import { Bell, CheckCircle2, CircleAlert, Info, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { getLocale, t } from '../i18n'
import {
  addMessage, alerts, clearHistory, computing, emptyNotifications, inlineMessages,
  notices, removeMessage, resetNotifications, toasts
} from '../notifications'
import type { Kind, Message } from '../notifications'

function MessageTime({ time }: { time: number }) {
  const date = new Date(time)
  const today = date.toDateString() === new Date().toDateString()
  const locale = getLocale()
  const label = date.toLocaleString(locale, {
    dateStyle: today ? undefined : 'short', timeStyle: 'medium', hourCycle: 'h23'
  })
  return <time dateTime={date.toISOString()} title={date.toLocaleString(locale)}>{label}</time>
}

function MessageText({ item, showTime }: { item: Message; showTime?: boolean }) {
  const Icon = item.kind === 'toast' ? CheckCircle2 : item.kind === 'alert' ? CircleAlert : Info
  return <>
    <Icon size={16} aria-hidden="true" />
    <span>
      {item.text}{item.count > 1 && <strong> (×{item.count})</strong>}
      {showTime && <MessageTime time={item.time} />}
    </span>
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
  const [{ cards, history: rows }, setItems] = useState(emptyNotifications)
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(false)
  const [jobs, setJobs] = useState(0)
  const bell = useRef<HTMLButtonElement>(null)
  const history = useRef<HTMLDivElement>(null)
  const sequence = useRef(0)
  const dismiss = useCallback((id: number) => {
    setItems((state) => ({ ...state, cards: state.cards.filter((item) => item.id !== id) }))
  }, [])
  useEffect(() => {
    const receive = (kind: Kind) => (text: string): void => {
      const event = { id: ++sequence.current, kind, text, time: Date.now() }
      const reading = !!history.current
      setItems((state) => addMessage(state, event, reading))
      setUnread(!reading)
    }
    const stops = [
      notices.subscribe(receive('notice')), toasts.subscribe(receive('toast')),
      alerts.subscribe(receive('alert')), inlineMessages.subscribe(receive('inline')),
      computing.subscribe((delta) => setJobs((count) => count + delta)),
      resetNotifications.subscribe(() => {
        setItems(emptyNotifications)
        setUnread(false)
        setOpen(false)
      })
    ]
    return () => stops.forEach((stop) => stop())
  }, [])
  const latest = cards[0]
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
  const warning = cards.some((item) => item.kind === 'alert')
  return <>
    {jobs > 0 && <span className="status-computing" role="status">{t('symbolic.working')}</span>}
    <button type="button" className="status-bell" ref={bell} data-unread={unread} data-warning={warning}
      title={t('notifications.title')} aria-label={t('notifications.title')} aria-expanded={open}
      onClick={() => {
        if (!open) setItems((state) => ({ ...state, cards: state.cards.filter((card) => card.kind === 'alert') }))
        setOpen(!open)
        setUnread(false)
      }}>
      <Bell size={15} />
    </button>
    {open ? (
      <div className="notification-history" role="region" aria-label={t('notifications.title')} ref={history}>
        <header>{t('notifications.title')}
          <button type="button" disabled={rows.length === cards.length} onClick={() => setItems(clearHistory)}>
            {t('notifications.clear')}
          </button>
        </header>
        {!rows.length && <p>{t('notifications.empty')}</p>}
        {rows.map((item) => <div key={item.id} data-kind={item.kind}>
          <MessageText item={item} showTime />
          <button type="button" aria-label={t('notifications.remove', { message: item.text })}
            onClick={() => setItems((state) => removeMessage(state, item.id))}><X size={15} /></button>
        </div>)}
      </div>
    ) : (
      <div className="notification-stack">
        {cards.map((item) => <Card key={item.kind + ':' + item.text} item={item} dismiss={dismiss} />)}
      </div>
    )}
  </>
}
