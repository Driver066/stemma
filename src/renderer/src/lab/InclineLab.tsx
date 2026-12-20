import { useState } from 'react'
import type { SVGProps } from 'react'
import { Pause, Play, SkipBack } from 'lucide-react'
import { inclineMotion } from '../../../shared/lab/incline'
import { fixedReading } from '../../../shared/lab/readings'
import type { Incline } from '../../../shared/lab/incline'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'
import { useLabClock } from './useLabClock'
import './incline.css'

const rad = Math.PI / 180
const length = 292, scale = 76
const onRamp = (distance: number) => 24 + distance * scale
const blue = 'var(--icon-blue)', orange = 'var(--icon-orange)', teal = 'var(--icon-teal)'
type Motion = ReturnType<typeof inclineMotion>

function Forces({ angle, m }: { angle: number; m: Motion }) {
  const sin = Math.sin(rad * angle), cos = Math.cos(rad * angle)
  function arrow(direction: number, force: number, color: string) {
    const size = 62 * force / m.weight
    const head = Math.min(size / 2, 9)
    return size > 0 && <g transform={`rotate(${direction})`} fill={color}>
      <path d={`M0 0H${size - head}`} stroke={color} strokeWidth="2.8" />
      <path d={`M${size} 0l${-head} -4v8Z`} />
    </g>
  }
  return <svg viewBox="0 0 300 190" role="img" aria-label={t('lab.incline.forces')}>
    <g transform="translate(150 92)">
      <g transform={`rotate(${-angle})`}>
        <rect x="-18" y="-13" width="36" height="26" rx="3" fill="var(--border)" />
        <path d="M-91 13H91" stroke="var(--border-strong)" strokeWidth="2" />
        <path d={`M0 0H${-62 * sin}V${62 * cos}H0Z`} fill="none" stroke="var(--text-muted)" strokeDasharray="3 4" />
      </g>
      {arrow(90, m.weight, blue)}
      {arrow(-90 - angle, m.normal, teal)}
      {arrow(-angle, m.friction, orange)}
      <circle r="3.5" fill="currentColor" />
      <g fontSize="13" fontWeight="600" className="lab-incline-legend">
        <text textAnchor="middle" y="80" fill={blue}>mg = {m.weight.toFixed(2)} N</text>
        <text textAnchor="end" x={-9 - 56 * sin} y={-66 * cos} fill={teal}>N = {m.normal.toFixed(2)} N</text>
        <text x={7 + 54 * cos} y={4 - 66 * sin} fill={orange}>f = {m.friction.toFixed(2)} N</text>
      </g>
    </g>
  </svg>
}

function Plot({ s, m, time }: { s: Incline; m: Motion; time: number }) {
  const width = 224 * time / m.duration, rise = 128 * m.at(time).distance / s.distance
  return <svg viewBox="0 0 300 190" role="img" aria-label={t('lab.incline.plot')}>
    <path d="M47 24H271V152M47 88H271M159 24V152" stroke="var(--border-strong)" fill="none" strokeDasharray="3 3" />
    <path d="M47 17V152H278" stroke="var(--text-muted)" fill="none" />
    <g fontSize="13" fill="var(--text-muted)">
      <text x="8" y="14">x (m)</text><text x="40" y="31" textAnchor="end">{Number(s.distance.toFixed(3))}</text>
      <text x="41" y="167" textAnchor="end">0</text>
      <text x="271" y="174" textAnchor="end">{m.duration.toFixed(3)} s</text>
    </g>
    <path d={`M47 152q${width / 2} 0 ${width} ${-rise}`} fill="none" stroke={blue} strokeWidth="3" />
    <circle cx={47 + width} cy={152 - rise} r="5" fill={blue} />
  </svg>
}

