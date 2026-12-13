import { Flag, Pause, Play, RotateCcw, SkipForward } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import {
  COUNTDOWN_PRESETS,
  countdownLeft,
  elapsed,
  formatClock,
  formatDuration,
  isActive,
  isRunning,
  parseDuration,
  phaseLength,
  pomodoroLeft,
  POMODORO_PHASES,
  PREF_LIMITS,
  sessionsToday,
  TIMER_KINDS
} from '../../../shared/timer'
import type { PomodoroPhase, TimerKind, TimerPrefs, TimerState } from '../../../shared/timer'
import { recordEvent } from '../exercises/facts'
import { createChannel } from '../events'
import { t, useLocale } from '../i18n'
import type { MessageKey } from '../../../shared/i18n'
import { timerAct, useNow, useTimerState } from '../timer/store'

/**
 * The timer panel: a stopwatch, a countdown and a pomodoro timer, one page
 * each. They run in the main process, so each goes on while another page,
 * another panel or no window at all is in front; the status bar shows the
 * ones that run.
 */

const KIND_KEY = 'stemma.timer.kind'

export const KIND_LABELS: Record<TimerKind, MessageKey> = {
  stopwatch: 'timer.stopwatch',
  countdown: 'timer.countdown',
  pomodoro: 'timer.pomodoro'
}

export const PHASE_LABELS: Record<PomodoroPhase, MessageKey> = {
  focus: 'timer.phase.focus',
  short: 'timer.phase.short',
  long: 'timer.phase.long'
}

/** Asks the panel to show one of its timers, as when the status bar's is clicked. */
const kindRequests = createChannel<TimerKind>()

export function showTimerKind(kind: TimerKind): void {
  localStorage.setItem(KIND_KEY, kind)
  kindRequests.publish(kind)
}

function savedKind(): TimerKind {
  return TIMER_KINDS.find((kind) => kind === localStorage.getItem(KIND_KEY)) ?? 'pomodoro'
}

interface TimerPanelProps {
  /** In front of a bar that shows: it ticks often only then. */
  active: boolean
}

export function TimerPanel({ active }: TimerPanelProps) {
  useLocale()
  const state = useTimerState()
  const [kind, setKind] = useState<TimerKind>(savedKind)
  useEffect(() => kindRequests.subscribe(setKind), [])

  const choose = (next: TimerKind): void => {
    setKind(next)
    localStorage.setItem(KIND_KEY, next)
  }

  // Space starts and pauses, as on a stopwatch; L takes a lap, R resets. Not while typing in a field.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const target = event.target as HTMLElement
    if (target.closest('input, select, textarea') || event.metaKey || event.ctrlKey || event.altKey) return
    const key = event.key.toLowerCase()
    // A button in focus takes Space itself.
    if (key === ' ' && target.closest('button')) return
    if (key === ' ') {
      event.preventDefault()
      toggle(state, kind)
    } else if (key === 'l' && kind === 'stopwatch') timerAct({ type: 'lap' })
    else if (key === 'r') timerAct({ type: 'reset', timer: kind })
  }

  return (
    // Takes the focus when clicked anywhere, for the keys.
    <div className="timer-panel" tabIndex={-1} onKeyDown={onKeyDown}>
      <div className="draft-segmented timer-kinds" role="radiogroup" aria-label={t('timer.title')}>
        {TIMER_KINDS.map((each) => (
          <button key={each} type="button" role="radio" aria-checked={kind === each} data-kind={each} onClick={() => choose(each)}>
            {t(KIND_LABELS[each])}
            {kind !== each && isRunning(runOf(state, each)) && <span className="timer-running-dot" aria-label={t('timer.running')} />}
          </button>
        ))}
      </div>
      {kind === 'stopwatch' && <Stopwatch state={state} active={active} />}
      {kind === 'countdown' && <Countdown state={state} active={active} />}
      {kind === 'pomodoro' && <Pomodoro state={state} active={active} />}
      <div className="timer-general">
        <Check label={t('timer.sound')} checked={state.prefs.sound} onChange={(sound) => timerAct({ type: 'prefs', prefs: { sound } })} />
        <Check label={t('timer.notify')} checked={state.prefs.notify} onChange={(notify) => timerAct({ type: 'prefs', prefs: { notify } })} />
      </div>
    </div>
  )
}

