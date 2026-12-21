import { useState } from 'react'
import type { PointerEvent } from 'react'
import { Pause, Play, SkipBack } from 'lucide-react'
import { maxFrequency, standingDuration, standingWave } from '../../../shared/lab/standing'
import type { Standing } from '../../../shared/lab/standing'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'
import { useLabClock } from './useLabClock'
import './standing.css'

const left = 44, baseline = 99, height = 53
const X = (x: number) => left + 190 * x
const dial = (f: number) => 27 + 606 * (f - 0.5) / (maxFrequency - 0.5)
const blue = 'var(--icon-blue)', orange = 'var(--icon-orange)', teal = 'var(--icon-teal)'
const rounded = (value: number) => Number(value.toFixed(5))
const ticks = Array.from({ length: 31 }, (_, i) => i / 10)
const samples = Array.from({ length: 361 }, (_, i) => i / 360)

export function StandingLab({ setup, change, record, full }: Bench<Standing>) {
  const [preview, setPreview] = useState<Standing | null>(null)
  const s = preview ?? setup
  const wave = standingWave(s)
  const { modes, nearest, matched, shape, wavelength } = wave
  const duration = standingDuration(s.frequency)
  const clock = useLabClock(setup.time, standingDuration(setup.frequency), 0.5 / setup.frequency)
  const time = !matched ? 0 : preview?.time ?? clock.time
  const phase = wave.phase(time)
  const end = X(s.length), probe = X(s.probe)
  const offset = (x: number) => height * shape(x)
  const string = (factor: number) => samples.map(u =>
    `${X(s.length * u)},${baseline - offset(u * s.length) * factor}`).join(' ')
  const quarter = t('lab.standingStep')

  function commit(next: Standing) {
    clock.seek(next.time)
    change(next)
  }
  function update(patch: Partial<Standing>) {
    const next = { ...setup, ...patch, time: 0 }
    commit({ ...next, probe: Math.min(next.probe, next.length) })
  }
  // Match a rounded entry of an irrational mode frequency. The pointer also
  // snaps within six drawing units of a tick so every mode is reachable.
  function tune(frequency: number, tolerance: number) {
    const mode = modes.find(m => Math.abs(m.frequency - frequency) <= tolerance)
    return mode?.frequency ?? frequency
  }
  function slide(e: PointerEvent<SVGGElement>, key: 'length' | 'probe' | 'frequency') {
    if (e.button !== 0 || !e.isPrimary) return
    const svg = e.currentTarget.ownerSVGElement!
    const start = position(svg, e).x
    let next = setup
    clock.pause()
    function move(x: number) {
      if (key === 'frequency') {
        const f = clamp(0.5 + (x - 27) * (maxFrequency - 0.5) / 606, 0.5, maxFrequency)
        next = { ...setup, frequency: tune(+f.toFixed(2), 0.44), time: 0 }
      } else if (key === 'length') {
        const length = clamp(+(setup.length + (x - start) / 190).toFixed(2), 1, 3)
        next = { ...setup, length, probe: Math.min(length, setup.probe), time: 0 }
      } else {
        const probe = clamp((x - left) / 190, 0, setup.length)
        const marker = [...wave.nodes, ...wave.antinodes].find(p => Math.abs(probe - p) * 190 < 5)
        next = { ...setup, probe: Math.min(marker ?? +probe.toFixed(3), setup.length), time }
      }
      setPreview(next)
    }
    if (key !== 'length') move(start)
    drag(e, event => move(position(svg, event).x), cancel => {
      setPreview(null)
      if (!cancel && next !== setup) commit(next)
    })
  }
  return <>
    <div className="lab-row standing-setup">
      <label className="lab-parameter">{t('lab.standingBoundary')}
        <select value={s.free ? 'free' : 'fixed'} aria-label={t('lab.standingBoundary')}
          onChange={e => update({ free: e.target.value === 'free' })}>
          <option value="fixed">{t('lab.standingFixed')}</option>
          <option value="free">{t('lab.standingFree')}</option>
        </select>
      </label>
      <Field name={t('lab.standingLength')} min={1} max={3} step={0.01} unit="m" value={s.length}
        onChange={length => update({ length })} />
      <Field name={t('lab.standingSpeed')} min={15} max={30} step={1} unit="m/s" value={s.speed}
        onChange={speed => update({ speed })} />
    </div>
    <svg className="lab-board" viewBox="0 0 660 268" fontSize="13">
      <g fill="var(--text-muted)" textAnchor="middle">
        <text x={left} y="22">{t('lab.standingFixed')}</text>
        <text x={end} y="22">{t(s.free ? 'lab.standingFree' : 'lab.standingFixed')}</text>
        <path d="M44 99H614M44 178H614" stroke="var(--border-strong)" strokeWidth="1.5" />
        {ticks.map(x => <g key={x} transform={`translate(${X(x)} 178)`} opacity={x > s.length ? 0.45 : 1}>
          <path d={x % 0.5 ? 'M0 0v5' : 'M0 0v9'} stroke="currentColor" />
          {x % 0.5 === 0 && <text y="24">{x}{x === 3 ? ' m' : ''}</text>}
        </g>)}
      </g>
      <path d={`M${left} 178H${end}`} stroke={blue} strokeWidth="2" />
      <rect x={left - 8} y="76" width="8" height="46" rx="2" fill="var(--text-muted)" />
      {matched ? <>
        {[1,-1].map(sign => <polyline key={sign} points={string(sign)} fill="none" stroke={blue}
          strokeWidth="1.3" strokeDasharray="4 4" opacity=".5" />)}
        <polyline points={string(phase)} fill="none" stroke={blue} strokeWidth="3" />
        {wave.nodes.map(x => <circle key={x} cx={X(x)} cy={baseline} r="4.5" fill="var(--surface)" stroke={blue} strokeWidth="2" />)}
        {wave.antinodes.map(x => <path key={x} transform={`translate(${X(x)} ${baseline - offset(x)})`}
          d="M0 -5L5 0L0 5L-5 0Z" fill={orange} />)}
      </> : <>
        <polyline points={string(1)} fill="none" stroke={orange} strokeDasharray="5 4" strokeWidth="2.5" />
        <path d={s.free ? `M${end - 20} ${baseline - offset(s.length)}h40` : `M${end} 99v${-offset(s.length)}`}
          stroke={orange} strokeWidth="2" />
      </>}
      <g className="lab-grab standing-support" aria-label={t('lab.standingSupport')} onPointerDown={e => slide(e, 'length')}
        transform={`translate(${end} 0)`}>
        <rect x="-19" y="6" width="38" height="159" fill="transparent" />
        {s.free ? <>
          <path d="M0 34V164" stroke="var(--text-muted)" strokeWidth="3" />
          <circle cy={baseline - offset(s.length) * phase} r="7" stroke={teal} fill="var(--surface)" strokeWidth="3" />
        </> : <rect x="0" y="76" width="8" height="46" rx="2" fill="var(--text-muted)" />}
        <rect x="-19" y="157" width="38" height="16" rx="5" fill={teal} />
        <path d="M-12 165H12M-8 161l-4 4 4 4M8 161l4 4-4 4" fill="none" stroke="var(--surface)" strokeWidth="1.7" />
      </g>
      <g className="lab-grab" onPointerDown={e => slide(e, 'probe')}>
        <rect x={left - 10} y="174" width={end - left + 20} height="33" fill="transparent" />
        <path d={`M${probe} 39V177`} stroke={teal} strokeDasharray="4 3" pointerEvents="none" />
        {matched && <circle cx={probe} cy={baseline - offset(s.probe) * phase} r="5" stroke="var(--surface)" fill={teal} strokeWidth="2" />}
        <g className="standing-probe" transform={`translate(${probe} 176)`}>
          <title>{t('lab.standingProbe')}</title>
          <rect x="-12" y="-1" width="24" height="26" fill="transparent" />
          <path d="M0 0l-7 10h14Z" fill={teal} />
        </g>
      </g>
      <g className="lab-grab standing-dial" onPointerDown={e => slide(e, 'frequency')} aria-label={t('lab.standingSweep')}>
        <rect x="12" y="213" width="636" height="50" fill="transparent" />
        <path d="M27 230H633" stroke="var(--border-strong)" strokeWidth="5" strokeLinecap="round" />
        {modes.map(m => <path key={m.order} d={`M${dial(m.frequency)} 221v18`} stroke={teal} strokeWidth="2" />)}
        <circle cx={dial(s.frequency)} cy="230" r="9" fill={matched ? teal : orange} />
        <circle cx={dial(s.frequency)} cy="230" r="3" fill="var(--surface)" />
        <g fill="var(--text-muted)">
          <text x="22" y="256">0.5 Hz</text><text x="330" y="256" textAnchor="middle">{t('lab.standingSweep')} · {rounded(s.frequency)} Hz</text>
          <text x="638" y="256" textAnchor="end">45 Hz</text>
        </g>
      </g>
    </svg>
    <div className="lab-row lab-tools">
      <Field name={t('lab.standingFrequency')} min={0.5} max={maxFrequency} step={0.1} unit="Hz" value={rounded(s.frequency)}
        onChange={frequency => update({ frequency: tune(frequency, 0.0000051) })} />
      {modes.slice(0, 3).map(m => <button key={m.order} aria-pressed={matched && nearest.order === m.order}
        aria-label={t('lab.standingMode') + ' ' + m.order} onClick={() => update({ frequency: m.frequency })}>
        {m.order} · {rounded(m.frequency)} Hz</button>)}
      <b>λ = {rounded(wavelength)} m</b>
    </div>
    <div className="lab-row lab-tools">
      <Field name={t('lab.standingProbe')} min={0} max={s.length} step={0.01} unit="m" value={rounded(s.probe)}
        onChange={probe => commit({ ...setup, probe, time })} />
      {matched ? <>
        <b>A(x)/A = {Math.abs(shape(s.probe)).toFixed(3)}</b>
        <span style={{ color: blue }}>○ {t('lab.standingNode')} {wave.nodes.length}</span>
        <span style={{ color: orange }}>◆ {t('lab.standingAntinode')} {wave.antinodes.length}</span>
        <span>{t('lab.standingHarmonic')} {nearest.harmonic}</span>
      </> : <>
        <b style={{ color: orange }}>{t('lab.standingTrial')}</b>
        <span>{t(s.free ? 'lab.standingSlope' : 'lab.standingDeflection')} {Number((100 * wave.residual).toPrecision(4))}%</span>
        <button onClick={() => update({ frequency: nearest.frequency })}>{t('lab.standingTune')} {rounded(nearest.frequency)} Hz</button>
      </>}
    </div>
    <div className="lab-row lab-bottom">
      <button className="lab-primary" disabled={!matched} onClick={clock.playing ? clock.pause : clock.play}>
        {clock.playing ? <Pause /> : <Play />}{t(clock.playing ? 'lab.pause' : 'lab.standingPlay')}
      </button>
      <button title={t('lab.rewind')} aria-label={t('lab.rewind')} disabled={!matched} onClick={() => clock.seek(0)}><SkipBack /></button>
      <button title={quarter} aria-label={quarter} disabled={!matched || time >= duration}
        onClick={() => clock.seek(Math.min(duration, time + 0.25 / s.frequency))}>+T/4</button>
      <span className="lab-muted">{t('lab.standingScale')}</span>
      <input type="range" className="standing-time" disabled={!matched} aria-label={t('lab.standingTime')}
        min={0} max={duration} step="any" value={time} onChange={e => clock.seek(e.currentTarget.valueAsNumber)} />
      <span>{time.toFixed(4)} s</span>
      <RecordButton disabled={full} onClick={() => { clock.pause(); record({ ...setup, time }) }} />
    </div>
  </>
}
