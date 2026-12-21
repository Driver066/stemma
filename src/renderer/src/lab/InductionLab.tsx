import { useState } from 'react'
import type { PointerEvent } from 'react'
import { Pause, Play, SkipBack } from 'lucide-react'
import { induced, inductionText as fmt } from '../../../shared/lab/induction'
import type { Induction } from '../../../shared/lab/induction'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'
import { useLabClock } from './useLabClock'
import './induction.css'

const blue = 'var(--icon-blue)', orange = 'var(--icon-orange)', teal = 'var(--icon-teal)'
const ticks = [-20, -10, 0, 10, 20]
type Seek = (x: number, commit: boolean) => void
const distance = (s: Induction) => 20 + (s.reverse ? -s.x : s.x)

function Vector({ y, value, label, color }: { y: number; value: number; label: string; color: string }) {
  if (!value) return null
  return <g color={color} transform={`translate(0 ${y})`}>
    <g transform={`scale(${Math.sign(value)} 1)`}>
      <path d="M-31 0H27" stroke="currentColor" strokeWidth="2.5" />
      <path d="M21 -5L33 0L21 5Z" fill="currentColor" />
    </g>
    <text x={-42 * Math.sign(value)} y="4" textAnchor="middle" fill="currentColor" fontWeight="600">{label}</text>
  </g>
}

function Apparatus({ s, seek }: { s: Induction; seek: Seek }) {
  const { velocity, force, current } = induced(s)
  const coil = s.scene === 'coil'
  const center = 295 + s.x * 10
  const leftPole = s.flipped ? '#be4342' : '#2d69b2'
  const rightPole = s.flipped ? '#2d69b2' : '#be4342'
  function pull(e: PointerEvent<SVGGElement>) {
    if (!e.isPrimary || e.button !== 0) return
    const svg = e.currentTarget.ownerSVGElement!
    const start = position(svg, e)
    let x = s.x
    seek(x, false)
    drag(e, event => {
      x = clamp(Math.round(s.x * 10 + position(svg, event).x - start.x) / 10, -20, 20)
      seek(x, false)
    }, cancel => seek(cancel ? s.x : x, !cancel))
  }
  // Show a representative winding, with the near half above the magnet.
  const windings = (front: boolean) => Array.from({ length: Math.min(7, s.turns) }, (_, i) => {
    const x = 295 + 7 * (i - (Math.min(7, s.turns) - 1) / 2)
    return <path key={i} d={`M${x} 36a17 50 0 0 ${front ? 0 : 1} 0 100`} stroke={orange}
      fill="none" strokeWidth="3.6" opacity={front ? 1 : .54} pointerEvents="none" />
  })
  return <svg viewBox="0 0 660 211">
    <path d="M295 10V174" stroke="var(--text-faint)" strokeDasharray="3 4" />
    {coil ? <>
      <path d="M42 86H548" stroke="var(--border-strong)" strokeDasharray="4 4" />
      {windings(false)}
      <text x="336" y="53" fill={orange} fontSize="13">N = {s.turns}</text>
    </> : <>
      <rect x="10" y="28" width="285" height="115" rx="3" fill={blue} opacity=".11" />
      <text x="17" y="207" fontSize="12" fill={blue}>{t(s.flipped ? 'lab.inductionIn' : 'lab.inductionOut')}</text>
      {Array.from({ length: 28 }, (_, i) => <g key={i} transform={`translate(${32 + i % 7 * 40} ${43 + Math.floor(i / 7) * 28})`}>
        <circle r="7" stroke={blue} fill="none" />
        {s.flipped ? <path d="M-4 -4L4 4M-4 4L4 -4" stroke={blue} /> : <circle r="2" fill={blue} />}
      </g>)}
    </>}
    <g transform={`translate(${center} 0)`}>
      <Vector y={18} label="v" color={teal} value={velocity} />
      <Vector y={155} label="F" color={orange} value={force} />
      <g className="lab-grab lab-inductor" onPointerDown={pull} aria-label={t(coil ? 'lab.inductionMagnet' : 'lab.inductionLoop')}>
        {coil ? <>
          <rect x="-48" y="68" width="96" height="36" rx="5" fill={leftPole} />
          <path d="M0 68H43Q48 68 48 73V99Q48 104 43 104H0Z" fill={rightPole} />
          <path d="M-43 72H43" stroke="white" strokeWidth="2" opacity=".3" />
        </> : <>
          <rect x="-50" y="36" width="100" height="100" fill={s.slotted ? 'var(--text-muted)' : 'transparent'} opacity=".75" />
          {s.slotted && [-30,-10,10,30].map(x => <path key={x} d={`M${x} 36V110`} stroke="var(--lab-paper)" strokeWidth="5" />)}
          <path d={`M${s.open ? -12 : 0} 36H-50V136H50V36H${s.open ? 12 : 0}`} stroke="currentColor" fill="none" strokeWidth="5" strokeLinejoin="round" />
          {current !== 0 && <path d="M-8 -7L7 0L-8 7Z" transform={`translate(0 136) scale(${Math.sign(current)} 1)`} fill={orange} />}
        </>}
      </g>
    </g>
    {coil && windings(true)}
    {coil && <g transform={`translate(${center} 0)`} textAnchor="middle" fill="white" fontSize="16" fontWeight="600"
      paintOrder="stroke" strokeWidth="7" strokeLinejoin="round" pointerEvents="none">
      <text x="-29" y="92" stroke={leftPole}>{s.flipped ? 'N' : 'S'}</text>
      <text x="29" y="92" stroke={rightPole}>{s.flipped ? 'S' : 'N'}</text>
    </g>}
    <path d="M95 174H495" stroke="var(--text-faint)" />
    <g textAnchor="middle" fill="var(--text-muted)" fontSize="12">
      {ticks.map(v => <g key={v} transform={`translate(${295 + v * 10} 174)`}>
        <path d="M0 0v5" stroke="var(--text-muted)" /><text y="19">{v}</text>
      </g>)}
      <text x="541" y="193">x (cm)</text>
      <path d={`M${center} 175l-5 -8h10Z`} fill="var(--accent)" />
      <text x="600" y="43">{t(coil ? 'lab.inductionRight' : 'lab.inductionFront')}</text>
      <path d="M593 61a25 25 0 1 0 14 0" fill="none" stroke={orange} strokeWidth="3" />
      {!s.open && <path d="M592 61q8 -3 16 0" stroke={orange} strokeWidth="3" fill="none" />}
      <text x="600" y="90" fontSize="15" fontWeight="600" fill="currentColor">{current ? 'I' : 'I = 0'}</text>
      {current !== 0 && <>
        <path d="M-6 -7L7 0L-6 7Z" transform={`translate(600 110) scale(${Math.sign(current)} 1)`} fill={orange} />
        <text x="600" y="136">{t(current > 0 ? 'lab.inductionCCW' : 'lab.inductionCW')}</text>
      </>}
    </g>
  </svg>
}

