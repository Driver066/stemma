import { Apple, ChevronDown, Earth, Moon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { dayOf, elapsed, isRunning, phaseLength, sessionsOn } from '../../../shared/timer'
import type { TimerState } from '../../../shared/timer'
import { forestTrees, squareLevel, squareWeeks, treeScale, weekDays, weekdayOf } from '../../../shared/timerGarden'
import type { TimerGarden as GardenChoice } from '../../../shared/settings'
import { t } from '../i18n'
import { useMotion } from '../motion'
import orchard from '../timer/orchard-tree.webp'
import sage from '../timer/orchard-sage.webp'

/**
 * The focus sessions finished, drawn under the pomodoro timer: a tree for
 * each session of today, with a sapling growing while one is under way; the
 * week as small groves, a day each; and the last weeks as squares, darker
 * for more minutes. With the squares chosen in the settings it shows them
 * alone. It can be folded away, and nothing in it ever withers: a session
 * given up is simply not there.
 */

type View = 'today' | 'week' | 'squares'

const VIEW_KEY = 'stemma.timer.gardenView'
const OPEN_KEY = 'stemma.timer.gardenOpen'

const WIDTH = 300
const HEIGHT = 112
const GROUND = 96
const TREE_HEIGHT = 60
/** How many weeks of squares are shown. */
const WEEKS = 20

function savedView(): View {
  const saved = localStorage.getItem(VIEW_KEY)
  return saved === 'week' || saved === 'squares' ? saved : 'today'
}

/** A tree at `x` on the ground at `ground`: a seed, a sprout, then a sapling that fills out as `growth` goes from 0 to 1. */
function Tree({ x, ground, scale, growth, variant, className, opacity }: { x: number; ground: number; scale: number; growth: number; variant: number; className?: string; opacity?: number }) {
  let shape: ReactNode
  if (growth < 0.12) {
    shape = <ellipse className="garden-seed" cx={x} cy={ground - 2 * scale} rx={4 * scale} ry={2.6 * scale} />
  } else if (growth < 0.38) {
    const q = (growth - 0.12) / 0.26
    const h = (4 + q * 14) * scale
    const l = (2 + q * 5) * scale
    shape = (
      <>
        <path className="garden-stem" d={`M${x} ${ground}V${ground - h}`} strokeWidth={1.6 * scale} />
        <ellipse className="garden-leaf-1" cx={x - l * 0.9} cy={ground - h} rx={l} ry={l * 0.5} transform={`rotate(-25 ${x - l * 0.9} ${ground - h})`} />
        <ellipse className="garden-leaf-0" cx={x + l * 0.9} cy={ground - h} rx={l} ry={l * 0.5} transform={`rotate(25 ${x + l * 0.9} ${ground - h})`} />
      </>
    )
  } else {
    const q = (growth - 0.38) / 0.62
    const height = (18 + q * (TREE_HEIGHT - 18)) * scale
    const width = height * 1.03
    shape = (
      <image
        href={variant === 0 ? orchard : sage}
        className={variant === 2 ? 'garden-tree-light' : undefined}
        x={x - width / 2}
        y={ground - height}
        width={width}
        height={height}
        preserveAspectRatio="xMidYMax meet"
      />
    )
  }
  return (
    <g className={className ? `garden-tree ${className}` : 'garden-tree'} opacity={opacity}>
      {shape}
    </g>
  )
}

/** A number from 0 to 1 that stays the same for the same seed: trees of a day differ, and look the same each time. */
function jitter(seed: number): number {
  const x = Math.sin(seed * 999.7) * 43758.5
  return x - Math.floor(x)
}

function daySeed(day: string): number {
  return Number(day.replace(/-/g, '')) % 997
}

function minutesOf(sessions: readonly number[]): number {
  return sessions.reduce((sum, each) => sum + each, 0)
}

/** What a day's tip says: the date, and its sessions and minutes. */
function dayTip(day: string, sessions: readonly number[]): string {
  return sessions.length === 0
    ? t('timer.garden.tipNone', { day })
    : t('timer.garden.tip', { day, count: String(sessions.length), minutes: String(minutesOf(sessions)) })
}

/** A small drop in the forest, independent of the pomodoro clock and its log. */
const FALL_HEIGHT = 1.8
const FALL_SECONDS = { earth: Math.sqrt(2 * FALL_HEIGHT / 9.8), moon: Math.sqrt(2 * FALL_HEIGHT / 1.62) }

function AppleDrop({ x, height, animate }: { x: number; height: number; animate: boolean }) {
  const [last, setLast] = useState<keyof typeof FALL_SECONDS | null>(null)
  const [falling, setFalling] = useState(false)
  const fruit = useRef<SVGSVGElement>(null)
  const next = last === 'earth' ? 'moon' : 'earth'
  const branch = height * 0.4
  const label = t((falling ? last : next) === 'earth' ? 'timer.garden.dropEarth' : 'timer.garden.dropMoon')
  const drop = async (): Promise<void> => {
    if (falling) return
    setLast(next)
    if (!animate || !fruit.current) return
    setFalling(true)
    // Keep the button (and its focus ring) on the branch. A fall from rest
    // follows t². The fruit fades in place when it lands.
    const duration = FALL_SECONDS[next] * 1000
    const landing = `translateY(max(4px, calc(${(branch / WIDTH) * 100}cqw - 45%)))`
    const fade = 200
    const fall = fruit.current.animate([
      { transform: 'translateY(0)', easing: 'cubic-bezier(0.333333, 0, 0.666667, 0.333333)' },
      { transform: landing, opacity: 1, offset: duration / (duration + fade) },
      { transform: landing, opacity: 0 }
    ], duration + fade)
    await fall.finished.catch(() => {}) // Also release the button if the animation was cancelled.
    setFalling(false)
  }
  return (
    <>
      {last === 'moon' && <Moon className="garden-moon" size={16} aria-hidden="true" />}
      <button
        type="button"
        className="garden-apple"
        aria-label={label}
        title={label}
        aria-disabled={falling}
        style={{
          left: `${((x + height * 0.24) / WIDTH) * 100}%`,
          top: `${((GROUND - branch) / HEIGHT) * 100}%`
        }}
        onClick={drop}
      >
        <Apple ref={fruit} aria-hidden="true" />
      </button>
      <span className="garden-result" role="status">
        {last && !falling && (
          <>
            {last === 'moon' ? <Moon size={13} aria-hidden="true" /> : <Earth size={13} aria-hidden="true" />}
            {t(last === 'moon' ? 'timer.garden.moon' : 'timer.garden.earth', { seconds: FALL_SECONDS[last].toFixed(2) })}
          </>
        )}
      </span>
    </>
  )
}

function TodayView({ state, now, today, fresh }: { state: TimerState; now: number; today: string; fresh: number | null }) {
  const motion = useMotion()
  const sessions = sessionsOn(state, today)
  const { pomodoro, prefs } = state
  // The session under way grows as a sapling after the trees.
  const growing = pomodoro.phase === 'focus' && (isRunning(pomodoro.run) || pomodoro.run.banked > 0)
  const growth = growing ? Math.min(1, elapsed(pomodoro.run, now) / phaseLength(prefs, 'focus')) : 0
  const seed = daySeed(today)
  const trees = forestTrees(growing ? [...sessions, prefs.focusMinutes] : sessions, WIDTH)
  const front = trees.find((tree) => tree.lift === 0)
  return (
    <div className="garden-scene">
      <svg className="timer-garden-picture" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={t('timer.garden.view.today')}>
        <path className="garden-grass" d={`M8 ${GROUND + 1}Q75 ${GROUND - 3} 150 ${GROUND}T292 ${GROUND}`} />
        {trees.map(({ x, lift, height, opacity }, index) => (
          <Tree
            key={index}
            x={x}
            ground={GROUND - lift}
            scale={height / TREE_HEIGHT}
            growth={index === sessions.length ? growth : 1}
            variant={Math.floor(jitter(seed * 3 + index) * 3)}
            opacity={opacity}
            className={index === sessions.length ? 'garden-sapling' : index === fresh ? 'garden-new' : undefined}
          />
        ))}
        {trees.length === 0 && (
          <text className="garden-empty" x={WIDTH / 2} y={GROUND - 30} textAnchor="middle">
            {t('timer.garden.empty')}
          </text>
        )}
        {trees.length > 0 && motion !== 'off' && (
          <g className="garden-fireflies" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <circle
                key={i}
                cx={8 + i * 24 + jitter(seed + i) * 16}
                cy={10 + jitter(seed - i) * (i % 2 === 0 ? 28 : 72)}
                r={0.85 + jitter(seed + i) * 0.7}
                style={{ animationDelay: `-${i * 0.71}s` }}
              />
            ))}
          </g>
        )}
      </svg>
      {front && pomodoro.phase === 'long' && motion !== 'off' && (
        <AppleDrop key={`${today}-${sessions.length}-${motion}`} x={front.x} height={front.height} animate={motion === 'full'} />
      )}
    </div>
  )
}

