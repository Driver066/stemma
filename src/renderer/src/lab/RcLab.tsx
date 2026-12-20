import { useState } from 'react'
import type { PointerEvent } from 'react'
import { Pause, Play, SkipBack } from 'lucide-react'
import { flipSwitch, rcText, timeConstant, transient } from '../../../shared/lab/rc'
import type { Rc } from '../../../shared/lab/rc'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'
import { useLabClock } from './useLabClock'
import './rc.css'

const blue = 'var(--icon-blue)', orange = 'var(--icon-orange)'
const ticks = [0, 1, 2, 3, 4, 5]
const left = 51, span = 266

function Traces({ s, seek }: { s: Rc; seek: (time: number, commit: boolean) => void }) {
  const tau = timeConstant(s), duration = tau * 5
  const x = (time: number) => left + span * time / duration
  const amplitude = s.source / s.resistance
  const traces = [
    { key: 'voltage', color: blue, name: 'Uᴄ', unit: 'V', top: 30, high: s.source, low: 0 },
    { key: 'current', color: orange, name: 'I', unit: 'mA', top: 130, high: s.charging ? amplitude : 0, low: s.charging ? 0 : -amplitude }
  ] as const
  function scrub(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0) return
    const svg = e.currentTarget
    const at = (event: { clientX: number; clientY: number }) =>
      Math.round(clamp((position(svg, event).x - left) / span, 0, 1) * 500) / 500 * duration
    let time = at(e)
    seek(time, false)
    drag(e, event => { time = at(event); seek(time, false) }, cancel => seek(cancel ? s.time : time, !cancel))
  }
  return <svg className="rc-traces" viewBox="0 0 334 226" role="slider" tabIndex={0}
    aria-label={t('lab.rcTime')} aria-valuemin={0} aria-valuemax={duration} aria-valuenow={s.time}
    aria-valuetext={rcText(s.time) + ' s'} onPointerDown={scrub} onKeyDown={e => {
      const delta = e.key === 'ArrowLeft' ? -tau / 10 : e.key === 'ArrowRight' ? tau / 10 : 0
      if (!delta && e.key !== 'Home' && e.key !== 'End') return
      e.preventDefault()
      seek(e.key === 'Home' ? 0 : e.key === 'End' ? duration : clamp(s.time + delta, 0, duration), true)
    }}>
    {ticks.map(i => <g key={i}>
      <path d={`M${x(i * tau)} 30v60m0 40v60`} stroke={i === 1 ? 'var(--icon-teal)' : 'var(--border)'} strokeDasharray={i === 1 ? '4 3' : undefined} />
      <text x={x(i * tau)} y="211" textAnchor="middle" fontSize="13" fill={i === 1 ? 'var(--icon-teal)' : 'var(--text-muted)'}>{i ? i + 'τ' : 0}</text>
    </g>)}
    {traces.map(({ key, color, name, unit, top, high, low }) => {
      const y = (value: number) => top + 60 * (high - value) / (high - low)
      const value = transient(s)[key]
      const curve = (end: number) => Array.from({ length: 81 }, (_, i) => {
        const time = end * i / 80
        return x(time) + ',' + y(transient(s, time)[key])
      }).join(' ')
      return <g key={key}>
        <path d={`M317 ${top}H${left}v60H317`} fill="none" stroke="var(--border-strong)" />
        <g fill="var(--text-muted)" textAnchor="end" fontSize="12">
          <text x="45" y={top + 4}>{Number(high.toPrecision(3))}</text><text x="45" y={top + 64}>{Number(low.toPrecision(3))}</text>
        </g>
        <text x={left} y={top - 11} fontWeight="600" fontSize="14" fill={color}>{name} ({unit})</text>
        <text x="317" y={top - 11} fontSize="16" fontWeight="600" textAnchor="end" fill="currentColor">{rcText(value)} {unit}</text>
        <polyline points={curve(duration)} fill="none" stroke={color} strokeWidth="2" strokeDasharray="4 4" opacity=".65" />
        <polyline points={curve(s.time)} fill="none" stroke={color} strokeWidth="2.6" />
        <path d={`M${x(s.time)} ${top - 3}v66`} stroke="var(--text-muted)" strokeWidth="1.5" />
        <circle cx={x(s.time)} cy={y(value)} r="5" fill={color} stroke="var(--lab-paper)" strokeWidth="1.5" />
      </g>
    })}
  </svg>
}