function Trace({ s, seek, flux }: { s: Induction; seek: Seek; flux: boolean }) {
  const x = (v: number) => 56 + 6.3 * (20 + v)
  const value = (v: number) => induced(s, v)[flux ? 'linkage' : 'emf'] * 1000
  // A dipole's maximum flux is at the centre and maximum slope at ±radius/2.
  const peakX = s.scene === 'coil' ? (flux ? 0 : 2.5) : (flux ? -10 : 0)
  const peak = Math.abs(value(peakX))
  const y = (v: number) => 70 - (peak ? 38 * value(v) / peak : 0)
  const points = s.scene === 'coil' ? Array.from({ length: 161 }, (_, i) => i / 4 - 20) :
    [-20, -5, -4.999999, 4.999999, 5, 20]
  const color = flux ? blue : orange
  const unit = flux ? 'mWb' : 'mV'
  function scrub(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0) return
    const svg = e.currentTarget
    function at(p: { clientX: number; clientY: number }) {
      return clamp(Math.round((position(svg, p).x - x(0)) / .63) / 10, -20, 20)
    }
    let v = at(e)
    seek(v, false)
    drag(e, event => { v = at(event); seek(v, false) }, cancel => seek(cancel ? s.x : v, !cancel))
  }
  return <svg className="induction-trace" viewBox="0 0 330 148" onPointerDown={scrub}>
    <g fill="var(--text-muted)" fontSize="12">
      <text x="56" y="17" fill={color} fontSize="13" fontWeight="600">{flux ? 'NΦ' : 'ε'} ({unit})</text>
      <text x="308" y="17" textAnchor="end" fill="currentColor" fontSize="14" fontWeight="600">{fmt(value(s.x))} {unit}</text>
      {ticks.map(v => <g key={v}>
        <path d={`M${x(v)} 31v78`} stroke="var(--border)" />
        <text x={x(v)} y="127" textAnchor="middle">{v}</text>
      </g>)}
      {[-1,0,1].map(i => <g key={i}>
        <path d={`M56 ${70 - 38*i}h252`} stroke={i ? 'var(--border)' : 'var(--border-strong)'} />
        {(peak > 0 || !i) && <text x="50" y={74 - 38*i} textAnchor="end">{Number((peak * i).toPrecision(3))}</text>}
      </g>)}
      <text x="308" y="144" textAnchor="end">x (cm)</text>
    </g>
    <polyline fill="none" stroke={color} strokeWidth="2.4" points={points.map(v => `${x(v)},${y(v)}`).join(' ')} />
    <path d={`M${x(s.x)} 28v85`} stroke="var(--text-muted)" strokeDasharray="3 2" />
    <circle cx={x(s.x)} cy={y(s.x)} r="5" fill={color} stroke="var(--surface)" strokeWidth="1.5" />
  </svg>
}

