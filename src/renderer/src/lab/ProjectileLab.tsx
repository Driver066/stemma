import { useState } from 'react'
import type { PointerEvent } from 'react'
import { Pause, Play, SkipBack } from 'lucide-react'
import { basketRadius, projectile, projectileFlight } from '../../../shared/lab/projectile'
import type { Projectile } from '../../../shared/lab/projectile'
import { fixedReading as fmt } from '../../../shared/lab/readings'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'
import { useLabClock } from './useLabClock'
import './projectile.css'

const blue = 'var(--icon-blue)', orange = 'var(--icon-orange)', teal = 'var(--icon-teal)'
const scale = 23, vectorScale = 11.5
const X = (x: number) => 52 + scale * x
const Y = (y: number) => 258 - scale * y
type Flight = ReturnType<typeof projectileFlight>

/** Motion in each coordinate is at most quadratic. Use the initial tangent
 * for the control point so the curve remains exact even at the apex. */
function Components({ s, m, time }: { s: Projectile; m: Flight; time: number }) {
  const now = m.at(time), initial = m.at(0)
  const span = s.predict ? Math.max(0.5, Math.ceil(2 * m.duration) / 2) : 2.5
  const x = (seconds: number) => 28 + 167 * seconds / span
  return <svg viewBox="0 0 211 296">
    {(['x', 'y'] as const).map(axis => {
      const horizontal = axis === 'x'
      const max = horizontal ? 15 : Math.ceil(s.height + 6)
      const y = (meters: number) => 119 - 84 * meters / max
      function curve(seconds: number) {
        const component = horizontal ? initial.vx : initial.vy
        const control = initial[axis] + component * seconds / 2
        return `M28 ${y(initial[axis])}Q${x(seconds / 2)} ${y(control)} ${x(seconds)} ${y(m.at(seconds)[axis])}`
      }
      return <g key={axis} transform={`translate(0 ${horizontal ? 0 : 148})`} fontSize="12" fill="var(--text-muted)">
        <text x="6" y="19" fill="currentColor">{axis} = {fmt(now[axis])} m</text>
        <text x="195" y="19" textAnchor="end" fill={blue}>{horizontal ? 'vₓ' : 'vᵧ'} = {(horizontal ? now.vx : now.vy).toFixed(2)} m/s</text>
        <path d="M28 35H195V119M28 77H195M111.5 35V119" fill="none" stroke="var(--border-strong)" strokeDasharray="2 4" />
        <path d="M28 35V119H195" stroke="var(--text-faint)" fill="none" />
        <text x="21" y="40" textAnchor="end">{max}</text>
        <text x="21" y="132" textAnchor="end">0</text>
        <text x="195" y="136" textAnchor="end">{span} s</text>
        <g fill="none" strokeWidth="2.2" stroke={blue}>
          {s.predict && <path d={curve(m.duration)} strokeDasharray="4 3" opacity=".65" />}
          <path d={curve(time)} />
          {s.compare && !horizontal && <path stroke={orange} strokeDasharray="3 4"
            d={`M28 ${y(s.height)}Q${x(Math.min(m.drop, time) / 2)} ${y(s.height)} ${x(Math.min(m.drop, time))} ${y(now.dropY)}`} />}
        </g>
        <path d={`M${x(time)} 35V119`} stroke="var(--text-faint)" />
        <circle cx={x(time)} cy={y(now[axis])} r="4.5" fill={blue} />
        {s.compare && !horizontal && <circle cx={x(Math.min(time, m.drop))} cy={y(now.dropY)} r="6" fill="none" stroke={orange} strokeWidth="2" />}
      </g>
    })}
  </svg>
}

