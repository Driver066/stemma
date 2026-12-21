import { useState } from 'react'
import type { PointerEvent } from 'react'
import { Pause, Play, SkipBack } from 'lucide-react'
import { animationDuration, electronPosition, eVPerTHz, flightTime, photocell, sampleEnergies, workFunctions } from '../../../shared/lab/photoelectric'
import type { Photoelectric } from '../../../shared/lab/photoelectric'
import { fixedReading } from '../../../shared/lab/readings'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'
import { useLabClock } from './useLabClock'
import './photoelectric.css'

type Dial = 'frequency' | 'reverse'
const blue = 'var(--icon-blue)', orange = 'var(--icon-orange)', muted = 'var(--text-muted)'
const metals = Object.keys(workFunctions) as Photoelectric['metal'][]
const symbol = { Cs: '#b69c64', Na: '#909da7', Zn: '#76829f', Cu: '#c77a49' }

function Particles({ s }: { s: Photoelectric }) {
  const { kinetic, photons } = photocell(s)
  if (!photons) return null
  const color = `hsl(${clamp((s.frequency - 430) * 0.8, 0, 270)} 88% 57%)`
  const n = clamp(Math.round(photons / 2e12), 1, 22)
  return <>
    <path d="M138 52L155 66L65 155V93Z" fill={color} opacity={0.1 + n * 0.009} />
    {Array.from({ length: n }, (_, i) => {
      const f = (i + 0.5) / n
      const u = (s.time * 1.35 + i * 0.618) % 1
      const y = 94 + 60 * f
      return <circle key={i} cx={146 - u * 81} cy={59 + u * (y - 59)} r="2.8" fill={color} />
    })}
    {sampleEnergies(kinetic, s.reverse, n).map((energy, i) => {
      const cycle = Math.max(1.5, flightTime(energy, s.reverse))
      const age = (s.time * 0.45 + i * 0.618) % cycle
      const x = electronPosition(energy, s.reverse, age)
      if (x === null) return null
      const y = 95 + ((i * 7) % 23) * 2.6
      return <g key={i} transform={`translate(${68 + 205 * x} ${y})`}>
        <circle r="4.6" fill={blue} /><path d="M-2.5 0h5" stroke="var(--surface)" strokeWidth="1.2" />
      </g>
    })}
  </>
}

function Graph({ s }: { s: Photoelectric }) {
  const { work, threshold, kinetic, saturation, current } = photocell(s)
  const energy = s.plot === 'energy'
  const high = energy ? 6 : Math.max(100, Math.ceil(saturation / 100) * 100)
  const low = energy ? -6 : 0
  const X = (v: number) => 46 + 264 * v / (energy ? 1800 : 6)
  const Y = (v: number) => 210 - 178 * (v - low) / (high - low)
  const x = X(energy ? s.frequency : s.reverse)
  const value = energy ? kinetic : current
  return <svg viewBox="0 0 340 260" role="img" fontSize="13" aria-label={energy ? 'Kₘₐₓ–f' : 'I–Uᵣ'}>
    <g fill={muted}>
      <text x="46" y="20" fill={blue} fontWeight="600">{energy ? 'Kₘₐₓ (eV)' : 'I (nA)'}</text>
      <text x="310" y="20" textAnchor="end">{energy ? 'f (THz)' : 'Uᵣ (V)'}</text>
      {(energy ? [-6, -3, 0, 3, 6] : [0, high / 2, high]).map(v => <g key={v}>
        <path d={`M46 ${Y(v)}H310`} stroke={v ? 'var(--border)' : muted} />
        <text x="39" y={Y(v) + 4} textAnchor="end">{v}</text>
      </g>)}
      {(energy ? [0, 600, 1200, 1800] : [0, 1, 2, 3, 4, 5, 6]).map(v => <g key={v}>
        <path d={`M${X(v)} 32V210`} stroke={v ? 'var(--border)' : muted} />
        <text x={X(v)} y="228" textAnchor="middle">{v}</text>
      </g>)}
    </g>
    <path d={`M${x} 32V210`} stroke={orange} strokeDasharray="4 3" />
    {energy ? <>
      <path d={`M46 ${Y(-work)}L${X(threshold)} ${Y(0)}`} stroke={blue} strokeWidth="2" strokeDasharray="4 4" />
      <circle cx="46" cy={Y(-work)} r="3.8" fill={blue} />
      <text x="56" y={Y(-work) + 5} fill={blue}>−Φ</text>
      <path d={`M${X(threshold)} ${Y(0)}L310 ${Y(eVPerTHz * 1800 - work)}`} stroke={blue} strokeWidth="2.7" />
      <circle cx={X(threshold)} cy={Y(0)} r="4" fill="var(--icon-teal)" />
      <text x={X(threshold) + 4} y={Y(0) + 17} fill="var(--icon-teal)">f₀</text>
    </> : <path d={`M46 ${Y(saturation)}L${X(kinetic ?? 0)} 210H310`} stroke={blue} strokeWidth="2.7" fill="none" />}
    {value !== null && <circle cx={x} cy={Y(value)} r="5" fill={orange} stroke="var(--surface)" strokeWidth="1.5" />}
    <text x="174" y="250" fill={muted} textAnchor="middle">{energy ? 'Kₘₐₓ = hf − Φ' : kinetic ? 'I = Iₛ max(0, 1 − Uᵣ/U₀)' : 'I = 0'}</text>
  </svg>
}