function runOf(state: TimerState, kind: TimerKind) {
  return state[kind].run
}

function toggle(state: TimerState, kind: TimerKind): void {
  if (isRunning(runOf(state, kind))) timerAct({ type: 'pause', timer: kind })
  else {
    timerAct({ type: 'start', timer: kind })
    recordEvent(`timer:${kind}`)
  }
}

function StartButton({ state, kind, primary = true }: { state: TimerState; kind: TimerKind; primary?: boolean }) {
  const running = isRunning(runOf(state, kind))
  const resumes = !running && runOf(state, kind).banked > 0 && !(kind === 'countdown' && state.countdown.endedAt !== null)
  const label = t(running ? 'timer.pause' : resumes ? 'timer.resume' : 'timer.start')
  return (
    <button
      type="button"
      className={primary ? 'timer-button timer-primary' : 'timer-button'}
      data-action={running ? 'pause' : 'start'}
      onClick={() => toggle(state, kind)}
    >
      {running ? <Pause size={15} /> : <Play size={15} />}
      {label}
    </button>
  )
}

function ResetButton({ state, kind }: { state: TimerState; kind: TimerKind }) {
  const fresh = kind === 'pomodoro' ? !isActive(state, kind) && state.pomodoro.phase === 'focus' && state.pomodoro.round === 0 : !isActive(state, kind)
  return (
    <button type="button" className="timer-button" data-action="reset" disabled={fresh} title={t('timer.resetHint')} onClick={() => timerAct({ type: 'reset', timer: kind })}>
      <RotateCcw size={14} />
      {t('timer.reset')}
    </button>
  )
}

