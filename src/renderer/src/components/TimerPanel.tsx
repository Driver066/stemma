import { Bell, BellOff, Brain, Flag, Hourglass, Minus, Pause, Play, Plus, RotateCcw, SkipForward, Timer, Volume2, VolumeX } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import {
  COUNTDOWN_PRESETS,
  countdownLeft,
  describeDuration,
  elapsed,
  formatClock,
  formatDuration,
  isActive,
  isRunning,
  parseDuration,
  phaseLength,
  pomodoroLeft,
  POMODORO_PHASES,
  parseRingMinutes,
  PREF_LIMITS,
  RING_PRESETS,
  ringFraction,
  sessionsToday,
  stepValue,
  stopwatchClock,
  TIMER_KINDS
} from '../../../shared/timer'
import type { PomodoroPhase, TimerKind, TimerPrefs, TimerState } from '../../../shared/timer'
import { recordEvent } from '../exercises/facts'
import { createChannel } from '../events'
import { PanelHeader } from '../panels/PanelHeader'
import { t, useLocale } from '../i18n'
import type { MessageKey } from '../../../shared/i18n'
import { timerAct, useNow, useTimerState } from '../timer/store'
import { RingParticles } from '../timer/RingParticles'
import { useMotion } from '../motion'
import { useSettings } from '../settings'
import { TimerGarden } from './TimerGarden'
import { TimerTaskPicker } from './TaskTime'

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

const KIND_ICONS: Record<TimerKind, LucideIcon> = { stopwatch: Timer, countdown: Hourglass, pomodoro: Brain }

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

  const { sound, notify } = state.prefs
  return (
    // Takes the focus when clicked anywhere, for the keys.
    <div className="timer-panel" tabIndex={-1} onKeyDown={onKeyDown}>
      <PanelHeader title={t('timer.title')} help={[t('timer.help'), t('timer.keysHint'), t('timer.lengthHint')].join('\n')} />
      <div className="timer-kinds" role="tablist" aria-label={t('timer.title')}>
        {TIMER_KINDS.map((each) => {
          const Icon = KIND_ICONS[each]
          return (
            <button key={each} type="button" role="tab" className="timer-kind" aria-selected={kind === each} data-kind={each} onClick={() => choose(each)}>
              <Icon size={17} />
              <span>{t(KIND_LABELS[each])}</span>
              {kind !== each && isRunning(runOf(state, each)) && <span className="timer-running-dot" aria-label={t('timer.running')} />}
            </button>
          )
        })}
      </div>
      <TimerTaskPicker state={state} kind={kind} />
      {kind === 'stopwatch' && <Stopwatch state={state} active={active} />}
      {kind === 'countdown' && <Countdown state={state} active={active} />}
      {kind === 'pomodoro' && <Pomodoro state={state} active={active} />}
      <div className="timer-footer">
        <ChipToggle
          on={sound}
          label={t('timer.soundShort')}
          hint={t('timer.sound')}
          onIcon={<Volume2 size={13} />}
          offIcon={<VolumeX size={13} />}
          onChange={(next) => timerAct({ type: 'prefs', prefs: { sound: next } })}
        />
        <ChipToggle
          on={notify}
          label={t('timer.notifyShort')}
          hint={t('timer.notify')}
          onIcon={<Bell size={13} />}
          offIcon={<BellOff size={13} />}
          onChange={(next) => timerAct({ type: 'prefs', prefs: { notify: next } })}
        />
      </div>
    </div>
  )
}

