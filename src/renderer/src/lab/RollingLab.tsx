import { useState } from 'react'
import type { SVGProps } from 'react'
import { Pause, Play, SkipBack } from 'lucide-react'
import { rollingRace, rollingRadius } from '../../../shared/lab/rolling'
import type { Rolling } from '../../../shared/lab/rolling'
import { fixedReading as fmt } from '../../../shared/lab/readings'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'
import { useLabClock } from './useLabClock'
import './rolling.css'

const rad = Math.PI / 180
const colors = { hoop: 'var(--icon-blue)', disk: 'var(--icon-orange)', sphere: 'var(--icon-teal)' }
type Shape = Rolling['selected']

function Wheel({ shape, angle, radius }: { shape: Shape; angle: number; radius: number }) {
  return <g color={colors[shape]} transform={`scale(${radius / 50})`}>
    <circle r="49" fill="var(--surface)" />
    {shape === 'hoop' ? <circle r="45" stroke="currentColor" strokeWidth="10" fill="none" /> :
      <circle r="49" stroke="currentColor" strokeWidth="2" fill="currentColor" fillOpacity={shape === 'disk' ? 0.45 : 0.75} />}
    {shape === 'sphere' && <>
      <ellipse rx="48" ry="19" transform="rotate(-25)" stroke="var(--surface)" strokeWidth="2" fill="none" />
      <circle cx="-16" cy="-19" r="14" fill="white" opacity=".45" />
    </>}
    <g transform={`rotate(${angle / rad})`}>
      <path d="M0 0V50" stroke="var(--text)" strokeWidth="2" />
      <circle r="4" fill="var(--text)" />
      <circle cy="50" r="7.5" fill="var(--text)" stroke="var(--surface)" strokeWidth="3" />
    </g>
  </g>
}

