import { Brain, Coffee, Hourglass, Timer } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { countdownLeft, elapsed, formatClock, isRunning, pomodoroLeft, stopwatchClock } from '../../../shared/timer'
import type { TimerKind } from '../../../shared/timer'
import { t, useLocale } from '../i18n'
import { motionLevel } from '../motion'
import { focusEnded, useNow, useTimerState } from '../timer/store'
import { KIND_LABELS, PHASE_LABELS } from './TimerPanel'

/**
 * The timers that run, in the status bar, so that they can be seen with the
 * timer panel away; a countdown that has run out stays until it is seen to.
 * A click shows the timer in its panel.
 */
export function TimerStatus({ onOpen }: { onOpen(kind: TimerKind): void }) {
  useLocale()
  const state = useTimerState()
  const { stopwatch, countdown, pomodoro } = state
  const any = isRunning(stopwatch.run) || isRunning(countdown.run) || isRunning(pomodoro.run)
  const now = useNow(any, 500)
  // A focus session that just ended shows for a moment, with a leaf.
  const [done, setDone] = useState(false)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = focusEnded.subscribe(() => {
      if (motionLevel() === 'off') return
      setDone(true)
      clearTimeout(timer)
      timer = setTimeout(() => setDone(false), 2600)
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [])
  const items: { kind: TimerKind; icon: ReactNode; time: string; label: string; ended?: boolean }[] = []
  if (isRunning(stopwatch.run)) {
    items.push({ kind: 'stopwatch', icon: <Timer size={12} />, time: stopwatchClock(elapsed(stopwatch.run, now), false), label: t(KIND_LABELS.stopwatch) })
  }
  if (isRunning(countdown.run) || countdown.endedAt !== null) {
    items.push({
      kind: 'countdown',
      icon: <Hourglass size={12} />,
      time: countdown.endedAt !== null ? t('timer.timeUp') : formatClock(countdownLeft(state, now)),
      label: t(KIND_LABELS.countdown),
      ended: countdown.endedAt !== null
    })
  }
  if (isRunning(pomodoro.run) && !done) {
    items.push({
      kind: 'pomodoro',
      icon: pomodoro.phase === 'focus' ? <Brain size={12} /> : <Coffee size={12} />,
      time: formatClock(pomodoroLeft(state, now)),
      label: `${t(KIND_LABELS.pomodoro)} · ${t(PHASE_LABELS[pomodoro.phase])}`
    })
  }
  if (items.length === 0 && !done) return null
  return (
    <>
      {done && (
        <button
          type="button"
          className="status-timer status-focus-done"
          data-kind="pomodoro"
          title={`${t(KIND_LABELS.pomodoro)}${t('timer.statusHint')}`}
          onClick={() => onOpen('pomodoro')}
        >
          <span className="status-focus-fill" aria-hidden="true" />
          <svg className="status-focus-leaf" viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
            <path d="M3 16C3 8 8 3 16 2c0 8-5 13-13 14z" />
            <path className="status-focus-vein" d="M3 16L11 7" />
          </svg>
          <span>{t('timer.focusDone')}</span>
        </button>
      )}
      {items.map((item) => (
        <button
          key={item.kind}
          type="button"
          className="status-timer"
          data-kind={item.kind}
          data-ended={item.ended || undefined}
          data-phase={item.kind === 'pomodoro' ? pomodoro.phase : undefined}
          title={`${item.label}${t('timer.statusHint')}`}
          aria-label={`${item.label} ${item.time}`}
          onClick={() => onOpen(item.kind)}
        >
          {item.icon}
          <span>{item.time}</span>
        </button>
      ))}
    </>
  )
}

/** A dot on the timer panel's tab while any timer runs, or a countdown has run out. */
export function TimerBadge() {
  const { stopwatch, countdown, pomodoro } = useTimerState()
  const ended = countdown.endedAt !== null
  if (!ended && !isRunning(stopwatch.run) && !isRunning(countdown.run) && !isRunning(pomodoro.run)) return null
  return <span className="side-tab-dot timer-tab-dot" data-ended={ended || undefined} aria-hidden="true" />
}
