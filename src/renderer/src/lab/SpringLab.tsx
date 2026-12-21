import { useMemo, useState } from 'react'
import type { PointerEvent } from 'react'
import { Pause, Play, SkipBack } from 'lucide-react'
import { oscillator, springLimits } from '../../../shared/lab/spring'
import { fixedReading as fixed } from '../../../shared/lab/readings'
import type { Spring } from '../../../shared/lab/spring'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'
import { useLabClock } from './useLabClock'
import './spring.css'

const blue = 'var(--icon-blue)', orange = 'var(--icon-orange)', green = 'var(--icon-teal)'
const fields = [
  ['mass', 'lab.springMass', 'kg'], ['stiffness', 'lab.springStiffness', 'N/m'],
  ['gravity', 'lab.gravity', 'm/s²'], ['displacement', 'lab.springDisplacement', 'm'],
  ['velocity', 'lab.springVelocity', 'm/s']
] as const

function coil(end: number) {
  const points = ['0,16', '0,21']
  for (let i = 0; i < 18; i++) points.push(`${i % 2 ? 13 : -13},${21 + (end - 26) * (i + 0.5) / 18}`)
  return [...points, `0,${end - 5}`, `0,${end}`].join(' ')
}

export function SpringLab({ setup, change, record, full }: Bench<Spring>) {
  const [preview, setPreview] = useState<Spring | null>(null)
  const [rate, setRate] = useState(1)
  const s = preview ?? setup
  const model = useMemo(() => oscillator(s), [s])
  const { period, duration, stretch, amplitude, vmax, energy, at } = model
  const clock = useLabClock(setup.time, duration, rate)
  const time = preview ? 0 : clock.time
  const { x, v, kinetic, potential } = at(time)

  // Scale against the entire *draggable* range so the block tracks the pointer
  // even when the new release point changes the oscillation amplitude.
  const envelope = Math.hypot(springLimits.displacement[1], s.velocity / model.omega)
  const scale = Math.min(80 / envelope, 95 / (stretch + envelope))
  const rest = 136, center = rest + stretch * scale, mass = center + x * scale
  function reset(patch: Partial<Spring>) {
    clock.seek(0)
    change({ ...setup, ...patch, time: 0 })
  }
  function pull(e: PointerEvent<SVGGElement>) {
    const svg = e.currentTarget.ownerSVGElement!
    const axis = s.vertical ? 'y' : 'x'
    const from = position(svg, e)[axis]
    const [min, max] = springLimits.displacement
    let next: Spring | null = null
    clock.pause()
    drag(e, event => {
      const offset = (position(svg, event)[axis] - from) / scale
      next = { ...setup, displacement: clamp(+(x + offset).toFixed(3), min, max), time: 0 }
      setPreview(next)
    }, cancel => {
      setPreview(null)
      if (!cancel && next) reset(next)
    })
  }

  const curves = useMemo(() => {
    const coords = Array.from({ length: 241 }, (_, i) => model.at(i * model.duration / 240))
    const trace = (key: 'x' | 'v', peak: number) => coords.map((p, i) =>
      `${28 + i * 1.4},${80 - 58 * p[key] / (peak || 1)}`).join(' ')
    return { x: trace('x', model.amplitude), v: trace('v', model.vmax) }
  }, [model])
  const cursor = 28 + 336 * time / duration
  function scrub(e: PointerEvent<SVGSVGElement>) {
    const svg = e.currentTarget
    const seek = (event: PointerEvent | globalThis.PointerEvent) =>
      clock.seek(clamp((position(svg, event).x - 28) / 336, 0, 1) * duration)
    if (e.button !== 0 || !e.isPrimary) return
    seek(e)
    drag(e, seek, cancel => { if (cancel) clock.seek(time) })
  }
  const quarter = t('lab.springQuarter')
  return <>
    <div className="lab-row spring-settings">
      <select aria-label={t('lab.springOrientation')} value={s.vertical ? 'vertical' : 'horizontal'}
        onChange={e => reset({ vertical: e.target.value === 'vertical' })}>
        <option value="vertical">{t('lab.springVertical')}</option>
        <option value="horizontal">{t('lab.springHorizontal')}</option>
      </select>
      {fields.map(([key, name, unit]) => {
        const [min, max, step] = springLimits[key]
        return <Field key={key} name={t(name)} min={min} max={max} step={step} value={s[key]} unit={unit}
          onChange={n => reset({ [key]: n })} />
      })}
    </div>
    <div className="lab-board spring-stage">
      <svg viewBox="0 0 280 280" className="spring-rig">
        <g transform={s.vertical ? 'translate(134 0)' : 'translate(4 136) rotate(-90)'}>
          <rect x="-65" y="9" width="130" height="7" rx="3" fill="var(--border-strong)" />
          <path d="M-72 49V238" stroke="var(--border-strong)" />
          {Array.from({ length: 19 }, (_, i) => <path key={i} d={`M-72 ${54 + i * 10} h${i % 3 ? 4 : 8}`} stroke="var(--text-faint)" />)}
          <path d={`M-116 ${rest} H-18`} stroke="var(--text-muted)" strokeDasharray="3 3" />
          <path d={`M-72 ${center} H112`} stroke={green} strokeWidth="1.5" strokeDasharray="5 4" />
          <path d={`M-72 ${center} V${mass}`} stroke={blue} strokeWidth="3" />
          <circle cx="-72" cy={mass} r="4" fill={blue} />
          <polyline points={coil(mass - 18)} fill="none" stroke="var(--text)" strokeWidth="2" strokeLinejoin="round" />
          <g className="lab-grab spring-mass" transform={`translate(0 ${mass})`} onPointerDown={pull}>
            <rect x="-32" y="-18" width="64" height="36" rx="6" fill={blue} />
            <rect x="-26" y="-12" width="52" height="2" rx="1" fill="white" opacity=".35" />
            <text textAnchor="middle" y="5" fill="var(--surface)" fontWeight="bold" transform={s.vertical ? undefined : 'rotate(90)'}>{s.vertical ? s.mass + ' kg' : 'm'}</text>
          </g>
        </g>
        <g textAnchor="middle" fontSize="12">
          <text x={s.vertical ? 52 : 140} y={s.vertical ? rest - 10 : 236} fill="var(--text-muted)">{t('lab.springRest')}</text>
          <text x={s.vertical ? 222 : 140} y={s.vertical ? center - 10 : 40} fill={green}>{t('lab.springEq')}</text>
          <text x="140" y="267" fill="var(--text)">{t('lab.springStretch')}　{(stretch * 100).toFixed(2)} cm</text>
        </g>
      </svg>
      <div className="spring-display">
        <div className="spring-pair">
          <b style={{ color: blue }}>x = {fixed(x)} m</b>
          <b style={{ color: orange }}>v = {fixed(v)} m/s</b>
        </div>
        <svg viewBox="0 -8 378 173" className="spring-graph" onPointerDown={scrub} aria-label={t('lab.springTrace')}>
          <title>{t('lab.springTrace')}</title>
          <g fontSize="13">
            <path d="M106 3H132" stroke={blue} strokeWidth="2.4" />
            <text x="139" y="7" fill="var(--text-muted)">x/A</text>
            <path d="M198 3H224" stroke={orange} strokeWidth="2.4" strokeDasharray="5 3" />
            <text x="231" y="7" fill="var(--text-muted)">v/v<tspan dy="3" fontSize="10">max</tspan></text>
          </g>
          <path d="M28 22H364M28 80H364M28 138H364M28 22V138M140 22V138M252 22V138M364 22V138"
            stroke="var(--border-strong)" fill="none" />
          <g fill="var(--text-muted)" fontSize="13">
            <text x="6" y="26">+1</text><text x="12" y="84">0</text><text x="6" y="142">−1</text>
            {[0, 1, 2, 3].map(n => <text key={n} textAnchor="middle" x={28 + n * 112} y="157">{['0','T','2T','3T'][n]}</text>)}
          </g>
          <polyline points={curves.x} fill="none" stroke={blue} strokeWidth="2.4" />
          <polyline points={curves.v} fill="none" stroke={orange} strokeWidth="2.4" strokeDasharray="5 3" />
          <path d={`M${cursor} 13V144`} stroke="var(--text)" />
          <circle cx={cursor} cy={80 - 58 * x / (amplitude || 1)} r="4" fill={blue} />
          <circle cx={cursor} cy={80 - 58 * v / (vmax || 1)} r="4" fill={orange} />
        </svg>
        <div className="spring-pair lab-muted">
          <span>{t('lab.springPotential')} {fixed(potential)} J</span>
          <span>{t('lab.springKinetic')} {fixed(kinetic)} J</span>
        </div>
        <div className="spring-energy" style={{ background: energy ? orange : 'var(--border)' }}>
          <div style={{ width: (energy ? 100 * potential / energy : 0) + '%', background: blue }} />
        </div>
      </div>
    </div>
    <div className="lab-row spring-stats">
      <span>{t('lab.period')} <b>{period.toFixed(4)} s</b></span>
      <span>{t('lab.springAmplitude')} <b>{fixed(amplitude)} m</b></span>
      <span>v<sub>max</sub> <b>{fixed(vmax)} m/s</b></span>
      <span>E <b>{fixed(energy)} J</b></span>
    </div>
    <div className="lab-row lab-bottom">
      <button className="lab-primary" disabled={!amplitude} onClick={() => clock.playing ? clock.pause() : clock.play()}>
        {clock.playing ? <Pause /> : <Play />}{t(clock.playing ? 'lab.pause' : time > 0 && time < duration ? 'lab.resume' : 'lab.springStart')}
      </button>
      <button title={t('lab.rewind')} aria-label={t('lab.rewind')} onClick={() => clock.seek(0)}><SkipBack /></button>
      <button title={quarter} aria-label={quarter} disabled={time >= duration} onClick={() => clock.seek(Math.min(duration, time + period / 4))}>+T/4</button>
      <select aria-label={t('lab.speed')} value={rate} onChange={e => setRate(Number(e.target.value))}>
        {[0.1, 0.25, 0.5, 1, 2].map(n => <option key={n} value={n}>{n}×</option>)}
      </select>
      <input className="spring-time" type="range" min={0} max={duration} step="any" value={time} aria-label={t('lab.springTime')}
        onChange={e => clock.seek(e.currentTarget.valueAsNumber)} />
      <span>{time.toFixed(4)} s</span>
      <RecordButton disabled={full} onClick={() => { clock.pause(); record({ ...setup, time }) }} />
    </div>
  </>
}
