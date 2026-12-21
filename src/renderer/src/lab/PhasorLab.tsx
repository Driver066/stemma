import { useMemo, useState } from 'react'
import type { PointerEvent } from 'react'
import { Pause, Play, SkipBack } from 'lucide-react'
import { parseRadians, phaseForDirection, phasorAt, phasorDuration, phasorNumber as fmt,
  radiansLabel, rectangular, turn } from '../../../shared/lab/phasor'
import type { Phasor } from '../../../shared/lab/phasor'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'
import { useLabClock } from './useLabClock'
import './phasor.css'

const blue = 'var(--icon-blue)', teal = 'var(--icon-teal)', orange = 'var(--icon-orange)'
const center = 124, radius = 90
const X = (time: number) => 42 + time * 87
const ticks = Array.from({ length: 24 }, (_, i) => i * 15)
const multipliers = [
  { label: 'i', scale: 1, rotation: Math.PI / 2 },
  { label: '−i', scale: 1, rotation: -Math.PI / 2 },
  { label: '−1', scale: 1, rotation: Math.PI },
  { label: '1 + i', scale: Math.SQRT2, rotation: Math.PI / 4 }
]
const degreesOf = (rad: number) => Number((rad * 360 / turn).toFixed(5))

function AngleField({ name, value, limit, onChange, degrees = false, unit = 'rad' }: {
  name: string; value: number; limit: number; onChange: (n: number) => void; degrees?: boolean; unit?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  if (degrees) return <Field name={name} value={degreesOf(value)} unit="°" min={-degreesOf(limit)}
    max={degreesOf(limit)} step={1} onChange={n => onChange(n * turn / 360)} />
  const hint = t('lab.phasor.input', { limit: radiansLabel(limit) })
  const n = draft === null ? value : parseRadians(draft)
  const invalid = n === null || Math.abs(n) > limit
  return <label className="lab-parameter">{name}
    <input type="text" aria-label={name} title={hint} value={draft ?? radiansLabel(value)}
      aria-invalid={invalid} onChange={e => setDraft(e.currentTarget.value)}
      onKeyDown={e => {
        if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
        if (e.key === 'Escape') { e.preventDefault(); setDraft(null) }
      }}
      onBlur={() => {
        if (draft !== null && !invalid && n !== value) onChange(n)
        setDraft(null)
      }} />{unit}
    {invalid && <span className="lab-error" role="alert">{hint}</span>}
  </label>
}

function waveform(amplitude: number, omega: number, phase: number, scale: number) {
  return Array.from({ length: 361 }, (_, i) => {
    const time = i * phasorDuration / 360
    return X(time) + ',' + (center - scale * amplitude * Math.sin(omega * time + phase)).toFixed(2)
  }).join(' ')
}

export function PhasorLab({ setup, change, record, full }: Bench<Phasor>) {
  const clock = useLabClock(setup.time, phasorDuration)
  const [preview, setPreview] = useState<Phasor | null>(null)
  const s = preview ?? { ...setup, time: clock.time }
  const { amplitude, omega, phase, time, multiply, rotation, scale, degrees } = s
  const { theta, sine, cosine, x, y, real, imag, productX, productY } = phasorAt(s)
  const extent = Math.max(1, amplitude, multiply ? scale * amplitude : 0)
  const tickLabel = Number(extent.toPrecision(3))
  const px = radius / extent
  const tx = X(time), zx = x * px, zy = -y * px
  const arc = Math.abs(theta) / turn
  const nextQuarter = time + Math.PI / (2 * Math.abs(omega))
  const curves = useMemo(() => ({
    x: waveform(amplitude, omega, phase + Math.PI / 2, px),
    y: waveform(amplitude, omega, phase, px),
    product: multiply ? waveform(scale * amplitude, omega, phase + rotation, px) : ''
  }), [amplitude, omega, phase, multiply, scale, rotation, px])

  function update(patch: Partial<Phasor>) {
    const next = { ...s, ...patch }
    clock.seek(next.time)
    change(next)
  }
  function scrub(e: PointerEvent<SVGSVGElement>, circle: boolean) {
    if (e.button !== 0 || !e.isPrimary) return
    const svg = e.currentTarget
    let next = s
    clock.pause()
    function move(event: { clientX: number; clientY: number }) {
      const p = position(svg, event)
      if (circle) {
        const dx = p.x - center, dy = center - p.y
        if (Math.hypot(dx, dy) < 5) return
        next = { ...s, phase: phaseForDirection(next, Math.atan2(dy, dx)) }
      } else {
        const t = clamp((p.x - X(0)) / (X(1) - X(0)), 0, phasorDuration)
        next = { ...s, time: Number(t.toFixed(3)) }
      }
      setPreview(next)
    }
    move(e)
    drag(e, move, cancel => {
      setPreview(null)
      if (!cancel && next !== s) update(next)
    })
  }

  return <>
    <div className="lab-row phasor-setup">
      <Field name={t('lab.phasor.amplitude')} value={amplitude} min={0} max={5} step={0.1} unit=""
        onChange={amplitude => update({ amplitude })} />
      <AngleField name={t('lab.phasor.omega')} value={omega} limit={10} unit="rad/s"
        onChange={omega => update({ omega })} />
      <AngleField name={t('lab.phasor.phase')} value={phase} limit={2 * turn} degrees={degrees}
        onChange={phase => update({ phase })} />
      <div className="phasor-units">
        <button aria-pressed={degrees} onClick={() => update({ degrees: true })}>°</button>
        <button aria-pressed={!degrees} onClick={() => update({ degrees: false })}>rad</button>
      </div>
    </div>
    <div className="lab-board phasor-board">
      <svg viewBox="0 0 248 248" className="lab-grab phasor-circle" role="img" aria-label={t('lab.phasor.circle')}
        fontSize="13" onPointerDown={e => scrub(e, true)}>
        <g transform={`translate(${center} ${center})`}>
          <g stroke="var(--border-strong)">
            <path d="M-108 0H108M0 -108V108" />
            {ticks.map(tick => <path key={tick} d={tick % 45 ? 'M94 0h4' : 'M94 0h8'} transform={`rotate(${tick})`} />)}
            {extent > 1 && <circle r={radius} fill="none" strokeDasharray="3 4" />}
          </g>
          <g textAnchor="middle" fill="var(--text-muted)">
            <text x="107" y="-8">Re</text><text x="39" y="-100">Im</text>
            <text y="119">−{tickLabel}i</text><text y="-109">{tickLabel}i</text>
          </g>
          <circle r={px} fill={teal} fillOpacity=".05" stroke="var(--border-strong)" strokeWidth="1.4" />
          <g transform={theta < 0 ? undefined : 'scale(1 -1)'} fill="none" stroke={teal}>
            {arc >= 1 && <circle r={px} strokeWidth="3" opacity=".45" />}
            <circle r={px} pathLength="1" strokeDasharray={`${arc % 1} 1`} strokeWidth="3" />
          </g>
          <path className="phasor-link" d={`M${zx} ${zy}H124`} stroke={teal} opacity=".6" strokeDasharray="4 3" />
          <path d={`M0 0H${zx}`} stroke={blue} strokeWidth="3.5" />
          <path d={`M${zx} 0V${zy}`} stroke={teal} strokeWidth="3.5" />
          <path d={`M0 0L${px * cosine} ${-px * sine}`} stroke="var(--text-muted)" strokeDasharray="3 3" />
          <path d={`M0 0L${zx} ${zy}`} stroke="currentColor" strokeWidth="2.5" />
          <circle r="3" fill="currentColor" />
          <circle cx={px * cosine} cy={-px * sine} r="3" fill={teal} />
          <circle cx={zx} cy={zy} r="6" fill="var(--surface)" stroke="currentColor" strokeWidth="3" />
          {multiply && <>
            <path d={`M0 0L${px * productX} ${-px * productY}`} stroke={orange} strokeWidth="2.6" />
            <path d="M0 -6L6 0L0 6L-6 0Z" transform={`translate(${px * productX} ${-px * productY})`} fill={orange} />
          </>}
        </g>
      </svg>
      <svg viewBox="0 0 410 248" className="lab-grab phasor-wave" role="img" aria-label={t('lab.phasor.wave')}
        fontSize="13" onPointerDown={e => scrub(e, false)}>
        <g fill="var(--text-muted)" textAnchor="middle">
          {[0, 1, 2, 3, 4].map(t => <g key={t}>
            <path d={`M${X(t)} 34V214`} stroke="var(--border-strong)" />
            <text x={X(t)} y="235">{t}{t === phasorDuration && ' s'}</text>
          </g>)}
          <path d="M42 34H390M42 214H390" stroke="var(--border-strong)" />
          <path d="M42 124H390" stroke="currentColor" />
          <text x="36" y="38" textAnchor="end">{tickLabel}</text>
          <text x="36" y="218" textAnchor="end">−{tickLabel}</text>
          <text x="26" y="128">0</text>
        </g>
        <g fill="none" strokeWidth="2.5">
          <polyline points={curves.x} stroke={blue} strokeDasharray="5 3" />
          <polyline points={curves.y} stroke={teal} />
          {multiply && <polyline points={curves.product} stroke={orange} strokeDasharray="9 3 2 3" />}
        </g>
        <path className="phasor-link" d={`M0 ${center + zy}H${tx}`} stroke={teal} opacity=".6" strokeDasharray="4 3" />
        <path d={`M${tx} 28V217`} stroke="currentColor" strokeDasharray="3 3" />
        <g stroke="var(--surface)" strokeWidth="1.5">
          <circle cx={tx} cy={center - zx} r="5" fill={blue} />
          <circle cx={tx} cy={center + zy} r="5" fill={teal} />
          {multiply && <path d="M0 -7L7 0L0 7L-7 0Z" transform={`translate(${tx} ${center - productY * px})`} fill={orange} />}
        </g>
      </svg>
      <div className="lab-row phasor-legend">
        <b style={{ color: blue }}>Re z = A cos θ</b>
        <b style={{ color: teal }}>Im z = A sin θ</b>
        {multiply && <b style={{ color: orange }}>Im(wz) = rA sin(θ + α)</b>}
      </div>
    </div>
    <div className="lab-row lab-tools phasor-readout">
      <b>θ = ωt + φ = {fmt(theta * 360 / turn)}° = {radiansLabel(theta)} rad</b>
      <span>{t('lab.phasor.arc')} |θ| = {fmt(Math.abs(theta))}</span>
    </div>
    <div className="lab-row lab-tools phasor-readout">
      <span>cos θ = {fmt(cosine)}</span><span>sin θ = {fmt(sine)}</span>
      <b>z = Ae<sup>iθ</sup> = {rectangular(x, y)}</b>
    </div>
    <div className="lab-row lab-tools">
      <label className="lab-parameter"><input type="checkbox" checked={multiply}
        onChange={e => update({ multiply: e.target.checked })} />{t('lab.phasor.multiply')}</label>
      {multiply && <>
        <AngleField name={t('lab.phasor.rotation')} value={rotation} limit={turn} degrees={degrees}
          onChange={rotation => update({ rotation })} />
        <Field name={t('lab.phasor.scale')} value={Number(scale.toFixed(5))} min={0} max={3} step={0.1} unit=""
          onChange={scale => update({ scale })} />
        <div className="phasor-presets">
          {multipliers.map(w => <button key={w.label} aria-pressed={w.scale === scale && w.rotation === rotation}
            onClick={() => update({ scale: w.scale, rotation: w.rotation })}>{w.label}</button>)}
        </div>
      </>}
    </div>
    {multiply && <div className="lab-row lab-tools phasor-readout">
      <span>w = re<sup>iα</sup> = {rectangular(real, imag)}</span>
      <b style={{ color: orange }}>wz = rAe<sup>i(θ+α)</sup> = {rectangular(productX, productY)}</b>
    </div>}
    <div className="lab-row lab-bottom">
      <button className="lab-primary" onClick={clock.playing ? () => update({ time }) : clock.play}>
        {clock.playing ? <Pause /> : <Play />}{t(clock.playing ? 'lab.pause' : 'lab.phasor.play')}
      </button>
      <button title={t('lab.rewind')} aria-label={t('lab.rewind')} onClick={() => update({ time: 0 })}><SkipBack /></button>
      <button aria-label={t('lab.phasor.step')} title={t('lab.phasor.step')} disabled={nextQuarter > phasorDuration}
        onClick={() => update({ time: nextQuarter })}>+T/4</button>
      <Field name={t('lab.phasor.time')} value={Number(time.toFixed(5))} unit="s"
        min={0} max={phasorDuration} step={0.01} onChange={time => update({ time })} />
      <span className="lab-muted">T = {Number.isFinite(turn / omega) ? fmt(turn / Math.abs(omega)) + ' s' : '—'}</span>
      <div className="lab-spacer" />
      <RecordButton disabled={full} onClick={() => { clock.pause(); record(s) }} />
    </div>
  </>
}
