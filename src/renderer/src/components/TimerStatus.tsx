import { Brain, Coffee, Hourglass, Pause, Play, Timer } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { countdownLeft, elapsed, formatClock, isActive, isRunning, pomodoroLeft, stopwatchClock } from '../../../shared/timer'
import type { TimerKind } from '../../../shared/timer'
import { t, useLocale } from '../i18n'
import { motionLevel } from '../motion'
import { recordEvent } from '../exercises/facts'
import { focusEnded, getTimerState, timerAct, useNow, useTimerState } from '../timer/store'
import { KIND_LABELS, PHASE_LABELS } from './TimerPanel'

/**
 * Running and paused timers in the status bar, so that they can be seen with the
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
  if (isActive(state, 'stopwatch')) {
    items.push({ kind: 'stopwatch', icon: <Timer size={12} />, time: stopwatchClock(elapsed(stopwatch.run, now), false), label: t(KIND_LABELS.stopwatch) })
  }
  if (isActive(state, 'countdown')) {
    items.push({
      kind: 'countdown',
      icon: <Hourglass size={12} />,
      time: countdown.endedAt !== null ? t('timer.timeUp') : formatClock(countdownLeft(state, now)),
      label: t(KIND_LABELS.countdown),
      ended: countdown.endedAt !== null
    })
  }
  if (isActive(state, 'pomodoro') && !done) {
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
      {items.map((item) => {
        const { kind, label, ended } = item
        const running = isRunning(state[kind].run)
        const action = t(running ? 'timer.pause' : 'timer.resume')
        const toggle = (): void => {
          // A different window might have reset or ended this timer while a menu was open.
          const latest = getTimerState()
          if (!isActive(latest, kind) || isRunning(latest[kind].run) !== running) return
          if (kind === 'countdown' && latest.countdown.endedAt !== null) return
          timerAct({ type: running ? 'pause' : 'start', timer: kind })
          recordEvent(running ? 'timer:status-pause' : 'timer:status-resume')
        }
        const menu = async (): Promise<void> => {
          const choice = await window.stemma.showContextMenu([
            ...(!ended ? [{ id: 'toggle', label: action }] : []),
            ...(kind === 'stopwatch' && running ? [{ id: 'lap', label: t('timer.lap') }] : []),
            ...(kind === 'countdown' ? [{ id: 'minute', label: t('timer.addMinute') }] : [])
          ])
          if (choice === 'toggle') toggle()
          if (choice === 'lap' && isRunning(getTimerState().stopwatch.run)) {
            timerAct({ type: 'lap' })
            recordEvent('timer:lap')
          }
          if (choice === 'minute' && isActive(getTimerState(), 'countdown')) timerAct({ type: 'add-time', ms: 60_000 })
        }
        return (
          <span
            key={kind}
            className="status-clock"
            data-paused={!running && !ended || undefined}
            onContextMenu={(event) => {
              event.preventDefault()
              void menu()
            }}
          >
            <button
              type="button"
              className="status-timer"
              data-kind={kind}
              data-ended={ended || undefined}
              data-phase={kind === 'pomodoro' ? pomodoro.phase : undefined}
              title={label + t('timer.statusHint')}
              aria-label={label + ' ' + item.time}
              onClick={() => onOpen(kind)}
            >
              {item.icon}
              <span>{item.time}</span>
            </button>
            {!ended && (
              <button
                type="button"
                className="status-clock-action"
                title={action + ' · ' + label}
                aria-label={action + ' · ' + label}
                onMouseDown={(event) => event.preventDefault()}
                onClick={toggle}
              >
                {running ? <Pause size={12} /> : <Play size={12} fill="currentColor" />}
              </button>
            )}
          </span>
        )
      })}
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
