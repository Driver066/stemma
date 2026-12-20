import { useMemo, useState } from 'react'
import type { PointerEvent } from 'react'
import { RotateCcw } from 'lucide-react'
import { detections, maxDetections, slitPattern } from '../../../shared/lab/slits'
import type { Slits } from '../../../shared/lab/slits'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'

// Approximate the visible spectrum with display hues.
function beamColor(nm: number) {
  const hue = nm < 490 ? 270 - (nm - 400) : nm < 580 ? 180 - (nm - 490) * 4 / 3 : Math.max(0, 640 - nm)
  return `hsl(${hue} 96% 60%)`
}

const rail = (m: number) => 150 + m * 120
const graphY = (intensity: number) => 201 - intensity * 77

function exposure(s: Slits) {
  const pattern = slitPattern(s)
  const { envelope, intensity, span, period } = pattern
  const sample = (f: (x: number) => number) => Array.from({ length: 1201 }, (_, i) => f((i / 600 - 1) * span))
  const data = sample(intensity)
  const curve = (values: number[]) => values.map((y, i) => `${40 + i / 2},${graphY(y).toFixed(2)}`).join(' ')
  const color = beamColor(s.wavelength)
  // Gamma compensation reveals weak side lobes while the graph stays linear.
  const shade = (y: number) => '#000000' + Math.round(255 * Math.sqrt(y)).toString(16).padStart(2, '0')
  return <>
    {period !== null && <polyline points={curve(sample(envelope))} stroke="var(--text-muted)" strokeWidth="1.5" strokeDasharray="4 4" fill="none" />}
    <polyline points={curve(data)} stroke="var(--accent)" strokeWidth="1.9" strokeLinejoin="round" fill="none" />
    <rect x="36" y="207" width="608" height="68" fill="#09111d" rx="5" />
    {s.points ? <path stroke={color} strokeLinecap="round" strokeWidth="1.5" fill="none"
      d={detections(pattern, s.count).map(p => `M${(40 + 600 * p.x).toFixed(1)} ${(211 + 60 * p.y).toFixed(1)}h.1`).join('')} /> :
      <rect x="40" y="211" width="600" height="60" fill={color}
        style={{ maskImage: `linear-gradient(90deg,${data.map(shade).join(',')})` }} />}
  </>
}