export function PhotoelectricLab({ setup, change, record, full }: Bench<Photoelectric>) {
  const clock = useLabClock(setup.time, animationDuration)
  const [preview, setPreview] = useState<Photoelectric | null>(null)
  const s = preview ?? { ...setup, time: clock.time }
  const { work, threshold, photons, kinetic, stopping, current } = photocell(s)
  const status = !s.power ? 'Dark' : kinetic === null ? 'Below' : !kinetic ? 'Edge' :
    !current ? 'Return' : s.reverse ? 'Partial' : 'Collect'

  function reset(patch: Partial<Photoelectric>) {
    clock.seek(0)
    change({ ...setup, ...patch, time: 0 })
  }
  function dial(key: Dial, y: number, min: number, max: number, precision: number) {
    const frequency = key === 'frequency'
    const x = 40 + (s[key] - min) * 206 / (max - min)
    function adjust(e: PointerEvent<SVGGElement>) {
      if (!e.isPrimary || e.button !== 0) return
      const svg = e.currentTarget.ownerSVGElement!
      const at = (event: { clientX: number; clientY: number }) => {
        const fraction = clamp((position(svg, event).x - 40) / 206, 0, 1)
        return Number((min + fraction * (max - min)).toFixed(precision))
      }
      let value = at(e)
      clock.pause()
      setPreview({ ...s, [key]: value, time: 0 })
      drag(e, event => {
        value = at(event)
        setPreview({ ...s, [key]: value, time: 0 })
      }, cancel => {
        setPreview(null)
        if (!cancel && value !== s[key]) reset({ [key]: value })
      })
    }
    return <g className="lab-grab" onPointerDown={adjust} transform={`translate(0 ${y})`}>
      <rect x="26" y="-15" width="236" height="30" fill="transparent" />
      <text x="12" y="5" fill={muted}>{frequency ? 'f' : 'Uᵣ'}</text>
      <path d="M40 0H246" stroke="var(--border-strong)" strokeWidth="5" strokeLinecap="round" />
      <path d={`M40 0H${x}`} stroke={orange} strokeWidth="5" strokeLinecap="round" />
      <circle className={frequency ? 'photoelectric-frequency' : 'photoelectric-bias'} cx={x} r="8.5" fill={orange} />
      <circle cx={x} r="3" fill="var(--surface)" pointerEvents="none" />
      <text x="332" y="5" textAnchor="end" fill="currentColor">{frequency ? s.frequency.toFixed(0) + ' THz' : s.reverse.toFixed(2) + ' V'}</text>
    </g>
  }

  const [rate, exponent] = photons.toExponential(4).split('e')
  return <>
    <div className="lab-board photoelectric-board">
      <svg viewBox="0 0 340 260" fontSize="14">
        {dial('frequency', 19, 300, 1800, 0)}
        <rect x="26" y="76" width="288" height="96" rx="47" fill="var(--surface)" stroke="var(--border-strong)" strokeWidth="2" />
        <g fill="none" stroke={muted} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M54 124H12V202H75M87 202H328V124H287" />
          <path d="M75 185V219M87 193V211" strokeWidth="4" />
        </g>
        <rect x="52" y="89" width="13" height="70" rx="2" fill={symbol[s.metal]} />
        <rect x="276" y="89" width="11" height="70" rx="2" fill={muted} />
        <g fill="currentColor" textAnchor="middle">
          <text x="58" y="67" fontWeight="600">{s.metal}</text>
          <text x="280" y="67">{-s.reverse} V</text>
          <text x="59" y="193">+</text><text x="102" y="193">−</text>
        </g>
        <Particles s={s} />
        <g transform="translate(146 59) rotate(-39)">
          <rect x="-4" y="-9" width="41" height="18" rx="3" fill={muted} />
          <path d="M-5 -10V10M2 -9V9" stroke="var(--text-faint)" strokeWidth="3" />
        </g>
        <rect x="130" y="184" width="151" height="35" rx="6" fill="var(--surface)" stroke="var(--border-strong)" />
        <text x="205" y="207" textAnchor="middle" fill={blue} fontSize="15" fontWeight="600">I = {fixedReading(current)} nA</text>
        {dial('reverse', 241, 0, 6, 2)}
      </svg>
      <Graph s={s} />
    </div>
    <div className="lab-readout">
      <div className="lab-meter"><span>{t('lab.photoelectricFlux')}</span><strong>{photons ? <>{rate} × 10<sup>{Number(exponent)}</sup></> : 0} <small>s⁻¹</small></strong></div>
      <div className="lab-meter"><span>{t('lab.photoelectricCurrent')}</span><strong>{fixedReading(current)} <small>nA</small></strong></div>
      <div className="lab-meter"><span>{t('lab.photoelectricKinetic')}</span><strong>{kinetic === null ? '—' : fixedReading(kinetic)} <small>eV</small></strong></div>
      <div className="lab-meter"><span>{t('lab.photoelectricStop')}</span><strong>{stopping === null ? '—' : fixedReading(stopping)} <small>V</small></strong></div>
    </div>
    <div className="lab-row lab-tools">
      <select aria-label={t('lab.photoelectricMetal')} value={s.metal} onChange={e => reset({ metal: e.target.value as Photoelectric['metal'] })}>
        {metals.map(m => <option key={m} value={m}>{t(`lab.photoelectric${m}`)} ({m})</option>)}
      </select>
      <span>{t('lab.photoelectricWork')} Φ = {work.toFixed(2)} eV</span>
      <span>{t('lab.photoelectricThreshold')} f₀ = {threshold.toFixed(2)} THz</span>
      <div className="lab-spacer" />
      <select aria-label={t('lab.photoelectricGraph')} value={s.plot} onChange={e => change({ ...s, plot: e.target.value as Photoelectric['plot'] })}>
        <option value="energy">Kₘₐₓ–f</option><option value="current">I–Uᵣ</option>
      </select>
    </div>
    <div className="lab-row lab-tools">
      <Field name={t('lab.photoelectricFrequency')} value={s.frequency} min={300} max={1800} step={10} unit="THz" onChange={frequency => reset({ frequency })} />
      <Field name={t('lab.photoelectricPower')} value={s.power} min={0} max={100} step={1} unit="µW" onChange={power => reset({ power })} />
      <Field name={t('lab.photoelectricReverse')} value={s.reverse} min={0} max={6} step={0.01} unit="V" onChange={reverse => reset({ reverse })} />
    </div>
    <div className="lab-row lab-bottom">
      <button className="lab-primary" disabled={!s.power} onClick={clock.playing ? clock.pause : clock.play}>
        {clock.playing ? <Pause /> : <Play />}{t(clock.playing ? 'lab.pause' : 'lab.photoelectricRun')}
      </button>
      <button title={t('lab.rewind')} aria-label={t('lab.rewind')} onClick={() => reset({})}><SkipBack /></button>
      <input type="range" min={0} max={animationDuration} step={0.01} value={s.time} disabled={!s.power}
        aria-label={t('lab.photoelectricTime')} onChange={e => clock.seek(e.target.valueAsNumber)} />
      <b>{t(`lab.photoelectric${status}`)}</b>
      <RecordButton disabled={full} onClick={() => { clock.pause(); record(s) }} />
    </div>
  </>
}