/** A small chip that turns something on and off; its tooltip says what, and whether it is on. */
function ChipToggle({ on, label, hint, onIcon, offIcon, onChange }: { on: boolean; label: string; hint: string; onIcon: ReactNode; offIcon: ReactNode; onChange(on: boolean): void }) {
  return (
    <button type="button" className="timer-chip" aria-pressed={on} title={`${hint}${t(on ? 'timer.toggleOn' : 'timer.toggleOff')}`} onClick={() => onChange(!on)}>
      {on ? onIcon : offIcon}
      <span>{label}</span>
    </button>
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

/** The big round button that starts and pauses. */
function StartButton({ state, kind }: { state: TimerState; kind: TimerKind }) {
  const running = isRunning(runOf(state, kind))
  const resumes = !running && runOf(state, kind).banked > 0 && !(kind === 'countdown' && state.countdown.endedAt !== null)
  const label = t(running ? 'timer.pause' : resumes ? 'timer.resume' : 'timer.start')
  return (
    <button type="button" className="timer-round timer-main" data-action={running ? 'pause' : 'start'} aria-label={label} title={label} onClick={() => toggle(state, kind)}>
      {running ? <Pause size={20} fill="currentColor" strokeWidth={0} /> : <Play size={20} fill="currentColor" strokeWidth={0} className="timer-play" />}
    </button>
  )
}

/** A smaller round button beside the start button. */
function SideButton({ label, hint, action, disabled, onClick, children }: { label: string; hint?: string; action: string; disabled?: boolean; onClick(): void; children: ReactNode }) {
  return (
    <button type="button" className="timer-round timer-side" data-action={action} aria-label={label} title={hint ?? label} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  )
}

function ResetButton({ state, kind }: { state: TimerState; kind: TimerKind }) {
  const fresh = kind === 'pomodoro' ? !isActive(state, kind) && state.pomodoro.phase === 'focus' && state.pomodoro.round === 0 : !isActive(state, kind)
  return (
    <SideButton label={t('timer.reset')} action="reset" disabled={fresh} onClick={() => timerAct({ type: 'reset', timer: kind })}>
      <RotateCcw size={16} />
    </SideButton>
  )
}

/**
 * A ring around the clock: it empties as the time runs out, or goes round as
 * the stopwatch runs, once in the time set. While it runs in a panel in
 * front, specks drift off its end, unless the motion setting says not to.
 */
function Ring({ fraction, phase, running, active, children }: { fraction: number; phase?: string; running?: boolean; active?: boolean; children: ReactNode }) {
  const radius = 54
  const length = 2 * Math.PI * radius
  const motion = useMotion()
  const fill = useRef<SVGCircleElement>(null)
  const colorFrom = useCallback(() => fill.current, [])
  const clamped = Math.min(1, Math.max(0, fraction))
  return (
    <div className="timer-ring" data-phase={phase}>
      {running && active && motion === 'full' && <RingParticles fraction={clamped} colorFrom={colorFrom} />}
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="timer-ring-track" cx="60" cy="60" r={radius} />
        <circle
          ref={fill}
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

function Stopwatch({ state, active }: { state: TimerState; active: boolean }) {
  const { run, laps } = state.stopwatch
  const { ringMinutes, tenths } = state.prefs
  const running = isRunning(run)
  const [showPrefs, setShowPrefs] = useState(false)
  // Without tenths a few ticks a second still turn the seconds over on time.
  const now = useNow(running, active ? (tenths ? 100 : 250) : 1000)
  const time = elapsed(run, now)
  const splits = laps.map((at, index) => at - (index > 0 ? laps[index - 1] : 0))
  // With three laps or more, the fastest and the slowest are marked.
  const marked = splits.length >= 3
  const fastest = marked ? Math.min(...splits) : null
  const slowest = marked ? Math.max(...splits) : null
  const rows = [...laps, ...(running || run.banked > 0 ? [time] : [])]
    .map((at, index, all) => ({ index, at, split: at - (index > 0 ? all[index - 1] : 0), current: index === laps.length }))
    .reverse()
  return (
    <section className="timer-page" data-kind="stopwatch">
      <Ring fraction={ringFraction(time, ringMinutes)} running={running} active={active}>
        <div className="timer-clock" role="timer" aria-live="off" data-state={running ? 'running' : 'stopped'}>
          {stopwatchClock(time, tenths)}
        </div>
        {laps.length > 0 && <div className="timer-under">{t('timer.lapCount', { count: String(laps.length) })}</div>}
      </Ring>
      <div className="timer-controls">
        <ResetButton state={state} kind="stopwatch" />
        <StartButton state={state} kind="stopwatch" />
        <SideButton
          label={t('timer.lap')}
          action="lap"
          disabled={!running}
          onClick={() => {
            timerAct({ type: 'lap' })
            recordEvent('timer:lap')
          }}
        >
          <Flag size={16} />
        </SideButton>
      </div>
      {laps.length > 0 && (
        <ol className="timer-laps" aria-label={t('timer.laps')}>
          {rows.map((row) => (
            <li
              key={row.index}
              data-current={row.current || undefined}
              data-mark={!row.current && row.split === fastest ? 'fastest' : !row.current && row.split === slowest ? 'slowest' : undefined}
            >
              <span className="timer-lap-name">{t('timer.lapName', { count: String(row.index + 1) })}</span>
              <span className="timer-lap-split">{stopwatchClock(row.split, tenths)}</span>
              <span className="timer-lap-total">{stopwatchClock(row.at, tenths)}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="timer-prefs-card" data-open={showPrefs || undefined}>
        <button type="button" className="timer-prefs-toggle" aria-expanded={showPrefs} onClick={() => setShowPrefs(!showPrefs)}>
          <span>{t('timer.stopwatchPrefs')}</span>
          <span className="timer-prefs-summary">
            {showPrefs ? '' : [t('timer.ringSummary', { length: describeDuration(ringMinutes * 60_000, t) }), ...(tenths ? [t('timer.tenthsShort')] : [])].join(' · ')}
          </span>
        </button>
        {showPrefs && <StopwatchPrefsForm ringMinutes={ringMinutes} tenths={tenths} />}
      </div>
    </section>
  )
}

/** How fast the stopwatch's ring goes round, and whether its clock shows tenths. */
function StopwatchPrefsForm({ ringMinutes, tenths }: { ringMinutes: number; tenths: boolean }) {
  const custom = !RING_PRESETS.includes(ringMinutes)
  const [typing, setTyping] = useState(false)
  const set = (minutes: number): void => timerAct({ type: 'prefs', prefs: { ringMinutes: minutes } })
  return (
    <div className="timer-prefs">
      <div className="timer-pref timer-pref-block" data-pref="ringMinutes">
        <span className="timer-pref-label">{t('timer.ringLength')}</span>
        <div className="timer-presets timer-ring-presets" role="group" aria-label={t('timer.ringLength')}>
          {RING_PRESETS.map((minutes) => (
            <button
              key={minutes}
              type="button"
              className="timer-preset"
              aria-pressed={!typing && ringMinutes === minutes}
              onClick={() => {
                setTyping(false)
                set(minutes)
              }}
            >
              {minutes >= 60 && minutes % 60 === 0 ? t('timer.hoursShort', { count: String(minutes / 60) }) : t('timer.minutesShort', { count: String(minutes) })}
            </button>
          ))}
          <button type="button" className="timer-preset timer-preset-custom" aria-pressed={typing || custom} onClick={() => setTyping(true)}>
            {custom && !typing ? describeDuration(ringMinutes * 60_000, t) : t('timer.ringCustom')}
          </button>
        </div>
        {typing && <RingField minutes={ringMinutes} onDone={() => setTyping(false)} />}
      </div>
      <label className="timer-pref timer-switch-row">
        <span className="timer-pref-label">{t('timer.showTenths')}</span>
        <input
          type="checkbox"
          role="switch"
          className="timer-switch"
          checked={tenths}
          onChange={(event) => timerAct({ type: 'prefs', prefs: { tenths: event.target.checked } })}
        />
      </label>
    </div>
  )
}

/** A field for a time of one turn of the ring that is not one of the presets: Return or leaving it sets it, Escape does not. */
function RingField({ minutes, onDone }: { minutes: number; onDone(): void }) {
  const [text, setText] = useState(() => (RING_PRESETS.includes(minutes) ? '' : formatDuration(minutes * 60_000)))
  const [invalid, setInvalid] = useState(false)
  const finished = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])
  /** Sets the time typed and closes the field; stays open, marked, if it is not a time. Nothing typed closes it as it was. */
  const apply = (): void => {
    if (text.trim() !== '') {
      const next = parseRingMinutes(text)
      if (next === null) {
        setInvalid(true)
        return
      }
      timerAct({ type: 'prefs', prefs: { ringMinutes: next } })
    }
    finished.current = true
    onDone()
  }
  return (
    <>
      <input
        ref={input}
        className="timer-ring-field"
        value={text}
        placeholder={t('timer.ringPlaceholder')}
        spellCheck={false}
        aria-label={t('timer.ringCustomLabel')}
        aria-invalid={invalid || undefined}
        onChange={(event) => {
          setText(event.target.value)
          setInvalid(false)
        }}
        onBlur={() => {
          if (finished.current) return
          // Left with something that is not a time, it closes as it was.
          if (text.trim() === '' || parseRingMinutes(text) !== null) apply()
          else {
            finished.current = true
            onDone()
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            apply()
          } else if (event.key === 'Escape') {
            event.preventDefault()
            finished.current = true
            onDone()
          }
        }}
      />
      {invalid && <div className="timer-ring-error" role="alert">{t('timer.ringInvalid')}</div>}
    </>
  )
}

function Countdown({ state, active }: { state: TimerState; active: boolean }) {
  const { countdown } = state
  const running = isRunning(countdown.run)
  const now = useNow(running, active ? 200 : 1000)
  const left = countdownLeft(state, now)
  const ended = countdown.endedAt !== null
  const [typing, setTyping] = useState(false)
  return (
    <section className="timer-page" data-kind="countdown" data-ended={ended || undefined}>
      <Ring fraction={countdown.duration > 0 ? left / countdown.duration : 0} running={running} active={active}>
        {typing ? (
          <LengthField
            duration={countdown.duration}
            onDone={(start) => {
              setTyping(false)
              if (start) {
                timerAct({ type: 'start', timer: 'countdown' })
                recordEvent('timer:countdown')
              }
            }}
          />
        ) : (
          <button
            type="button"
            className="timer-clock timer-clock-button"
            role="timer"
            aria-live="off"
            data-state={ended ? 'ended' : running ? 'running' : 'stopped'}
            disabled={running}
            title={running ? undefined : t('timer.typeHint')}
            onClick={() => setTyping(true)}
          >
            {formatClock(left)}
          </button>
        )}
        <div className="timer-under">{ended ? t('timer.timeUp') : typing ? t('timer.lengthPlaceholder') : t('timer.of', { duration: formatClock(countdown.duration) })}</div>
      </Ring>
      <div className="timer-controls">
        <ResetButton state={state} kind="countdown" />
        <StartButton state={state} kind="countdown" />
        <SideButton label={t('timer.addMinute')} hint={ended ? t('timer.snoozeHint') : undefined} action="add-minute" onClick={() => timerAct({ type: 'add-time', ms: 60_000 })}>
          <span className="timer-plus-one">+1</span>
        </SideButton>
      </div>
      <div className="timer-presets" role="group" aria-label={t('timer.presets')}>
        {COUNTDOWN_PRESETS.map((minutes) => (
          <button
            key={minutes}
            type="button"
            className="timer-preset"
            aria-pressed={countdown.duration === minutes * 60_000}
            disabled={running}
            onClick={() => timerAct({ type: 'set-duration', ms: minutes * 60_000 })}
          >
            {minutes >= 60 && minutes % 60 === 0 ? t('timer.hoursShort', { count: String(minutes / 60) }) : t('timer.minutesShort', { count: String(minutes) })}
          </button>
        ))}
      </div>
    </section>
  )
}

/**
 * The clock of the countdown, made a field to type a length in. Return sets
 * the length, if it was changed, and starts; Escape leaves it as it was;
 * leaving the field sets the length only if something was typed.
 */
function LengthField({ duration, onDone }: { duration: number; onDone(start: boolean): void }) {
  const [text, setText] = useState(() => formatDuration(duration))
  const [invalid, setInvalid] = useState(false)
  const edited = useRef(false)
  const finished = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])

  /** Sets the length typed; false if it is not one. */
  const apply = (): boolean => {
    const ms = parseDuration(text)
    if (ms === null) {
      setInvalid(true)
      return false
    }
    timerAct({ type: 'set-duration', ms })
    return true
  }
  const finish = (start: boolean): void => {
    finished.current = true
    onDone(start)
  }
  return (
    <>
      <input
        ref={input}
        className="timer-clock timer-length"
        value={text}
        spellCheck={false}
        aria-label={t('timer.length')}
        aria-invalid={invalid || undefined}
        onChange={(event) => {
          setText(event.target.value)
          setInvalid(false)
          edited.current = true
        }}
        onBlur={() => {
          if (finished.current) return
          if (edited.current) apply()
          finish(false)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            // Unchanged, it starts or resumes the countdown as it is.
            if (!edited.current || apply()) finish(true)
          } else if (event.key === 'Escape') {
            event.preventDefault()
            finish(false)
          }
        }}
      />
      {invalid && <div className="timer-error" role="alert">{t('timer.lengthInvalid')}</div>}
    </>
  )
}

function Pomodoro({ state, active }: { state: TimerState; active: boolean }) {
  const { pomodoro, prefs } = state
  const running = isRunning(pomodoro.run)
  const now = useNow(running, active ? 200 : 1000)
  const left = pomodoroLeft(state, now)
  const length = phaseLength(prefs, pomodoro.phase)
  const today = sessionsToday(state, now)
  const garden = useSettings().timerGarden
  const [showPrefs, setShowPrefs] = useState(false)
  // The sessions of this round of focus, up to the long break: done ones filled, the one under way half.
  const inRound = pomodoro.round % prefs.longEvery
  const dots = Array.from({ length: prefs.longEvery }, (_, index) =>
    index < inRound || (pomodoro.phase === 'long' && pomodoro.round > 0) ? 'done' : index === inRound && pomodoro.phase === 'focus' ? 'current' : 'todo'
  )
  return (
    <section className="timer-page" data-kind="pomodoro" data-phase={pomodoro.phase}>
      <div className="timer-phases" role="radiogroup" aria-label={t('timer.phase')}>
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
      <Ring fraction={length > 0 ? left / length : 0} phase={pomodoro.phase} running={running} active={active}>
        <div className="timer-clock" role="timer" aria-live="off" data-state={running ? 'running' : 'stopped'}>
          {formatClock(left)}
        </div>
        <div className="timer-dots" title={t('timer.roundHint', { count: String(prefs.longEvery) })}>
          {dots.map((dot, index) => (
            <span key={index} className="timer-dot" data-state={dot} />
          ))}
        </div>
      </Ring>
      <div className="timer-controls">
        <ResetButton state={state} kind="pomodoro" />
        <StartButton state={state} kind="pomodoro" />
        <SideButton label={t('timer.skipLabel')} hint={t('timer.skipHint')} action="skip" onClick={() => timerAct({ type: 'skip' })}>
          <SkipForward size={16} />
        </SideButton>
      </div>
      {garden !== 'off' && <TimerGarden state={state} now={now} choice={garden} />}
      <div className="timer-today" data-none={today.sessions === 0 || undefined}>
        {today.sessions === 0 ? (
          t('timer.todayNone')
        ) : (
          <>
            <span className="timer-today-label">{t('timer.todayLabel')}</span>
            <span className="timer-today-value">{t('timer.todaySessions', { count: String(today.sessions) })}</span>
            <span className="timer-today-value">{t('timer.todayMinutes', { minutes: String(today.minutes) })}</span>
          </>
        )}
      </div>
      <div className="timer-prefs-card" data-open={showPrefs || undefined}>
        <button type="button" className="timer-prefs-toggle" aria-expanded={showPrefs} onClick={() => setShowPrefs(!showPrefs)}>
          <span>{t('timer.prefs')}</span>
          <span className="timer-prefs-summary">
            {showPrefs ? '' : t('timer.prefsSummary', { focus: String(prefs.focusMinutes), short: String(prefs.shortMinutes), long: String(prefs.longMinutes) })}
          </span>
        </button>
        {showPrefs && <PomodoroPrefsForm prefs={prefs} />}
      </div>
    </section>
  )
}

const PREF_FIELDS: { key: keyof typeof PREF_LIMITS; label: MessageKey; unit: MessageKey; step: number }[] = [
  { key: 'focusMinutes', label: 'timer.phase.focus', unit: 'timer.minutesUnit', step: 5 },
  { key: 'shortMinutes', label: 'timer.phase.short', unit: 'timer.minutesUnit', step: 1 },
  { key: 'longMinutes', label: 'timer.phase.long', unit: 'timer.minutesUnit', step: 5 },
  { key: 'longEvery', label: 'timer.longEvery', unit: 'timer.sessionsUnit', step: 1 }
]

function PomodoroPrefsForm({ prefs }: { prefs: TimerPrefs }) {
  return (
    <div className="timer-prefs">
      {PREF_FIELDS.map(({ key, label, unit, step }) => {
        const { min, max } = PREF_LIMITS[key]
        const value = prefs[key]
        const set = (direction: 1 | -1): void => timerAct({ type: 'prefs', prefs: { [key]: stepValue(value, direction, step, min, max) } })
        return (
          <div key={key} className="timer-pref" data-pref={key}>
            <span className="timer-pref-label">{t(label)}</span>
            <div className="timer-stepper">
              <button type="button" aria-label={t('timer.less', { name: t(label) })} disabled={value <= min} onClick={() => set(-1)}>
                <Minus size={13} />
              </button>
              <span className="timer-stepper-value" data-value={value}>
                {value}
                <small>{t(unit)}</small>
              </span>
              <button type="button" aria-label={t('timer.more', { name: t(label) })} disabled={value >= max} onClick={() => set(1)}>
                <Plus size={13} />
              </button>
            </div>
          </div>
        )
      })}
      <label className="timer-pref timer-switch-row">
        <span className="timer-pref-label">{t('timer.autoStart')}</span>
        <input
          type="checkbox"
          role="switch"
          className="timer-switch"
          checked={prefs.autoStart}
          onChange={(event) => timerAct({ type: 'prefs', prefs: { autoStart: event.target.checked } })}
        />
      </label>
    </div>
  )
}