export function RcLab({ setup, change, record, full }: Bench<Rc>) {
  const [preview, setPreview] = useState<number | null>(null)
  const scale = timeConstant(setup)
  const clock = useLabClock(setup.time, 5 * scale, scale)
  const s = preview === null ? { ...setup, time: clock.time } : { ...setup, resistance: preview, time: 0 }
  const { voltage, current } = transient(s)
  const tau = timeConstant(s)
  const wiper = 151 + Math.log10(s.resistance) * 47
  const color = (active: boolean) => active ? 'currentColor' : 'var(--text-faint)'
  function reset(patch: Partial<Rc>) {
    clock.seek(0)
    change({ ...setup, ...patch, time: 0 })
  }
  function seek(time: number, commit: boolean) {
    clock.seek(time)
    if (commit) change({ ...setup, time })
  }
  function pull(e: PointerEvent<SVGGElement>) {
    if (!e.isPrimary || e.button !== 0) return
    const svg = e.currentTarget.ownerSVGElement!
    const at = (event: { clientX: number; clientY: number }) =>
      Math.round(100 * 10 ** clamp((position(svg, event).x - 151) / 47, 0, 2)) / 100
    let resistance = at(e)
    clock.pause()
    setPreview(resistance)
    drag(e, event => { resistance = at(event); setPreview(resistance) }, cancel => {
      setPreview(null)
      if (!cancel && resistance !== s.resistance) reset({ resistance })
    })
  }
  function toggle() {
    const running = clock.playing
    reset(flipSwitch(s))
    if (running) clock.play()
  }
  return <>
    <div className="lab-board rc-board">
      <svg viewBox="0 0 308 226">
        <g fill="none" strokeWidth="2.5" strokeLinejoin="round">
          <path d="M80 62H25V119M25 132V189H80" stroke={color(s.charging)} />
          <path d="M80 126V189" stroke={color(!s.charging)} />
          <path d="M80 189H276V151M276 133V94H245l-8 -10 -13 20 -13 -20 -13 20 -13 -20 -13 20 -13 -20 -8 10H122" stroke="currentColor" />
          <path d="M7 119H43M16 132H34" stroke={color(s.charging)} strokeWidth="3.5" />
          <path d="M253 133H299M253 151H299" stroke={blue} strokeWidth="3.5" />
        </g>
        <g fill="currentColor" fontSize="14" textAnchor="middle">
          <text x="33" y="44">{rcText(s.source)} V</text>
          <text x="39" y="111">+</text><text x="80" y="46">A</text><text x="61" y="132">B</text>
          <text x="198" y="30">{s.resistance} kΩ</text>
          <text x="243" y="147" textAnchor="end">{s.capacitance} μF</text>
          <text x="12" y="214" textAnchor="start" fill={blue}>U₀ = {rcText(s.initial)} V</text>
          <text x="296" y="214" textAnchor="end" fill="var(--icon-teal)">τ = {rcText(tau)} s</text>
        </g>
        <g fill={blue} opacity={voltage / s.source}>
          <rect x="254" y="135" width="44" height="14" opacity=".18" />
          {[263, 289].map(x => <g key={x} textAnchor="middle">
            <text x={x} y="126">+</text><text x={x} y="165">−</text>
          </g>)}
        </g>
        <g fill="currentColor"><circle cx="80" cy="189" r="4" />
          {current !== 0 && <path d="M-9 0L7 -6V6Z" fill={orange} transform={`translate(178 189) scale(${current > 0 ? 1 : -1} 1)`} />}
        </g>
        <g className="rc-switch" role="button" tabIndex={0}
          aria-label={t(s.charging ? 'lab.rcSwitchToDischarge' : 'lab.rcSwitchToCharge')}
          onClick={toggle} onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle() }
          }}>
          <rect x="52" y="36" width="85" height="108" fill="transparent" />
          <circle cx="80" cy={s.charging ? 62 : 126} r="13" fill="var(--icon-teal)" opacity=".18" />
          <line x1="122" y1="94" x2="80" y2={s.charging ? 62 : 126} stroke="var(--icon-teal)" strokeWidth="5" />
          <circle cx="80" cy="62" r="5" fill={color(s.charging)} />
          <circle cx="80" cy="126" r="5" fill={color(!s.charging)} />
          <circle cx="122" cy="94" r="6" fill="var(--icon-teal)" />
        </g>
        <g className="lab-grab" aria-label={t('lab.rcWiper')} onPointerDown={pull}>
          <rect x="140" y="33" width="116" height="52" fill="transparent" />
          <path d="M151 51H245" stroke="var(--border-strong)" strokeWidth="4" strokeLinecap="round" />
          <g transform={`translate(${wiper} 51)`} fill="var(--accent)">
            <path d="M-1.5 0V19H-6L0 28L6 19H1.5V0Z" />
            <circle r="8" /><circle r="3" fill="var(--surface)" />
          </g>
        </g>
      </svg>
      <Traces s={s} seek={seek} />
    </div>
    <div className="lab-row lab-tools">
      <Field name={t('lab.rcSupply')} value={s.source} min={1} max={24} step={1} unit="V"
        onChange={source => reset({ source, initial: s.charging ? 0 : source })} />
      <Field name={t('lab.resistance')} value={s.resistance} min={1} max={100} step={1} unit="kΩ"
        onChange={resistance => reset({ resistance })} />
      <Field name={t('lab.rcCapacitance')} value={s.capacitance} min={10} max={1000} step={10} unit="μF"
        onChange={capacitance => reset({ capacitance })} />
    </div>
    <div className="lab-row lab-tools">
      <button onClick={() => reset({ charging: true, initial: 0 })}>{t('lab.rcEmpty')}</button>
      <button onClick={() => reset({ charging: false, initial: s.source })}>{t('lab.rcFull')}</button>
      <div className="lab-spacer" />
      <b>{s.charging ? 'A' : 'B'} · {t(s.charging ? 'lab.rcCharge' : 'lab.rcDischarge')}</b>
      <span className="lab-muted">{t('lab.rcScale')}</span>
    </div>
    <div className="lab-row lab-bottom">
      <button className="lab-primary" onClick={clock.playing ? clock.pause : clock.play}>
        {clock.playing ? <Pause /> : <Play />}{t(clock.playing ? 'lab.pause' : 'lab.rcRun')}
      </button>
      <button title={t('lab.rewind')} aria-label={t('lab.rewind')} onClick={() => seek(0, true)}><SkipBack /></button>
      <button onClick={() => seek(tau, true)}>1 τ</button>
      <b>t = {rcText(s.time)} s</b>
      <div className="lab-spacer" />
      <RecordButton disabled={full} onClick={() => { clock.pause(); record(s) }} />
    </div>
  </>
}