export function RollingLab({ setup, change, record, full }: Bench<Rolling>) {
  const [preview, setPreview] = useState<Rolling | null>(null)
  const [rate, setRate] = useState(0.5)
  const s = preview ?? setup
  const trial = rollingRace(setup)
  const clock = useLabClock(setup.time, trial.duration, rate)
  const { lanes, duration } = preview ? rollingRace(preview) : trial
  const time = preview ? 0 : clock.time
  const selected = lanes.find(m => m.shape === s.selected)!
  const sample = selected.at(time)
  const cos = Math.cos(s.angle * rad), sin = Math.sin(s.angle * rad)
  const scale = Math.min(372 / (3.3 * cos + sin), 286 / (3.3 * sin + cos))
  const start = (3 - s.distance) * scale, end = 3 * scale, radius = rollingRadius * scale
  const phase = s.marker * rad
  const potential = 9.81 * s.mass * s.distance * sin
  const energyScale = 166 / potential
  const translational = sample.translational * energyScale, rotational = sample.rotational * energyScale
  const maxSpeed = selected.at(selected.finish).speed
  function update(patch: Partial<Rolling>) {
    clock.seek(0)
    change({ ...setup, ...patch, time: 0 })
  }

  function handle(key: 'distance' | 'marker'): SVGProps<SVGGElement> {
    const line = key === 'distance'
    const [min, max, step] = line ? [1, 3, 0.05] : [0, 360, 5]
    const snap = (n: number) => Number(clamp(n, min, max).toFixed(line ? 2 : 0))
    return {
      role: 'slider', tabIndex: 0, className: 'lab-grab rolling-' + key,
      'aria-label': t(line ? 'lab.rolling.start' : 'lab.rolling.marker'),
      'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuenow': s[key], 'aria-valuetext': s[key] + (line ? ' m' : '°'),
      onKeyDown(e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
        e.preventDefault()
        e.stopPropagation()
        update({ [key]: snap(s[key] + (e.key === 'ArrowRight' ? step : -step)) })
      },
      onPointerDown(e) {
        const svg = e.currentTarget.ownerSVGElement!
        const origin = position(svg, e)
        let next = s
        drag(e, event => {
          const p = position(svg, event)
          const value = line ? s.distance - ((p.x - origin.x) * cos + (p.y - origin.y) * sin) / scale
            : (Math.atan2(112 - p.x, p.y - 70) / rad + 360) % 360
          clock.pause()
          next = { ...s, [key]: snap(value), time: 0 }
          setPreview(next)
        }, cancel => {
          setPreview(null)
          if (!cancel && next[key] !== s[key]) update(next)
        })
      }
    }
  }

  return <>
    <div className="lab-row rolling-settings">
      <Field name={t('lab.rolling.angle')} unit="°" value={s.angle} min={5} max={45} step={1} onChange={angle => update({ angle })} />
      <Field name={t('lab.rolling.distance')} unit="m" value={s.distance} min={1} max={3} step={0.1} onChange={distance => update({ distance })} />
      <Field name={t('lab.rolling.mass')} unit="kg" value={s.mass} min={0.1} max={5} step={0.1} onChange={mass => update({ mass })} />
      <Field name="μₛ" unit="" value={s.muS} min={0} max={1} step={0.01} onChange={muS => update({ muS, muK: Math.min(muS, s.muK) })} />
      <Field name="μₖ" unit="" value={s.muK} min={0} max={s.muS} step={0.01} onChange={muK => update({ muK })} />
    </div>
    <div className="lab-board rolling-board">
      <svg viewBox="0 0 408 328">
        <text x="390" y="29" fontSize="18" textAnchor="end" fill="currentColor">{s.angle}°</text>
        <text x="390" y="49" textAnchor="end" fill="var(--text-muted)">h = {fmt(s.distance * sin)} m</text>
        <g transform={`translate(204 164) rotate(${s.angle}) translate(${-end / 2} ${-3.2 * radius})`}>
          <g {...handle('distance')}>
            <path d={`M${start} ${-radius}v${8.4 * radius}`} stroke="var(--text-muted)" strokeDasharray="3 3" />
            <rect x={start - 13} y={-radius} width="26" height={8.4 * radius} fill="transparent" />
            <g transform={`translate(${start} ${8.8 * radius})`}>
              <rect x="-15" y="-9" width="30" height="18" rx="6" fill="var(--accent)" />
              <path d="M-5 -4l-4 4 4 4M5 -4l4 4 -4 4" stroke="var(--on-accent)" fill="none" strokeWidth="1.8" />
            </g>
          </g>
          <path d={`M${end} ${-radius}v${8.4 * radius}`} stroke="var(--text-muted)" strokeWidth="4" strokeDasharray="4 4" />
          {lanes.map((m, i) => {
            const row = m.at(time), x = start + row.x * scale
            // Sample the actual rim trajectory, including sliding contact.
            const steps = Math.ceil(row.x * 65)
            const trace = Array.from({ length: steps + 1 }, (_, j) => {
              const u = j / Math.max(1, steps)
              const angle = phase + row.rotation * u
              return `${start + row.x * scale * u - radius * Math.sin(angle)},${radius * Math.cos(angle)}`
            })
            return <g key={m.shape} transform={`translate(0 ${3.2 * i * radius})`} color={colors[m.shape]}>
              <g pointerEvents="none">
                <rect x={-radius} y={radius} width={end + 2 * radius} height="6" rx="2" fill="var(--border-strong)" />
                {Array.from({ length: 31 }, (_, n) => <path key={n} d={`M${n * scale / 10} ${radius}v${n % 5 ? 3 : 6}`} stroke="var(--text-faint)" />)}
                <path d={`M${start} ${radius}H${x}`} stroke="currentColor" strokeWidth="3" />
                {trace.length > 1 && <polyline points={trace.join(' ')} fill="none" stroke="currentColor" strokeWidth="1.7" />}
              </g>
              <g transform={`translate(${x} 0)`} {...handle('distance')} tabIndex={-1} aria-label={t(`lab.rolling.${m.shape}`)}>
                <circle r={radius + 4} fill="transparent" />
                <Wheel shape={m.shape} angle={phase + row.rotation} radius={radius} />
              </g>
            </g>
          })}
        </g>
        <g transform="translate(18 278)" fontSize="13">
          <text fill="currentColor">{t(`lab.rolling.${s.selected}`)} · mgh = {fmt(potential)} J</text>
          <rect y="8" width="166" height="9" rx="2" fill="var(--border)" />
          <rect y="8" width={translational} height="9" fill={colors.hoop} />
          <rect y="8" x={translational} width={rotational} height="9" fill={colors.disk} />
          <rect y="8" x={translational + rotational} width={sample.heat * energyScale} height="9" fill="var(--icon-red)" />
          <text y="35" fill={colors.hoop}>Kₜ</text>
          <text x="45" y="35" fill={colors.disk}>Kᵣ</text>
          <text x="92" y="35" fill="var(--icon-red)">{t('lab.rolling.heat')}</text>
        </g>
      </svg>
      <div className="rolling-detail">
        <b style={{ color: colors[s.selected] }}>{t(`lab.rolling.${s.selected}`)} · {t(selected.slips ? 'lab.rolling.slip' : 'lab.rolling.pure')}</b>
        <div className="lab-muted">{t('lab.rolling.inertia')} · I = {fmt(selected.k)} mR²</div>
        <svg viewBox="0 0 224 156">
          <path d="M14 120H210" stroke="var(--border-strong)" strokeWidth="3" />
          <g {...handle('marker')} transform="translate(112 70)">
            <circle r="63" fill="transparent" />
            <Wheel shape={s.selected} angle={phase + sample.rotation} radius={50} />
          </g>
          <g pointerEvents="none">
            {[[sample.speed, 70, 1], [sample.rim, 120, -1]].map(([v, y, sign]) => {
              const length = 94 * v / maxSpeed
              const tip = Math.min(8, length / 2)
              return length > 0 && <g key={y} transform={`translate(112 ${y}) scale(${sign} 1)`} color={sign > 0 ? 'var(--icon-blue)' : 'var(--icon-orange)'}>
                <path d={`M0 0H${length}`} stroke="currentColor" strokeWidth="3" />
                <path d={`M${length} 0l${-tip} ${tip * 0.6}v${-1.2 * tip}Z`} fill="currentColor" />
              </g>
            })}
            <text x="212" y="60" textAnchor="end" fill="var(--icon-blue)">{sample.speed ? 'v' : 'v = 0'}</text>
            <text x="18" y="141" fill="var(--icon-orange)">{sample.rim ? 'ωR' : 'ωR = 0'}</text>
          </g>
        </svg>
        <div>{t('lab.rolling.speed')} · v − ωR = {fmt(sample.speed - sample.rim)} m/s</div>
        <div className="lab-muted">x = {fmt(sample.x)} m · R = {rollingRadius} m · φ₀ = {s.marker}°</div>
      </div>
    </div>
    <div className="lab-row rolling-play">
      <button className="lab-primary" onClick={clock.playing ? clock.pause : clock.play}>
        {clock.playing ? <Pause /> : <Play />}{t(clock.playing ? 'lab.pause' : time > 0 && time < duration ? 'lab.resume' : 'lab.rolling.release')}
      </button>
      <button title={t('lab.rewind')} aria-label={t('lab.rewind')} onClick={() => clock.seek(0)}><SkipBack /></button>
      <select aria-label={t('lab.speed')} value={rate} onChange={e => setRate(Number(e.target.value))}>
        {[0.1, 0.25, 0.5, 1, 2].map(n => <option key={n} value={n}>{n}×</option>)}
      </select>
      <input type="range" aria-label={t('lab.clock')} min={0} max={duration} step="any" value={time} onChange={e => clock.seek(e.currentTarget.valueAsNumber)} />
      <span>{fmt(time, 4)} s</span>
      <button className="rolling-finish" onClick={() => clock.seek(duration)}>{t('lab.rolling.finish')}</button>
      <RecordButton disabled={full} onClick={() => { clock.pause(); record({ ...setup, time }) }} />
    </div>
    <div className="rolling-results">
      <table>
        <thead><tr><th>{t('lab.rolling.shape')}</th><th>{t('lab.rolling.minimum')}</th><th>{t('lab.rolling.arrival')} (s)</th>
          <th>v (m/s)</th><th>ωR (m/s)</th><th>Kₜ (J)</th><th>Kᵣ (J)</th><th>{t('lab.rolling.heat')} (J)</th></tr></thead>
        <tbody>{lanes.map(m => {
          const row = m.at(time)
          return <tr key={m.shape}>
            <td><button aria-pressed={m.shape === s.selected} style={{ color: colors[m.shape] }}
              onClick={() => change({ ...setup, selected: m.shape, time })}>{t(`lab.rolling.${m.shape}`)}</button></td>
            <td style={{ color: m.slips ? 'var(--danger)' : undefined }}>{fmt(m.critical, 4)}</td>
            <td><b>{row.arrived ? fmt(m.finish, 4) : '—'}</b></td>
            {[row.speed, row.rim, row.translational, row.rotational, row.heat].map((value, i) => <td key={i}>{fmt(value)}</td>)}
          </tr>
        })}</tbody>
      </table>
    </div>
  </>
}