export function SlitsLab({ setup, change, record, full }: Bench<Slits>) {
  const [preview, setPreview] = useState<Slits | null>(null)
  const s = preview ?? setup
  const { width, period, span, intensity } = slitPattern(s)
  const screen = rail(s.distance), probe = 340 + 300 * s.probe / span
  const color = beamColor(s.wavelength)
  const centers = period === null ? [50] : [50 - 28 * s.spacing, 50 + 28 * s.spacing]
  const pattern = useMemo(() => exposure(s), [s.mode, s.width, s.spacing, s.wavelength, s.distance, s.points, s.count])

  function adjust(patch: Partial<Slits>) {
    const next = { ...s, ...patch, count: 0 }
    const range = slitPattern(next).span
    return { ...next, probe: clamp(next.probe, -range, range) }
  }
  function slide(e: PointerEvent<SVGGElement>, key: 'distance' | 'probe', jump = false) {
    const svg = e.currentTarget.ownerSVGElement!
    const origin = jump ? probe : position(svg, e).x
    let next = s
    function move(event: globalThis.PointerEvent) {
      const dx = position(svg, event).x - origin
      if (key === 'distance') {
        const distance = clamp(Math.round(100 * (s.distance + dx / 120)) / 100, 0.5, 4)
        next = distance === s.distance ? s : adjust({ distance })
      } else {
        const x = Math.round(100 * (s.probe + dx * span / 300)) / 100
        next = { ...s, probe: clamp(x, -span, span) }
      }
      setPreview(next)
    }
    if (!e.isPrimary || e.button !== 0) return
    if (jump) move(e.nativeEvent)
    drag(e, move, cancel => {
      setPreview(null)
      if (!cancel && next[key] !== s[key]) change(next)
    })
  }

  return <>
    <svg className="lab-board" viewBox="0 0 660 308" fontSize="13">
      <g fill="var(--text-muted)" textAnchor="middle">
        <rect x="20" y="36" width="65" height="28" rx="5" />
        <rect x="85" y="40" width="10" height="20" rx="2" />
        <circle cx="32" cy="50" r="4" fill={color} />
        <text x="58" y="85">{s.wavelength} nm</text>
        <rect x="95" y="31" width="55" height="38" fill={color} opacity=".22" />
        {[0,1,2,3].map(i => <path key={i} d={`M${101 + i * 12} 31v38`} stroke={color} strokeWidth="2" />)}
        <path d={`M150 50H${screen}`} stroke="var(--text-faint)" strokeDasharray="4 4" />
        <rect x="145" y="17" width="10" height="67" rx="2" />
        {centers.map(y => <g key={y} fill={color}>
          <rect x="145" y={y - 28 * s.width} height={56 * s.width} width="10" />
          <path d={`M155 ${y}L${screen} 21V79Z`} opacity=".18" />
          <path d={`M155 ${y}L${screen} ${50 + s.probe * 29 / span}`} stroke={color} strokeWidth="1.6" />
        </g>)}
        <path d="M130 86H644" stroke="var(--border-strong)" strokeWidth="4" strokeLinecap="round" />
        {Array.from({ length: 41 }, (_, i) => <path key={i} d={`M${rail(i / 10)} 88v${i % 10 ? 3 : 7}`} stroke="var(--text-faint)" />)}
        {[0,1,2,3,4].map(n => <text x={rail(n)} y="108" key={n}>{n} m</text>)}
        <text x={screen - 23} y="16" textAnchor="end">L = {s.distance} m</text>
        <g className="lab-grab lab-slits-screen" aria-label={t('lab.slitsScreen')} transform={`translate(${screen} 0)`}
          onPointerDown={e => slide(e, 'distance')}>
          <rect x="-22" y="5" width="44" height="84" fill="transparent" />
          <rect x="-5" y="19" width="10" height="66" rx="2" fill="var(--surface)" stroke="var(--text-muted)" strokeWidth="2" />
          <circle cx="-5" cy={50 + s.probe * 29 / span} r="3.5" fill="var(--icon-orange)" />
          <path d="M-11 86h22M-15 11h30M-10 6l-5 5 5 5M10 6l5 5-5 5" stroke="var(--accent)" fill="none" strokeWidth="2.5" />
        </g>
        <text x="18" y="128">I/I₀</text>
        {[0,0.5,1].map(n => <path key={n} d={`M40 ${graphY(n)}h600`} stroke="var(--border-strong)" strokeDasharray={n ? '3 4' : undefined} />)}
        <text x="18" y="166">0.5</text><text x="18" y="205">0</text>
        {Array.from({ length: 51 }, (_, i) => <path key={i} d={`M${40 + 12 * i} 276v${i % 5 ? 4 : 9}`} stroke="var(--text-muted)" />)}
        {Array.from({ length: 11 }, (_, i) => <text key={i} x={40 + i * 60} y="301">{(i - 5) * span / 5}</text>)}
        <text x="17" y="258" transform="rotate(-90 17 258)">x (mm)</text>
      </g>
      {pattern}
      <g className="lab-grab" onPointerDown={e => slide(e, 'probe', true)}>
        <rect x="40" y="117" width="600" height="187" fill="transparent" />
      </g>
      <g className="lab-grab lab-slits-probe" aria-label={t('lab.slitsRuler')} fill="var(--icon-orange)"
        transform={`translate(${probe} 0)`} onPointerDown={e => slide(e, 'probe')}>
        <rect x="-11" y="115" width="22" height="172" fill="transparent" />
        <path d="M0 117V277" stroke="var(--icon-orange)" strokeWidth="1.6" strokeDasharray="5 3" />
        <path d="M-7 286L0 275L7 286Z" />
        <circle cy={graphY(intensity(s.probe))} r="4.5" stroke="var(--surface)" strokeWidth="1.5" />
      </g>
    </svg>
    <div className="lab-row lab-readout">
      {period !== null && <>{t('lab.slitsPeriod')} <b>{period.toFixed(2)} mm</b> · </>}
      {t(period === null ? 'lab.slitsCentral' : 'lab.slitsEnvelope')} <b>{width.toFixed(2)} mm</b>
      <div className="lab-spacer" />
      I/I₀ <b>{intensity(s.probe).toFixed(4)}</b>
    </div>
    <div className="lab-row lab-tools">
      <select className="lab-slits-mode" aria-label={t('lab.slitsMode')} value={s.mode} onChange={e => change(adjust({ mode: e.target.value as Slits['mode'] }))}>
        <option value="double">{t('lab.slitsDouble')}</option><option value="single">{t('lab.slitsSingle')}</option>
      </select>
      <Field name={t('lab.slitsLambda')} value={s.wavelength} min={400} max={700} step={10} unit="nm" onChange={wavelength => change(adjust({ wavelength }))} />
      <Field name={t('lab.slitsWidth')} value={s.width} min={0.02} max={0.15} step={0.01} unit="mm" onChange={width => change(adjust({ width }))} />
      {period !== null && <Field name={t('lab.slitsSpacing')} value={s.spacing} min={0.16} max={0.5} step={0.01} unit="mm" onChange={spacing => change(adjust({ spacing }))} />}
    </div>
    <div className="lab-row lab-tools">
      <Field name={t('lab.slitsDistance')} value={s.distance} min={0.5} max={4} step={0.1} unit="m" onChange={distance => change(adjust({ distance }))} />
      <Field name={t('lab.slitsProbe')} value={s.probe} min={-span} max={span} step={0.01} unit="mm" onChange={probe => change({ ...s, probe })} />
    </div>
    <div className="lab-row lab-bottom">
      <select aria-label={t('lab.slitsDisplay')} value={s.points ? 'points' : 'continuous'} onChange={e => change(adjust({ points: e.target.value === 'points' }))}>
        <option value="continuous">{t('lab.slitsContinuous')}</option><option value="points">{t('lab.slitsPoints')}</option>
      </select>
      {s.points && <>
        {[100,1000].map(n => <button key={n} disabled={s.count >= maxDetections}
          onClick={() => change({ ...s, count: Math.min(maxDetections, s.count + n) })}>+{n}</button>)}
        <button disabled={!s.count} aria-label={t('lab.slitsClear')} title={t('lab.slitsClear')} onClick={() => change({ ...s, count: 0 })}><RotateCcw /></button>
        N = {s.count}
      </>}
      <div className="lab-spacer" />
      <RecordButton disabled={full} onClick={() => record(s)} />
    </div>
  </>
}