function Stopwatch({ state, active }: { state: TimerState; active: boolean }) {
  const { run, laps } = state.stopwatch
  const running = isRunning(run)
  const now = useNow(running, active ? 100 : 1000)
  const time = elapsed(run, now)
  // Newest first, each with the time since the one before.
  const rows = [...laps, ...(running || run.banked > 0 ? [time] : [])]
    .map((at, index, all) => ({ index, at, split: at - (index > 0 ? all[index - 1] : 0), current: index === laps.length }))
    .reverse()
  return (
    <section className="timer-page" data-kind="stopwatch">
      <div className="timer-clock" role="timer" aria-live="off" data-state={running ? 'running' : 'stopped'}>
        {formatClock(time, { tenths: true })}
      </div>
      <div className="timer-buttons">
        <StartButton state={state} kind="stopwatch" />
        <button type="button" className="timer-button" data-action="lap" disabled={!running} onClick={() => {
          timerAct({ type: 'lap' })
          recordEvent('timer:lap')
        }}>
          <Flag size={14} />
          {t('timer.lap')}
        </button>
        <ResetButton state={state} kind="stopwatch" />
      </div>
      {laps.length > 0 && (
        <table className="timer-laps">
          <thead>
            <tr>
              <th>{t('timer.lapNumber')}</th>
              <th>{t('timer.lapSplit')}</th>
              <th>{t('timer.lapTotal')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.index} data-current={row.current || undefined}>
                <td>{row.index + 1}</td>
                <td>{formatClock(row.split, { tenths: true })}</td>
                <td>{formatClock(row.at, { tenths: true })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="timer-hint muted">{t('timer.keysHint')}</p>
    </section>
  )
}

/** A ring that empties as the time runs out, around the clock. */
function Ring({ fraction, phase, children }: { fraction: number; phase?: string; children: ReactNode }) {
  const radius = 54
  const length = 2 * Math.PI * radius
  return (
    <div className="timer-ring" data-phase={phase}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="timer-ring-track" cx="60" cy="60" r={radius} />
        <circle
          className="timer-ring-fill"
          cx="60"
          cy="60"
          r={radius}
          strokeDasharray={length}
          strokeDashoffset={length * (1 - Math.min(1, Math.max(0, fraction)))}
          transform="rotate(-90 60 60)"
        />
      </svg>
      <div className="timer-ring-inside">{children}</div>
    </div>
  )
}

function Countdown({ state, active }: { state: TimerState; active: boolean }) {
  const { countdown } = state
  const running = isRunning(countdown.run)
  const now = useNow(running, active ? 200 : 1000)
  const left = countdownLeft(state, now)
  const ended = countdown.endedAt !== null
  const [text, setText] = useState(() => formatDuration(countdown.duration))
  const [invalid, setInvalid] = useState(false)
  const editing = useRef(false)
  /** Enter or Escape has dealt with the field already when it loses the focus. */
  const handled = useRef(false)
  /** Something was typed since the field took the focus: only then does leaving it set the length, which resets the countdown. */
  const edited = useRef(false)
  // The field follows the length when it changes elsewhere, unless it is being typed in.
  useEffect(() => {
    if (!editing.current) setText(formatDuration(countdown.duration))
  }, [countdown.duration])

  const apply = (): boolean => {
    const ms = parseDuration(text)
    if (ms === null) {
      setInvalid(true)
      return false
    }
    setInvalid(false)
    if (ms !== countdown.duration || isActive(state, 'countdown')) timerAct({ type: 'set-duration', ms })
    setText(formatDuration(ms))
    return true
  }

  return (
    <section className="timer-page" data-kind="countdown" data-ended={ended || undefined}>
      <Ring fraction={countdown.duration > 0 ? left / countdown.duration : 0}>
        <div className="timer-clock" role="timer" aria-live="off" data-state={ended ? 'ended' : running ? 'running' : 'stopped'}>
          {formatClock(left)}
        </div>
        <div className="timer-under">{ended ? t('timer.timeUp') : t('timer.of', { duration: formatClock(countdown.duration) })}</div>
      </Ring>
      <div className="timer-buttons">
        <StartButton state={state} kind="countdown" />
        <button
          type="button"
          className="timer-button"
          data-action="add-minute"
          title={ended ? t('timer.snoozeHint') : undefined}
          onClick={() => timerAct({ type: 'add-time', ms: 60_000 })}
        >
          {t('timer.addMinute')}
        </button>
        <ResetButton state={state} kind="countdown" />
      </div>
      <div className="timer-field">
        <label htmlFor="timer-duration">{t('timer.length')}</label>
        <input
          id="timer-duration"
          className="formula-search"
          value={text}
          spellCheck={false}
          aria-invalid={invalid || undefined}
          placeholder={t('timer.lengthPlaceholder')}
          disabled={running}
          onFocus={() => {
            editing.current = true
            edited.current = false
          }}
          onChange={(event) => {
            setText(event.target.value)
            setInvalid(false)
            edited.current = true
          }}
          onBlur={() => {
            editing.current = false
            if (handled.current || !edited.current) {
              handled.current = false
              return
            }
            if (!apply()) setText(formatDuration(countdown.duration))
            setInvalid(false)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              // Unchanged, it starts or resumes the countdown as it is.
              if (!edited.current || apply()) {
                timerAct({ type: 'start', timer: 'countdown' })
                recordEvent('timer:countdown')
                handled.current = true
                event.currentTarget.blur()
              }
            } else if (event.key === 'Escape') {
              setText(formatDuration(countdown.duration))
              setInvalid(false)
              handled.current = true
              event.currentTarget.blur()
            }
          }}
        />
      </div>
      {invalid && <p className="timer-error">{t('timer.lengthInvalid')}</p>}
      <div className="timer-presets" role="group" aria-label={t('timer.presets')}>
        {COUNTDOWN_PRESETS.map((minutes) => (
          <button
            key={minutes}
            type="button"
            className="timer-preset"
            aria-pressed={countdown.duration === minutes * 60_000}
            disabled={running}
            onClick={() => {
              timerAct({ type: 'set-duration', ms: minutes * 60_000 })
              setText(String(minutes))
              setInvalid(false)
            }}
          >
            {t('timer.minutesShort', { count: String(minutes) })}
          </button>
        ))}
      </div>
      <p className="timer-hint muted">{t('timer.lengthHint')}</p>
    </section>
  )
}

function Pomodoro({ state, active }: { state: TimerState; active: boolean }) {
  const { pomodoro, prefs } = state
  const running = isRunning(pomodoro.run)
  const now = useNow(running, active ? 200 : 1000)
  const left = pomodoroLeft(state, now)
  const length = phaseLength(prefs, pomodoro.phase)
  const today = sessionsToday(state, now)
  const [showPrefs, setShowPrefs] = useState(false)
  // The sessions of this round of focus, up to the long break: done ones filled, the one under way half.
  const inRound = pomodoro.round % prefs.longEvery
  const dots = Array.from({ length: prefs.longEvery }, (_, index) =>
    index < inRound || (pomodoro.phase === 'long' && pomodoro.round > 0) ? 'done' : index === inRound && pomodoro.phase === 'focus' ? 'current' : 'todo'
  )
  return (
    <section className="timer-page" data-kind="pomodoro" data-phase={pomodoro.phase}>
      <div className="draft-segmented timer-phases" role="radiogroup" aria-label={t('timer.phase')}>
        {POMODORO_PHASES.map((phase) => (
          <button
            key={phase}
            type="button"
            role="radio"
            aria-checked={pomodoro.phase === phase}
            data-phase={phase}
            onClick={() => pomodoro.phase !== phase && timerAct({ type: 'set-phase', phase })}
          >
            {t(PHASE_LABELS[phase])}
          </button>
        ))}
      </div>
      <Ring fraction={length > 0 ? left / length : 0} phase={pomodoro.phase}>
        <div className="timer-clock" role="timer" aria-live="off" data-state={running ? 'running' : 'stopped'}>
          {formatClock(left)}
        </div>
        <div className="timer-under">{t(PHASE_LABELS[pomodoro.phase])}</div>
      </Ring>
      <div className="timer-dots" title={t('timer.roundHint', { count: String(prefs.longEvery) })}>
        {dots.map((dot, index) => (
          <span key={index} className="timer-dot" data-state={dot} />
        ))}
      </div>
      <div className="timer-buttons">
        <StartButton state={state} kind="pomodoro" />
        <button type="button" className="timer-button" data-action="skip" title={t('timer.skipHint')} onClick={() => timerAct({ type: 'skip' })}>
          <SkipForward size={14} />
          {t('timer.skip')}
        </button>
        <ResetButton state={state} kind="pomodoro" />
      </div>
      <p className="timer-today">
        {today.sessions === 0
          ? t('timer.todayNone')
          : t('timer.today', { count: String(today.sessions), minutes: String(today.minutes) })}
      </p>
      <button type="button" className="timer-prefs-toggle" aria-expanded={showPrefs} onClick={() => setShowPrefs(!showPrefs)}>
        {t('timer.prefs')}
      </button>
      {showPrefs && <PomodoroPrefsForm prefs={prefs} />}
    </section>
  )
}

const PREF_FIELDS: { key: keyof typeof PREF_LIMITS; label: MessageKey; unit: MessageKey }[] = [
  { key: 'focusMinutes', label: 'timer.phase.focus', unit: 'timer.minutesUnit' },
  { key: 'shortMinutes', label: 'timer.phase.short', unit: 'timer.minutesUnit' },
  { key: 'longMinutes', label: 'timer.phase.long', unit: 'timer.minutesUnit' },
  { key: 'longEvery', label: 'timer.longEvery', unit: 'timer.sessionsUnit' }
]

function PomodoroPrefsForm({ prefs }: { prefs: TimerPrefs }) {
  return (
    <div className="timer-prefs">
      {PREF_FIELDS.map(({ key, label, unit }) => (
        <label key={key} className="timer-pref">
          <span>{t(label)}</span>
          <NumberField
            value={prefs[key]}
            min={PREF_LIMITS[key].min}
            max={PREF_LIMITS[key].max}
            name={key}
            onChange={(value) => timerAct({ type: 'prefs', prefs: { [key]: value } })}
          />
          <span className="muted">{t(unit)}</span>
        </label>
      ))}
      <Check label={t('timer.autoStart')} checked={prefs.autoStart} onChange={(autoStart) => timerAct({ type: 'prefs', prefs: { autoStart } })} />
    </div>
  )
}

/** A number typed in, taken when it is left or Enter is pressed, and only if it is one. */
function NumberField({ value, min, max, name, onChange }: { value: number; min: number; max: number; name: string; onChange(value: number): void }) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const commit = (): void => {
    const number = Number(text)
    if (text.trim() !== '' && Number.isFinite(number)) {
      const clamped = Math.min(max, Math.max(min, Math.round(number)))
      if (clamped !== value) onChange(clamped)
      setText(String(clamped))
    } else setText(String(value))
  }
  return (
    <input
      type="number"
      className="timer-number"
      name={name}
      min={min}
      max={max}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit()
      }}
    />
  )
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange(checked: boolean): void }) {
  return (
    <label className="timer-check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  )
}
