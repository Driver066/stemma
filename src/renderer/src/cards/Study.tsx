import { useEffect, useState } from 'react'
import { ArrowRight, CheckCircle2, Layers, ListRestart, PanelRight, SquareArrowOutUpRight, Shuffle } from 'lucide-react'
import { day, plan, queue } from '../../../shared/studyCards'
import type { Deck, Practice, StudyCard } from '../../../shared/studyCards'
import { recordEvent } from '../exercises/facts'
import { t, useLocale } from '../i18n'
import { PanelHelp } from '../panels/PanelHeader'
import { Review } from './Review'

interface Session {
  mode: Practice
  list: StudyCard[]
  index: number
  missed: number
}
export interface StudyRequest {
  deckId: string
  mode: Practice
}

interface Props {
  cards: StudyCard[]
  deck: Deck
  active: boolean
  saving: boolean
  create?: () => void
  openTab?: (request: StudyRequest) => void
  request?: StudyRequest
  save: (card: StudyCard) => Promise<boolean>
}

const practices = [
  ['free', Shuffle], ['mistakes', ListRestart]
] as const

export function Study({ cards, deck, active, saving, create, save, openTab, request }: Props) {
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

  function start(mode: Practice) {
    const list = queue(cards, deck.newLimit, mode, new Date())
    if (mode === 'free') {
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

  // A second click on the same activity brings back an unfinished answer.
  // Changes to the library while grading must not start a new round.
  useEffect(() => {
    if (!request || request.deckId !== deck.id) return
    const current = session?.list[session.index]
    if (current && session?.mode === request.mode && cards.some((item) =>
      item.id === current.id && item.version === current.version)) return
    start(request.mode)
  }, [request, deck.id])

  function launch(mode: Practice, count: number, content: React.ReactNode) {
    const label = t(`cards.${mode}`)
    const destination = t('cards.inSidebar', { name: label })
    const primary = <button type="button" className={mode === 'daily' ? 'card-primary' : 'card-practice'} data-practice={mode}
        title={openTab ? t('cards.inTab', { name: label }) : label}
        onClick={() => openTab ? openTab({ deckId: deck.id, mode }) : start(mode)} disabled={!count}>
        {content}{count ? (openTab ? <SquareArrowOutUpRight size={14} /> : <ArrowRight size={15} />) : null}
      </button>
    return <div className="card-launch">
      {mode === 'daily' ? primary : <div className="card-practice-item">
        {primary}
        {mode === 'mistakes' && <PanelHelp title={label} help={t('cards.mistakesHint')} />}
      </div>}
      {openTab && <button type="button" className="card-inline" data-inline={mode} aria-label={destination} title={destination}
        onClick={() => start(mode)} disabled={!count}><PanelRight size={15} /></button>}
    </div>
  }

  if (session) {
    const { mode, index, list, missed } = session
    const card = list[index]
    const current = card && cards.find((item) => item.id === card.id)
    const stop = () => setSession(undefined)
    const submit = async (next: StudyCard) => {
      if (!await save(next)) return
      recordEvent(mode === 'daily' ? 'cards:review' : 'cards:practice')
      setSession((current) => current === session ? { ...session, index: index + 1, missed: missed + Number(next.trouble) } : current)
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
          ? <Review key={card.id} card={card} mode={mode} saving={saving} onRate={submit} />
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
    {create && <button type="button" className="card-primary" onClick={create}>{t('cards.make')}<ArrowRight size={15} /></button>}
  </div>

  const { due, fresh, forecast, next } = plan(cards, deck.newLimit, now)
  const remaining = due.length + fresh.length
  const max = Math.max(1, ...forecast.map((item) => item.count))
  const reviewed = cards.filter(({ schedule }) => schedule.last_review && schedule.last_review >= day(now)).length
  return <div className="card-stack">
    <section className="card-plan card-stack">
      <div className="card-row">
        <div className="card-heading">
          <strong>{t('cards.daily')}</strong>
          {openTab && <PanelHelp title={t('cards.daily')} help={t('cards.locationHint')} />}
        </div>
        <small>{now.toLocaleDateString(locale, { month: 'short', day: 'numeric', weekday: 'short' })}</small>
      </div>
      <div className="card-stat">
        <div><b>{due.length}</b>{t('cards.due')}</div>
        <div><b>{fresh.length}</b>{t('cards.new')}</div>
        <div><b>{reviewed}</b>{t('cards.done')}</div>
      </div>
      {launch('daily', remaining, remaining ? t('cards.start', { n: String(remaining) }) :
        <>{t('cards.complete')}<CheckCircle2 size={15} /></>)}
      {next && <small>{t('cards.next', { time: next.toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) })}</small>}
      {!fresh.length && cards.some((item) => item.started === undefined) && <small>{t('cards.nextNew')}</small>}
    </section>
    <strong>{t('cards.practice')}</strong>
    <div className="card-practices">
      {practices.map(([mode, Icon]) => {
        const count = queue(cards, deck.newLimit, mode, now).length
        return <div key={mode}>{launch(mode, count,
          <><span><Icon size={16} />{t(`cards.${mode}`)}</span><small>{count}</small></>)}</div>
      })}
    </div>
    <section className="card-stack">
      <div className="card-heading">
        <strong>{t('cards.forecast')}</strong>
        <PanelHelp title={t('cards.forecast')} help={t('cards.forecastHint')} />
      </div>
      <div className="card-bars">
        {forecast.map(({ date, count }) => <div key={+date}>
          <span>{count}</span>
          <i style={{ height: Math.max(2, 52 * count / max) }} />
          <small>{date.getMonth() + 1}/{date.getDate()}</small>
        </div>)}
      </div>
    </section>
  </div>
}
