import { useState } from 'react'
import type { SVGProps } from 'react'
import { Pause, Play, SkipBack } from 'lucide-react'
import { collisionLimits, collisionRun } from '../../../shared/lab/collision'
import type { Collision } from '../../../shared/lab/collision'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'
import { useLabClock } from './useLabClock'
import './collision.css'

const carts = ['A', 'B'] as const
const gates = [1, 2] as const
const color = (cart: string) => cart === 'A' ? 'var(--icon-blue)' : 'var(--icon-orange)'
const X = (m: number) => 30 + 120 * m
const ticks = Array.from({ length: 51 }, (_, i) => i)
const fmt = (n: number) => Math.abs(n) < 1e-12 ? '0.000' : Math.abs(n) < 0.001 ? n.toExponential(2) : n.toFixed(3)
type Part = keyof ReturnType<typeof collisionLimits>

export function CollisionLab({ setup, change, record, full }: Bench<Collision>) {
  const [preview, setPreview] = useState<Collision | null>(null)
  const s = preview ?? setup
  const [rate, setRate] = useState(1)
  const { at, duration, impact, cmVelocity } = collisionRun(s)
  const { time, playing, play, pause, seek } = useLabClock(setup.time, duration, rate)
  const now = at(time), before = at(0)
  function update(patch: Partial<Collision>) {
    seek(0)
    change({ ...setup, ...patch, time: 0 })
  }

  function handle(key: Part, name: string): SVGProps<SVGGElement> {
    const [min, max] = collisionLimits(s)[key]
    const snap = (x: number) => clamp(Math.round(100 * x) / 100, min, max)
    return {
      className: 'lab-grab', tabIndex: 0, role: 'slider', 'aria-label': name,
      'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuenow': s[key], 'aria-valuetext': s[key] + ' m',
      onKeyDown(e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
        e.preventDefault()
        e.stopPropagation()
        update({ [key]: snap(s[key] + (e.key === 'ArrowLeft' ? -0.05 : 0.05)) })
      },
      onPointerDown(e) {
        const svg = e.currentTarget.ownerSVGElement!
        const origin = position(svg, e).x
        const start = key === 'xA' || key === 'xB' ? now[key] : s[key]
        let value = s[key]
        drag(e, event => {
          value = snap(start + (position(svg, event).x - origin) / 120)
          seek(0)
          setPreview({ ...s, [key]: value })
        }, cancel => {
          setPreview(null)
          if (!cancel && value !== s[key]) update({ [key]: value })
        })
      }
    }
  }

  return <>
    <div className="lab-row collision-mode">
      <button aria-pressed={s.restitution === 1} onClick={() => update({ restitution: 1 })}>{t('lab.collisionElastic')}</button>
      <button aria-pressed={s.restitution === 0} onClick={() => update({ restitution: 0 })}>{t('lab.collisionStick')}</button>
      <Field name={t('lab.collisionRestitution')} unit="" min={0} max={1} step={0.1} value={s.restitution} onChange={restitution => update({ restitution })} />
      <div className="lab-spacer" />
      {impact === null ? <span className="lab-muted">{t('lab.collisionMiss')}</span> :
        <button onClick={() => seek(impact)}>{t('lab.collisionImpact')} · {fmt(impact)} s</button>}
    </div>
    <svg className="lab-board" viewBox="0 0 660 170" textAnchor="middle">
      <rect x="27" y="102" width="606" height="14" rx="3" fill="var(--border-strong)" />
      <path d="M30 104H630" stroke="var(--text-muted)" strokeWidth="2" />
      {ticks.map(i => <g key={i} transform={`translate(${X(i / 10)} 116)`}>
        <circle cy="-6" r="1.2" fill="var(--surface)" />
        <path d={i % 5 ? 'M0 0v4' : 'M0 0v8'} stroke="var(--text-muted)" />
        {i % 5 === 0 && <text y="22" fill="var(--text-muted)" fontSize="12">{i / 10}{i === 50 && ' m'}</text>}
      </g>)}
      {gates.map(id => {
        const key = `gate${id}` as const
        return <g key={id} {...handle(key, t('lab.collisionGate') + ' ' + id)} data-gate={id}
          transform={`translate(${X(s[key])} 21)`} color="var(--icon-teal)">
          <rect x="-20" y="-14" width="40" height="95" fill="transparent" />
          <path d="M-13 80V11h26v69" fill="none" stroke="var(--border-strong)" strokeWidth="4" />
          <path d="M0 11V81" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" />
          <rect x="-20" y="-13" width="40" height="25" rx="5" stroke="currentColor" fill="var(--surface)" />
          <circle cx="-12" r="3" fill={now.gate(s[key]) ? 'currentColor' : 'var(--border-strong)'} />
          <text x="4" y="5" fontWeight="600" fill="currentColor">G{id}</text>
        </g>
      })}
      {carts.map(id => {
        const key = `x${id}` as const
        const v = now[`velocity${id}`]
        const width = 10 + Math.min(34, Math.abs(v) * 11)
        return <g key={id} color={color(id)} transform={`translate(${X(now[key])} 85)`}>
          {Math.abs(v) > 1e-9 && <g transform={`translate(0 -37) scale(${Math.sign(v)} 1)`} fill="currentColor">
            <path d={`M${-width / 2} 0h${width - 5}`} stroke="currentColor" strokeWidth="3" />
            <path d={`M${width / 2} 0l-8 -5v10Z`} />
          </g>}
          <g {...handle(key, t('lab.collisionCart') + ' ' + id)} data-cart={id}>
            <path d="M0 -11V-27M-24 3H24" stroke="var(--text-muted)" strokeWidth="5" />
            <rect x="-21" y="-13" width="42" height="28" rx="5" fill="currentColor" />
            <path d="M-16 8H16M-16 -8H16" stroke="white" strokeOpacity=".45" strokeWidth="2" />
            <text y="5" fill="var(--surface)" fontWeight="bold">{id}</text>
          </g>
        </g>
      })}
      <g fill="var(--icon-teal)" color="var(--icon-teal)">
        <path d={`M${X(before.center)} 146H${X(now.center)}`} stroke="currentColor" strokeDasharray="3 3" />
        <path d={`M${X(now.center)} 140l-6 10h12Z`} />
        <text x={clamp(X(now.center), 81, 579)} y="164">{t('lab.collisionCenter')} · {now.center.toFixed(2)} m</text>
      </g>
    </svg>
    <div className="lab-arms collision-gates">
      {gates.map(id => {
        const x = s[`gate${id}`], pass = now.gate(x)
        return <div key={id}><b>G{id} · {x.toFixed(2)} m</b> {pass ?
          <span style={{ color: color(pass.cart) }}>{pass.cart} · {fmt(pass.time)} s · {fmt(pass.velocity)} m/s</span> : '—'}</div>
      })}
    </div>
    <div className="lab-row lab-bottom">
      <button className="lab-primary" disabled={!duration} onClick={playing ? pause : play}>
        {playing ? <Pause /> : <Play />}{t(playing ? 'lab.pause' : !time ? 'lab.collisionLaunch' : time >= duration ? 'lab.collisionReplay' : 'lab.resume')}
      </button>
      <button title={t('lab.rewind')} aria-label={t('lab.rewind')} onClick={() => seek(0)}><SkipBack /></button>
      <select aria-label={t('lab.speed')} value={rate} onChange={e => setRate(Number(e.target.value))}>
        {[0.25, 0.5, 1, 2, 4].map(n => <option key={n} value={n}>{n}×</option>)}
      </select>
      <input type="range" aria-label={t('lab.clock')} min={0} max={duration} step="any" value={time} disabled={!duration}
        onChange={e => seek(e.target.valueAsNumber)} />
      <span>{fmt(time)} s</span>
      <RecordButton disabled={full} onClick={() => { pause(); record({ ...setup, time }) }} />
    </div>
    <div className="lab-arms">
      {carts.map(id => {
        const v = now[`velocity${id}`], p = s[`mass${id}`] * v
        return <div key={id}>
          <div className="lab-row">
            <b style={{ color: color(id) }}>{id}</b>
            <Field name={t('lab.collisionMass') + ' ' + id} unit="kg" value={s[`mass${id}`]} min={0.1} max={5} step={0.1}
              onChange={m => update({ [`mass${id}`]: m })} />
            <Field name={t('lab.collisionVelocity') + ' ' + id} unit="m/s" value={s[`velocity${id}`]} min={-3} max={3} step={0.1}
              onChange={v => update({ [`velocity${id}`]: v })} />
          </div>
          <div className="lab-readout lab-muted">
            x = {now[`x${id}`].toFixed(2)} m · p = {fmt(p)} kg·m/s · K = {fmt(p * v / 2)} J
          </div>
        </div>
      })}
    </div>
    <div className="collision-results">
      <table>
        <thead><tr><th /><th style={{ color: color('A') }}>vA (m/s)</th><th style={{ color: color('B') }}>vB (m/s)</th>
          <th>{t('lab.collisionMomentum')} (kg·m/s)</th><th>{t('lab.collisionEnergy')} (J)</th></tr></thead>
        <tbody>{[before, now].map((row, i) => <tr key={i}>
          <th>{t(i === 0 ? 'lab.collisionInitial' : row.struck ? 'lab.collisionAfter' : 'lab.collisionNow')}</th>
          <td>{fmt(row.velocityA)}</td><td>{fmt(row.velocityB)}</td><td>{fmt(row.momentum)}</td><td>{fmt(row.kinetic)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className="lab-row lab-muted lab-readout">
      <span>{t('lab.collisionCenter')} · v = {fmt(cmVelocity)} m/s</span><div className="lab-spacer" />
      <span>{t('lab.collisionLoss')} · {fmt(before.kinetic - now.kinetic)} J</span>
    </div>
  </>
}