function WeekView({ state, today }: { state: TimerState; today: string }) {
  const days = weekDays(today)
  const column = WIDTH / 7
  return (
    <>
      <rect className="garden-ground" x={0} y={GROUND - 6} width={WIDTH} height={HEIGHT - GROUND + 6} />
      {days.map((day, index) => {
        const sessions = sessionsOn(state, day)
        const shown = Math.min(sessions.length, 12)
        const centre = column * index + column / 2
        const seed = daySeed(day)
        return (
          <g key={day} className="garden-day" data-day={day} data-sessions={sessions.length}>
            <title>{dayTip(day, sessions)}</title>
            <rect className="garden-day-hit" x={column * index} y={0} width={column} height={HEIGHT} />
            {Array.from({ length: shown }, (_, k) => {
              const row = Math.floor(k / 3)
              const col = k % 3
              return (
                <Tree
                  key={k}
                  x={centre - 11 + col * 11 + (row % 2) * 5}
                  ground={GROUND - 4 - row * 13}
                  scale={0.32 * treeScale(sessions[k])}
                  growth={1}
                  variant={Math.floor(jitter(seed + k) * 3)}
                />
              )
            }).reverse()}
            {sessions.length > shown && (
              <text className="garden-more" x={centre} y={GROUND - 4 - 4 * 13 - 6} textAnchor="middle">
                +{sessions.length - shown}
              </text>
            )}
            <text className="garden-label" x={centre} y={HEIGHT - 3} textAnchor="middle" data-today={day === today || undefined}>
              {day === today ? t('timer.garden.today') : t(`timer.garden.weekday${weekdayOf(day)}` as 'timer.garden.weekday0')}
            </text>
          </g>
        )
      })}
    </>
  )
}

