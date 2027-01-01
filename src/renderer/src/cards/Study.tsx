import { useEffect, useState } from 'react'
import { ArrowRight, CheckCircle2, Headphones, Keyboard, Layers, ListRestart, Shuffle } from 'lucide-react'
import { day, plan, queue } from '../../../shared/studyCards'
import type { Deck, Practice, StudyCard } from '../../../shared/studyCards'
import { recordEvent } from '../exercises/facts'
import { t, useLocale } from '../i18n'
import { Review } from './Review'

interface Session {
  mode: Practice
  list: StudyCard[]
  index: number
  missed: number
}
interface Props {
  cards: StudyCard[]
  deck: Deck
  active: boolean
  saving: boolean
  create: () => void
  save: (card: StudyCard) => Promise<boolean>
}

const practices = [
  ['free', Shuffle], ['mistakes', ListRestart], ['spell', Keyboard], ['listen', Headphones]
] as const

export function Study({ cards, deck, active, saving, create, save }: Props) {
  const locale = useLocale()
  const [now, setNow] = useState(() => new Date())
  const [session, setSession] = useState<Session>()
  useEffect(() => {
    if (!active || session) return
    const tick = () => setNow(new Date())
    tick()
    const timer = setInterval(tick, 10000)
    return () => clearInterval(timer)
  }, [active, session])

  if (session) {
    const { mode, index, list, missed } = session
    const card = list[index]
    const current = card && cards.find((item) => item.id === card.id)
    const stop = () => setSession(undefined)
    const submit = async (next: StudyCard) => {
      if (!await save(next)) return
      recordEvent(mode === 'daily' ? 'cards:review' : 'cards:practice')
      setSession({ ...session, index: index + 1, missed: missed + Number(next.trouble) })
    }
    return <div className="card-stack">
      <div className="card-row">
        <strong>{t(`cards.${mode}`)}</strong>
        {card && <button type="button" className="card-link" disabled={saving} onClick={stop}>{t('cards.stop')}</button>}
      </div>
      {card ? <>
        <div className="card-row">
          <progress max={list.length} value={index} />
          <small>{t('cards.count', { n: String(index + 1), total: String(list.length) })}</small>
        </div>
        {current?.version === card.version
          ? <Review key={card.id} card={card} active={active} mode={mode} saving={saving} onRate={submit} />
          : <small role="alert">{t('cards.stale')}</small>}
      </> : <div className="card-stack card-finished">
        <CheckCircle2 size={32} />
        <strong>{t('cards.finished')}</strong>
        <span>{t('cards.result', { total: String(list.length), missed: String(missed) })}</span>
        <button type="button" className="card-primary" onClick={stop}>{t('cards.return')}</button>
      </div>}
    </div>
  }

  if (!cards.length) return <div className="card-stack card-finished">
    <Layers size={34} />
    <p>{t('cards.empty')}</p>
    <button type="button" className="card-primary" onClick={create}>{t('cards.make')}<ArrowRight size={15} /></button>
  </div>

  const { due, fresh, forecast, next } = plan(cards, deck.newLimit, now)
  const remaining = due.length + fresh.length
  const max = Math.max(1, ...forecast.map((item) => item.count))
  const reviewed = cards.filter(({ schedule }) => schedule.last_review && schedule.last_review >= day(now)).length
  function start(mode: Practice) {
    const list = queue(cards, deck.newLimit, mode, new Date())
    if (mode === 'free' || mode === 'listen' || mode === 'spell') {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        const temp = list[i]
        list[i] = list[j]
        list[j] = temp
      }
    }
    if (list.length) setSession({ mode, list, index: 0, missed: 0 })
    else setNow(new Date())
  }
  return <div className="card-stack">
    <section className="card-plan card-stack">
      <div className="card-row"><strong>{t('cards.daily')}</strong>
        <small>{now.toLocaleDateString(locale, { month: 'short', day: 'numeric', weekday: 'short' })}</small>
      </div>
      <div className="card-stat">
        <div><b>{due.length}</b>{t('cards.due')}</div>
        <div><b>{fresh.length}</b>{t('cards.new')}</div>
        <div><b>{reviewed}</b>{t('cards.done')}</div>
      </div>
      <button type="button" className="card-primary" data-practice="daily" onClick={() => start('daily')} disabled={!remaining}>
        {remaining ? t('cards.start', { n: String(remaining) }) : t('cards.complete')}{remaining ? <ArrowRight size={15}/> : <CheckCircle2 size={15} />}
      </button>
      {next && <small>{t('cards.next', { time: next.toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) })}</small>}
      {!fresh.length && cards.some((item) => item.started === undefined) && <small>{t('cards.nextNew')}</small>}
    </section>
    <strong>{t('cards.practice')}</strong>
    <div className="card-practices">
      {practices.map(([mode, Icon]) => {
        const count = queue(cards, deck.newLimit, mode, now).length
        return <button type="button" data-practice={mode} key={mode} disabled={!count} onClick={() => start(mode)}>
          <Icon size={16} />{t(`cards.${mode}`)}<small>{count}</small>
        </button>
      })}
    </div>
    <small>{t('cards.spellHint')}</small>
    <section className="card-stack">
      <strong>{t('cards.forecast')}</strong>
      <div className="card-bars">
        {forecast.map(({ date, count }) => <div key={+date}>
          <span>{count}</span>
          <i style={{ height: Math.max(2, 52 * count / max) }} />
          <small>{date.getMonth() + 1}/{date.getDate()}</small>
        </div>)}
      </div>
      <small>{t('cards.forecastHint')}</small>
    </section>
  </div>
}