export function InclineLab({ setup, change, record, full }: Bench<Incline>) {
  const [preview, setPreview] = useState<Incline | null>(null)
  const [rate, setRate] = useState(1)
  const s = preview ?? setup
  const trial = inclineMotion(setup)
  const m = preview ? inclineMotion(preview) : trial
  const clock = useLabClock(setup.time, trial.duration, rate)
  const { time, distance, speed } = m.at(preview ? 0 : clock.time)
  const start = onRamp(s.distance), block = onRamp(s.distance - distance)
  const cos = Math.cos(s.angle * rad), sin = Math.sin(s.angle * rad)

  function update(patch: Partial<Incline>) {
    clock.seek(0)
    change({ ...s, ...patch, time: 0 })
  }

  function handle(key: 'angle' | 'distance'): SVGProps<SVGGElement> {
    const tilt = key === 'angle'
    const [min, max, step] = tilt ? [0, 60, 0.1] : [0.25, 3, 0.05]
    const snap = (x: number) => Number(clamp(x, min, max).toFixed(2))
    return {
      role: 'slider', tabIndex: 0, 'aria-label': t(tilt ? 'lab.incline.ramp' : 'lab.incline.block'),
      'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuenow': s[key], 'aria-valuetext': s[key] + (tilt ? '°' : ' m'),
      onKeyDown(e) {
        if (!['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(e.key)) return
        e.preventDefault()
        e.stopPropagation()
        update({ [key]: snap(s[key] + (e.key === 'ArrowUp' || e.key === 'ArrowRight' ? step : -step)) })
      },
      onPointerDown(e) {
        const svg = e.currentTarget.ownerSVGElement!
        const origin = position(svg, e)
        let next = s
        drag(e, event => {
          const p = position(svg, event)
          const dx = p.x - origin.x, dy = origin.y - p.y
          const value = tilt ? Math.atan2(length * sin + dy, length * cos + dx) / rad
            : s.distance - distance + (dx * cos + dy * sin) / scale
          clock.pause()
          next = { ...s, [key]: snap(value), time: 0 }
          setPreview(next)
        }, cancel => {
          setPreview(null)
          if (!cancel && next !== s) update(next)
        })
      }
    }
  }

  return <>
    <div className="lab-board lab-incline-board">
      <svg viewBox="0 0 354 300">
        <text x="17" y="28" fontSize="19" fontWeight="600" fill="currentColor">{s.angle}°</text>
        <text x="17" y="48" fontSize="13" fill={m.sliding ? orange : teal}>
          {t(m.sliding ? 'lab.incline.kinetic' : 'lab.incline.static')}
        </text>
        <g transform="translate(35 274)">
          <path d="M-13 11H300" stroke="var(--border-strong)" strokeWidth="4" strokeLinecap="round" />
          <path d={`M0 0H${length * cos}V${-length * sin}Z`} fill={blue} opacity=".07" />
          <path d={`M${length * cos} 6V${-length * sin}`} stroke="var(--border-strong)" strokeWidth="7" />
          <path d="M292 0A292 292 0 0 0 146 -252.879" fill="none" stroke="var(--border-strong)" strokeDasharray="2 5" />
          {Array.from({ length: 13 }, (_, i) => <g key={i} transform={`rotate(${-i * 5})`}>
            <path d={i % 3 ? 'M288 0h8' : 'M285 0h14'} stroke="var(--text-faint)" />
          </g>)}
          {s.forces && <path d="M70 0H296" transform={`rotate(${-m.critical})`} stroke={orange} strokeDasharray="5 4" strokeWidth="1.6" />}
          <g transform={`rotate(${-s.angle})`}>
            <rect x="-4" width={length + 6} height="11" rx="3" fill="var(--text-muted)" />
            {Array.from({ length: 31 }, (_, i) => <path key={i} d={`M${onRamp(i / 10)} 1v${i % 5 ? 3 : 7}`} stroke="var(--surface)" />)}
            <path d={`M24 0H${start}`} stroke={blue} strokeWidth="3" />
            <path d={`M${block} 0H${start}`} stroke={orange} strokeWidth="3" />
            <path d="M24 -5V11" stroke={orange} strokeWidth="3" />
            {distance > 0 && <rect x={start - 18} y="-29" width="36" height="28" rx="4" stroke={orange} fill="none" strokeDasharray="3 3" />}
            <g className="lab-grab lab-incline-block" transform={`translate(${block} -15)`} {...handle('distance')}>
              <rect x="-19" y="-14" width="38" height="28" rx="4" fill={orange} />
              <path d="M-15 0H15M-10 -5l-5 5 5 5M10 -5l5 5-5 5" fill="none" stroke="var(--surface)" strokeWidth="1.8" />
            </g>
            <g className="lab-grab lab-incline-ramp" transform={`translate(${length} 0)`} {...handle('angle')}>
              <circle r="19" fill={blue} opacity=".16" />
              <circle r="14" fill={blue} />
              <path d="M-5 -3l5 -5 5 5M-5 3l5 5 5 -5" stroke="var(--surface)" fill="none" strokeWidth="2" />
            </g>
          </g>
          <circle r="10" fill="var(--text-muted)" /><circle r="4.5" fill="var(--surface)" />
        </g>
      </svg>
      <div className="lab-incline-panel">
        <div className="lab-row">
          {[true, false].map(forces => <button key={String(forces)} aria-pressed={s.forces === forces}
            onClick={() => { if (forces !== s.forces) change({ ...setup, time, forces }) }}>{t(forces ? 'lab.incline.forces' : 'lab.incline.plot')}</button>)}
        </div>
        {s.forces ? <Forces angle={s.angle} m={m} /> : <Plot m={m} s={s} time={time} />}
        {s.forces ? <>
          <div>{t('lab.incline.critical')} <b style={{ color: orange }}>θc ≈ {m.critical.toFixed(3)}°</b></div>
          <div className="lab-muted">mg sin θ = {fixedReading(m.downhill)} N · μₛN = {fixedReading(m.limit)} N</div>
        </> : <>
          <div>x = ½at²</div>
          <div className="lab-muted">v = at</div>
        </>}
      </div>
    </div>
    <div className="lab-row lab-tools">
      <Field name={t('lab.incline.angle')} value={s.angle} min={0} max={60} step={0.01} unit="" onChange={angle => update({ angle })} />
      <Field name={t('lab.incline.mass')} value={s.mass} min={0.1} max={10} step={0.1} unit="kg" onChange={mass => update({ mass })} />
      <Field name={t('lab.incline.distance')} value={s.distance} min={0.25} max={3} step={0.01} unit="m" onChange={distance => update({ distance })} />
      <Field name="μₛ" value={s.muS} min={0} max={1} step={0.01} unit="" onChange={muS => update({ muS, muK: Math.min(muS, s.muK) })} />
      <Field name="μₖ" value={s.muK} min={0} max={s.muS} step={0.01} unit="" onChange={muK => update({ muK })} />
    </div>
    <div className="lab-row lab-readout">
      <span>{t('lab.incline.model')} (mg sin θ − f)/m = <b>{fixedReading(m.acceleration)} m/s²</b></span>
      <div className="lab-spacer" />
      <span>{t('lab.incline.measured')} 2x/t² = <b>{time ? fixedReading(2 * distance / (time * time)) + ' m/s²' : '—'}</b></span>
    </div>
    <div className="lab-row lab-incline-time">
      <span>t = {fixedReading(time)} s</span>
      <input type="range" aria-label={t('lab.clock')} min={0} max={m.duration} step="any" value={time} onChange={e => clock.seek(e.currentTarget.valueAsNumber)} />
      <span>x = {fixedReading(distance)} m</span><span>v = {fixedReading(speed)} m/s</span>
    </div>
    <div className="lab-row lab-bottom">
      <button className="lab-primary" onClick={clock.playing ? clock.pause : clock.play}>
        {clock.playing ? <Pause /> : <Play />}{t(clock.playing ? 'lab.pause' : time > 0 && time < m.duration ? 'lab.resume' : 'lab.incline.release')}
      </button>
      <button title={t('lab.rewind')} aria-label={t('lab.rewind')} onClick={() => clock.seek(0)}><SkipBack /></button>
      <select aria-label={t('lab.speed')} value={rate} onChange={e => setRate(Number(e.target.value))}>
        {[0.25, 0.5, 1, 2].map(n => <option key={n} value={n}>{n}×</option>)}
      </select>
      <div className="lab-spacer" />
      <RecordButton disabled={full} onClick={() => { clock.pause(); record({ ...s, time }) }} />
    </div>
  </>
}
