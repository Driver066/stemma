import { useEffect, useMemo, useState } from 'react'
import type { PointerEvent } from 'react'
import { Pause, Play, SkipBack } from 'lucide-react'
import { swing } from '../../../shared/lab/pendulum'
import type { Pendulum } from '../../../shared/lab/pendulum'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'

const rad = Math.PI / 180
const arms = ['A', 'B'] as const
const xy = (r: number, a: number) => [r * Math.sin(a * rad), r * Math.cos(a * rad)]
const arc = (r: number, a: number) => `M${xy(r, -a)} A${r},${r} 0 0 0 ${xy(r, a)}`
const ticks = Array.from({ length: 35 }, (_, i) => (i - 17) * 5)

export function PendulumLab({ setup, change, record, full }: Bench<Pendulum>) {
  const [preview, setPreview] = useState<Pendulum | null>(null)
  const s = preview ?? setup
  const [time, setTime] = useState(0)
  const [running, run] = useState(false)
  const [speed, setSpeed] = useState(1)
  const motions = useMemo(() => [
    swing(s.angleA, s.lengthA, s.gravity), swing(s.angleB, s.lengthB, s.gravity)
  ], [s.angleA, s.angleB, s.lengthA, s.lengthB, s.gravity])
  const longest = Math.max(...motions.map(m => m.T ?? 0))
  const limit = longest * 10
  useEffect(() => {
    if (!running) return
    let last = performance.now(), frame: number
    function tick(now: number) {
      const dt = document.hidden ? 0 : Math.min(100, Math.max(0, now - last)) / 1000
      last = now
      setTime(v => Math.min(limit, v + dt * speed))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [running, speed, limit])
  useEffect(() => { if (time >= limit) run(false) }, [time, limit])

  function rewind() { run(false); setTime(0) }
  function update(next: Pendulum) { rewind(); change(next) }
  const scale = 130 / Math.max(s.lengthA, s.lengthB)
  function pull(e: PointerEvent<SVGGElement>, i: number) {
    const svg = e.currentTarget.ownerSVGElement!
    const key = i ? 'angleB' : 'angleA'
    const begin = position(svg, e)
    const [x, y] = xy(scale * (i ? s.lengthB : s.lengthA), motions[i].at(time))
    let next = s
    drag(e, event => {
      const p = position(svg, event)
      const angle = Math.round(Math.atan2(x + p.x - begin.x, y + p.y - begin.y) / rad)
      next = { ...s, [key]: clamp(angle, -85, 85) }
      rewind()
      setPreview(next)
    }, cancel => {
      setPreview(null)
      if (!cancel && next !== s) update(next)
    })
  }
  const windowSize = Math.max(1, 3 * longest)
  const start = Math.max(0, time - windowSize)
  const elapsed = time - start
  return <>
    <svg className="lab-board lab-pendula" viewBox="0 0 660 268">
      <rect x="56" y="12" width="548" height="7" rx="3" fill="var(--border-strong)" />
      {arms.map((arm, i) => {
        const r = s[`length${arm}`] * scale, a = s[`angle${arm}`]
        const [x, y] = xy(r, motions[i].at(time))
        const color = i ? 'var(--icon-orange)' : 'var(--icon-blue)'
        const trace = !a || !time ? [] : Array.from({ length: 181 }, (_, k) => {
          const dt = elapsed * k / 180
          return `${60 + dt / windowSize * 584},${222 - 23 * motions[i].at(start + dt) / a}`
        })
        return <g key={arm} color={color}>
          <g transform={`translate(${i ? 495 : 165} 20)`}>
            <path d={arc(147, 85)} fill="none" stroke="var(--border-strong)" />
            {ticks.map(n => <path key={n} d={`M${xy(147, n)}L${xy(n % 15 ? 150 : 154, n)}`} stroke="var(--text-faint)" />)}
            <path d="M0 0V148" stroke="var(--text-faint)" strokeDasharray="3 4" />
            <path d={arc(r, 85)} fill="none" stroke="var(--text-faint)" strokeDasharray="2 5" opacity=".65" />
            {a !== 0 && <>
              <path d={arc(r, Math.abs(a)) + ' L0 0Z'} fill="currentColor" opacity=".085" />
              <path d={arc(r, Math.abs(a))} stroke="currentColor" strokeWidth="2" fill="none" opacity=".6" />
              <path d={`M0 0L${xy(r, a)}`} stroke="currentColor" strokeDasharray="4 4" />
            </>}
            <line x2={x} y2={y} stroke="var(--text)" strokeWidth="1.8" />
            <circle r="5" fill="var(--text-muted)" /><circle r="2" fill="var(--surface)" />
            <g className="lab-grab lab-bob" transform={`translate(${x} ${y})`} onPointerDown={e => pull(e, i)}>
              <circle r="21" fill="currentColor" opacity=".15" />
              <circle r="16" fill="currentColor" />
              <circle r="5" cx="-6" cy="-7" fill="white" opacity=".2" />
              <text y="5" textAnchor="middle" fill="var(--surface)" fontWeight="bold">{arm}</text>
            </g>
          </g>
          {trace.length > 0 && <polyline points={trace.join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray={i ? '5 3' : undefined} />}
        </g>
      })}
      <path d="M60 192V249H644M60 222H644" fill="none" stroke="var(--border-strong)" />
      <g fill="var(--text-muted)" fontSize="13"><text x="8" y="226">θ/θ₀</text>
        <text x="60" y="264">{start.toFixed(1)} s</text><text x="644" y="264" textAnchor="end">{(start + windowSize).toFixed(1)} s</text></g>
    </svg>
    <div className="lab-arms">
      {arms.map((arm, i) => {
        const a = `angle${arm}` as const, l = `length${arm}` as const
        const { T } = motions[i]
        const predicted = 2 * Math.PI * Math.sqrt(s[l] / s.gravity)
        return <div key={arm}>
          <div className="lab-row">
            <b style={{ color: i ? 'var(--icon-orange)' : 'var(--icon-blue)' }}>{arm}</b>
            <Field name={t('lab.angle') + ' ' + arm} unit="°" value={s[a]} min={-85} max={85} step={1} onChange={v => update({ ...s, [a]: v })} />
            <Field name={t('lab.length') + ' ' + arm} unit="m" value={s[l]} min={0.1} max={3} step={0.1} onChange={v => update({ ...s, [l]: v })} />
          </div>
          <div className="lab-readout">{t('lab.period')} <b>{!T ? t('lab.still') : time >= T ? T.toFixed(4) + ' s' : '—'}</b>
            {T && <> · {t('lab.swings')} {Math.floor(time / T + 1e-10)}</>}</div>
          <div className="lab-muted">{t('lab.prediction')} {predicted.toFixed(4)} s
            {T && time >= T && ` (+${((T / predicted - 1) * 100).toFixed(2)}%)`}</div>
        </div>
      })}
    </div>
    <div className="lab-row lab-bottom">
      <button className="lab-primary" disabled={!longest} onClick={() => { if (time >= limit) setTime(0); run(!running) }}>
        {running ? <Pause /> : <Play />}{t(running ? 'lab.pause' : time > 0 && time < limit ? 'lab.resume' : 'lab.release')}
      </button>
      <button title={t('lab.rewind')} aria-label={t('lab.rewind')} onClick={rewind}><SkipBack /></button>
      <select aria-label={t('lab.speed')} value={speed} onChange={e => setSpeed(Number(e.target.value))}>
        {[0.25, 0.5, 1, 2, 4].map(n => <option key={n} value={n}>{n}×</option>)}
      </select>
      <span aria-label={t('lab.clock')}>{time.toFixed(2)} s</span>
      <div className="lab-spacer" />
      <Field name={t('lab.gravity')} value={s.gravity} min={1} max={30} step={0.01} unit="m/s²" onChange={gravity => update({ ...s, gravity })} />
      <RecordButton disabled={full || !longest || time < longest} onClick={() => record(s)} />
    </div>
  </>
}
