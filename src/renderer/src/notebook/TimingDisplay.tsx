import { Check, Clock, Timer, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { t } from '../i18n'
import { duration } from './timing'
import type { CellTiming, TimingSummary } from './timing'

/** Keep ticks local to the live digits, out of the notebook editor and its save path. */
function Elapsed({ start }: { start: number }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 100)
    return () => clearInterval(timer)
  }, [])
  return <span>{duration(performance.now() - start, true)}</span>
}

const localTime = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3, hourCycle: 'h23'
})
const clock = (at: number): string => localTime.format(performance.timeOrigin + at)

export function CellDuration({ timing, queued, edited }: { timing?: CellTiming; queued: boolean; edited: boolean }) {
  if (queued) return <div className="nb-duration" data-state="queued">{t('notebook.time.queued')}</div>
  if (!timing) return null
  const { start, end } = timing
  if (end === undefined) {
    return (
      <div className="nb-duration" data-state="running">
        <Clock size={12} /> {t('notebook.time.running')} <Elapsed start={start} />
      </div>
    )
  }
  const { outcome } = timing
  const label = t(`notebook.time.${outcome}`)
  const ms = end - start
  const title = t('notebook.time.detail', { start: clock(start), end: clock(end), ms: ms > 0 && ms < 1 ? '<1' : String(Math.round(ms)) })
  return (
    <div className="nb-duration" data-state={outcome} title={label + '\n' + title}>
      {outcome === 'ok' ? <Check size={13} strokeWidth={2.5} aria-label={label} /> : <X size={13} />}
      {edited && <span>{t('notebook.time.previous')}</span>}
      {outcome !== 'ok' && <span>{label}</span>}
      <span>{duration(ms)}</span>
    </div>
  )
}

export function NotebookDuration({ timing }: { timing: TimingSummary }) {
  const id = useId()
  const { active, full, latest, session, failed } = timing
  const last = full === undefined ? '—' : duration(full)
  const failure = failed && t(`notebook.time.${failed.outcome}`) + ' · ' + duration(failed.duration)
  return (
    <span
      className="status-nb-time"
      tabIndex={0}
      aria-describedby={id}
      onKeyDown={(event) => {
        if (event.key === 'Escape') event.currentTarget.blur()
      }}
    >
      <Timer size={13} />
      {active ? (
        <>{t(`notebook.time.${active.scope}`)} <Elapsed start={active.start} /></>
      ) : full === undefined && failure ? (
        <>{t('notebook.time.all')} · {failure}</>
      ) : (
        <><span className="nb-time-label">{t('notebook.time.full')}</span><span>{last}</span></>
      )}
      <span className="nb-time-details" role="tooltip" id={id}>
        <span>{t('notebook.time.full')}</span><b>{last}</b>
        <span>{t('notebook.time.latest')}</span><b>{duration(latest)}</b>
        <span>{t('notebook.time.session')}</span><b>{duration(session)}</b>
        {failure && !active && <span className="nb-time-failure">{t('notebook.time.all')} · {failure}</span>}
      </span>
    </span>
  )
}