export function ProjectileLab({ setup, change, record, full }: Bench<Projectile>) {
  const [preview, setPreview] = useState<Projectile | null>(null)
  const [rate, setRate] = useState(1)
  const trial = projectileFlight(setup)
  const s = preview ?? setup
  const m = preview ? projectileFlight(preview) : trial
  const clock = useLabClock(setup.time, trial.duration, rate)
  const initial = m.at(0), now = m.at(preview ? 0 : clock.time)
  const { time } = now
  const landed = time >= m.duration
  const show = s.predict || landed
  const outcome = m.hit ? teal : 'var(--danger)'
  const arrow = s.speed * vectorScale
  const radius = basketRadius * scale

  function update(patch: Partial<Projectile>) {
    clock.seek(0)
    change({ ...setup, ...patch, time: 0 })
  }
  function move(e: PointerEvent<SVGGElement>, key: 'height' | 'velocity' | 'target') {
    const svg = e.currentTarget.ownerSVGElement!
    const start = position(svg, e)
    const snap = (x: number, min: number, max: number) => Number(clamp(x, min, max).toFixed(2))
    let next = s
    drag(e, event => {
      const p = position(svg, event)
      const dx = p.x - start.x, dy = start.y - p.y
      const vx = Math.max(0, initial.vx + dx / vectorScale)
      const vy = Math.max(0, initial.vy + dy / vectorScale)
      const patch = key === 'height' ? { height: snap(s.height + dy / scale, 0, 5) }
        : key === 'target' ? { target: snap(s.target + dx / scale, 0, 15) }
          : { angle: snap(Math.atan2(vy, vx) * 180 / Math.PI, 0, 90), speed: snap(Math.hypot(vx, vy), 1, 10) }
      next = { ...s, ...patch, time: 0 }
      clock.pause()
      setPreview(next)
    }, cancel => {
      setPreview(null)
      if (!cancel && next !== s) update(next)
    })
  }

  function path(seconds: number) {
    const p = m.at(seconds)
    return `M52 ${Y(s.height)} Q${X(p.x / 2)} ${Y(s.height + initial.vy * seconds / 2)} ${X(p.x)} ${Y(p.y)}`
  }

  return <>
    <div className="lab-row lab-projectile-options">
      <button onClick={() => update({ ...projectile, predict: s.predict })}>{t('lab.projectile.horizontal')}</button>
      <button onClick={() => update({ height: 0, speed: 8, angle: 30, compare: false })}>{t('lab.projectile.level')}</button>
      <button onClick={() => update({ angle: Number((90 - s.angle).toFixed(5)) })}>{t('lab.projectile.complement')}</button>
      <div className="lab-spacer" />
      {(['compare', 'predict'] as const).map(key => <label key={key}>
        <input type="checkbox" checked={s[key]} onChange={() => change({ ...setup, [key]: !s[key], time })} />
        {t(`lab.projectile.${key}`)}
      </label>)}
    </div>
    <div className="lab-board lab-projectile-board">
      <svg viewBox="0 0 425 296">
        <g fontSize="12" fill="var(--text-muted)">
          {[0, 3, 6, 9, 12, 15].map(x => <g key={x}>
            <path d={`M${X(x)} 21V258`} stroke="var(--border)" strokeDasharray="3 4" />
            <text x={X(x)} y="291" textAnchor="middle">{x}{x === 15 && ' m'}</text>
          </g>)}
          {[0, 2, 4, 6, 8, 10].map(y => <g key={y}>
            <path d={`M52 ${Y(y)}H407`} stroke="var(--border)" strokeDasharray="3 4" />
            <text x="18" y={Y(y) + 4} textAnchor="end">{y}</text>
          </g>)}
          <text x="11" y="14" textAnchor="middle">m</text>
        </g>
        <path d="M24 258H413" stroke="var(--border-strong)" strokeWidth="3" />
        <path d="M34 143V258" stroke="var(--border-strong)" strokeWidth="6" strokeLinecap="round" />
        <path d={`M34 ${Y(s.height) + 8}H61`} stroke="var(--text-muted)" strokeWidth="4" />
        <g className="lab-grab lab-projectile-launcher" aria-label={t('lab.projectile.launcher')}
          transform={`translate(34 ${Y(s.height)})`} onPointerDown={e => move(e, 'height')}>
          <rect x="-10" y="-15" width="20" height="30" rx="6" fill="var(--text-muted)" />
          <path d="M-5 -3l5 -6 5 6M-5 3l5 6 5 -6" stroke="var(--surface)" strokeWidth="2" fill="none" />
        </g>
        <g stroke={blue} fill="none" strokeWidth="2.5">
          {s.predict && <path d={path(m.duration)} strokeDasharray="5 5" opacity=".7" />}
          <path d={path(time)} />
        </g>
        {s.predict && <circle cx={X(m.range)} cy="258" r="5" stroke={blue} strokeWidth="2" fill="var(--lab-paper)" />}
        <g className="lab-grab lab-projectile-basket" aria-label={t('lab.projectile.target')}
          transform={`translate(${X(s.target)} 258)`} onPointerDown={e => move(e, 'target')} fill={landed ? outcome : teal}>
          <rect x="-18" y="-4" width="36" height="26" fill="transparent" />
          <path d={`M${-radius} 0H${radius}L8 17H-8Z`} opacity=".22" />
          <path d={`M${-radius} 0L-8 17H8L${radius} 0M-13 0H13`} fill="none" stroke={landed ? outcome : teal} strokeWidth="2.5" />
          <path d="M-15 6l-5 4 5 4ZM15 6l5 4-5 4Z" />
        </g>
        {s.compare && <g stroke={orange} fill="none" strokeWidth="2" pointerEvents="none">
          <path d={`M52 ${Y(s.height)}V${Y(now.dropY)}`} strokeDasharray="4 4" />
          {!s.angle && <path d={`M52 ${Y(now.dropY)}H${X(now.x)}`} strokeDasharray="2 4" opacity=".65" />}
          <circle cx="52" cy={Y(now.dropY)} r="9" />
        </g>}
        <g transform={`translate(52 ${Y(s.height)}) rotate(${-s.angle})`} fill={blue} opacity={time ? 0.5 : 1}>
          <path d={`M0 0H${arrow - 6}`} stroke={blue} strokeWidth="3" />
          <g className="lab-grab lab-projectile-velocity" aria-label={t('lab.projectile.velocity')}
            transform={`translate(${arrow} 0)`} onPointerDown={e => move(e, 'velocity')}>
            <circle r="13" opacity=".16" /><path d="M5 0L-8 -7V7Z" />
          </g>
        </g>
        <circle cx={X(now.x)} cy={Y(now.y)} r="6.5" fill={blue} stroke="var(--surface)" strokeWidth="1.5" pointerEvents="none" />
      </svg>
      <Components s={s} m={m} time={time} />
    </div>
    <div className="lab-row lab-tools">
      <Field name={t('lab.projectile.height')} value={s.height} min={0} max={5} step={0.005} unit="m" onChange={height => update({ height })} />
      <Field name={t('lab.projectile.speed')} value={s.speed} min={1} max={10} step={0.01} unit="m/s" onChange={speed => update({ speed })} />
      <Field name={t('lab.projectile.angle')} value={s.angle} min={0} max={90} step={0.01} unit="°" onChange={angle => update({ angle })} />
      <Field name={t('lab.projectile.target')} value={s.target} min={0} max={15} step={0.01} unit="m" onChange={target => update({ target })} />
    </div>
    <div className="lab-row lab-readout">
      <span>{t('lab.projectile.flight')} <b style={{ color: blue }}>{show ? fmt(m.duration) + ' s' : '—'}</b></span>
      {s.compare && <span>{t('lab.projectile.drop')} <b style={{ color: orange }}>{s.predict || time >= m.drop ? fmt(m.drop) + ' s' : '—'}</b></span>}
      <span>{t('lab.projectile.range')} <b>{show ? fmt(m.range) + ' m' : '—'}</b></span>
      <div className="lab-spacer" />
      {!m.duration ? <span className="lab-muted">{t('lab.projectile.raise')}</span> : show &&
        <span>{landed && <b style={{ color: outcome }}>{t(m.hit ? 'lab.projectile.hit' : 'lab.projectile.miss')} · </b>}Δx = {fmt(m.error)} m</span>}
    </div>
    <div className="lab-row lab-bottom">
      <button className="lab-primary" disabled={!m.duration} onClick={clock.playing ? clock.pause : clock.play}>
        {clock.playing ? <Pause /> : <Play />}{t(clock.playing ? 'lab.pause' : time > 0 && !landed ? 'lab.resume' : 'lab.projectile.fire')}
      </button>
      <button title={t('lab.rewind')} aria-label={t('lab.rewind')} onClick={() => clock.seek(0)}><SkipBack /></button>
      <select aria-label={t('lab.speed')} value={rate} onChange={e => setRate(Number(e.target.value))}>
        {[0.1, 0.25, 0.5, 1, 2].map(n => <option key={n} value={n}>{n}×</option>)}
      </select>
      <input type="range" aria-label={t('lab.clock')} min={0} max={m.duration} step="any" value={time} disabled={!m.duration}
        onChange={e => clock.seek(e.currentTarget.valueAsNumber)} />
      <span>{fmt(time)} s</span>
      <RecordButton disabled={full || !show || !m.duration} onClick={() => { clock.pause(); record({ ...s, time }) }} />
    </div>
  </>
}