function SquaresView({ state, today }: { state: TimerState; today: string }) {
  const weeks = squareWeeks(today, WEEKS)
  const cell = 11
  const gap = 3
  const left = (WIDTH - WEEKS * (cell + gap) + gap) / 2
  const top = (HEIGHT - 7 * (cell + gap) + gap) / 2
  return (
    <>
      {weeks.map((week, x) =>
        week.map((day, y) => {
          if (day === null) return null
          const sessions = sessionsOn(state, day)
          return (
            <rect
              key={day}
              className="garden-square"
              data-level={squareLevel(minutesOf(sessions))}
              data-today={day === today || undefined}
              x={left + x * (cell + gap)}
              y={top + y * (cell + gap)}
              width={cell}
              height={cell}
              rx={2.5}
            >
              <title>{dayTip(day, sessions)}</title>
            </rect>
          )
        })
      )}
    </>
  )
}

export function TimerGarden({ state, now, choice }: { state: TimerState; now: number; choice: Exclude<GardenChoice, 'off'> }) {
  const [view, setView] = useState<View>(savedView)
  const [open, setOpen] = useState(() => localStorage.getItem(OPEN_KEY) !== 'false')
  const today = dayOf(now)
  const count = sessionsOn(state, today).length
  // The tree of a session that ends while the garden shows grows in: the newest, once.
  const [fresh, setFresh] = useState<number | null>(null)
  const seen = useRef({ today, count })
  useEffect(() => {
    const before = seen.current
    seen.current = { today, count }
    if (before.today !== today || count <= before.count) return
    setFresh(count - 1)
    const timer = setTimeout(() => setFresh(null), 1200)
    return () => clearTimeout(timer)
  }, [today, count])

  const shown: View = choice === 'squares' ? 'squares' : view
  const choose = (next: View): void => {
    setView(next)
    localStorage.setItem(VIEW_KEY, next)
  }
  const toggle = (): void => {
    setOpen(!open)
    localStorage.setItem(OPEN_KEY, String(!open))
  }
  const views: View[] = ['today', 'week', 'squares']
  return (
    <div className="timer-garden" data-view={shown} data-open={open || undefined}>
      <div className="timer-garden-head">
        <button type="button" className="timer-garden-fold" aria-expanded={open} onClick={toggle} title={t(open ? 'timer.garden.fold' : 'timer.garden.unfold')}>
          <ChevronDown size={13} />
          <span>{t(choice === 'squares' ? 'timer.garden.squaresTitle' : 'timer.garden.title')}</span>
        </button>
        {open && choice === 'forest' && (
          <div className="timer-garden-views" role="tablist" aria-label={t('timer.garden.title')}>
            {views.map((each) => (
              <button key={each} type="button" role="tab" aria-selected={shown === each} data-view={each} onClick={() => choose(each)}>
                {t(`timer.garden.view.${each}`)}
              </button>
            ))}
          </div>
        )}
      </div>
      {open && shown === 'today' && <TodayView state={state} now={now} today={today} fresh={fresh} />}
      {open && shown !== 'today' && (
        <svg className="timer-garden-picture" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={t(`timer.garden.view.${shown}`)}>
          {shown === 'week' && <WeekView state={state} today={today} />}
          {shown === 'squares' && <SquaresView state={state} today={today} />}
        </svg>
      )}
    </div>
  )
}