export function InductionLab({ setup, change, record, full }: Bench<Induction>) {
  const [rate, setRate] = useState(1)
  const clock = useLabClock(distance(setup), 40, setup.speed * rate)
  const s = { ...setup, x: (clock.time - 20) * (setup.reverse ? -1 : 1) }
  const coil = s.scene === 'coil'
  const { current, emf, force, power } = induced(s)
  function set(patch: Partial<Induction>) {
    const next = { ...s, ...patch }
    clock.seek(distance(next))
    change(next)
  }
  function seek(x: number, commit: boolean) {
    if (commit) set({ x })
    else clock.seek(distance({ ...s, x }))
  }
  return <>
    <div className="lab-row induction-options">
      <select aria-label={t('lab.inductionApparatus')} value={s.scene}
        onChange={() => set({ scene: coil ? 'frame' : 'coil', slotted: false, x: coil ? 0 : -5 })}>
        <option value="coil">{t('lab.inductionCoil')}</option>
        <option value="frame">{t('lab.inductionFrame')}</option>
      </select>
      <label><input type="checkbox" checked={s.reverse} onChange={() => set({ reverse: !s.reverse })} />{t('lab.inductionReverse')}</label>
      <label><input type="checkbox" checked={s.flipped} onChange={() => set({ flipped: !s.flipped })} />{t('lab.inductionFlip')}</label>
      <label><input type="checkbox" checked={s.open} onChange={() => set({ open: !s.open })} />{t('lab.inductionOpen')}</label>
    </div>
    <div className="lab-board induction-board">
      <Apparatus s={s} seek={seek} />
      <div className="induction-graphs">
        <Trace s={s} seek={seek} flux />
        <Trace s={s} seek={seek} flux={false} />
      </div>
    </div>
    <div className="induction-readings">
      <div>{t('lab.inductionRate')}<b>{fmt(-1000 * emf / (coil ? s.turns : 1))} mWb/s</b></div>
      <div>{t('lab.inductionCurrent')}<b>{fmt(1000 * current)} mA</b></div>
      <div>{t('lab.inductionForce')}<b>{fmt(1000 * force)} mN</b></div>
      <div>{t('lab.inductionHeat')}<b>{fmt(1000 * power)} mW</b></div>
    </div>
    <div className="lab-row lab-tools induction-options">
      <Field name={t('lab.inductionSpeed')} value={s.speed} min={0} max={40} step={1} unit="cm/s" onChange={speed => set({ speed })} />
      <Field name={t(coil ? 'lab.inductionPeak' : 'lab.inductionField')} value={s.field} min={.01} max={1} step={.01} unit="T"
        onChange={field => set({ field })} />
      <Field name={t('lab.resistance')} value={s.resistance} min={.1} max={100} step={.1} unit="Ω" onChange={resistance => set({ resistance })} />
      {coil ? <Field name={t('lab.inductionTurns')} value={s.turns} min={1} max={100} step={1} unit="" onChange={v => set({ turns: Math.round(v) })} /> :
        <label><input type="checkbox" checked={s.slotted} onChange={() => set({ slotted: !s.slotted })} />{t('lab.inductionPlate')}</label>}
    </div>
    {s.slotted && <div className="lab-muted">{t('lab.inductionPlateNote')}</div>}
    <div className="lab-row lab-bottom">
      <button className="lab-primary" disabled={!s.speed} onClick={clock.playing ? clock.pause : clock.play}>
        {clock.playing ? <Pause /> : <Play />}{t(clock.playing ? 'lab.pause' : 'lab.inductionRun')}
      </button>
      <button aria-label={t('lab.rewind')} title={t('lab.rewind')} onClick={() => set({ x: s.reverse ? 20 : -20 })}><SkipBack /></button>
      <select aria-label={t('lab.speed')} value={rate} onChange={e => setRate(Number(e.target.value))}>
        {[.25,.5,1,2].map(n => <option key={n} value={n}>{n}×</option>)}
      </select>
      <Field name={t('lab.inductionPosition')} value={Number(s.x.toFixed(3))} min={-20} max={20} step={.1} unit="cm" onChange={x => set({ x })} />
      <div className="lab-spacer" />
      <RecordButton disabled={full} onClick={() => { clock.pause(); record(s) }} />
    </div>
  </>
}
