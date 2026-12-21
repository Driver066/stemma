import { useState } from 'react'
import type { PointerEvent } from 'react'
import { ArrowLeft, Plus } from 'lucide-react'
import { exampleCycle, limits, maxStages, pistonNumber as fmt, pistonPath, processes, stage } from '../../../shared/lab/piston'
import type { Piston } from '../../../shared/lab/piston'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'
import './piston.css'

type Path = ReturnType<typeof pistonPath>
const blue = 'var(--icon-blue)', orange = 'var(--icon-orange)', teal = 'var(--icon-teal)'
const headY = (volume: number) => 204 - 40 * volume
const ticks = [0, 1, 2, 3, 4]

function Diagram({ path }: { path: Path }) {
  const { steps, current, closed } = path
  const ceiling = 100 * Math.ceil(Math.max(...steps.flatMap(r => [r.a.p, r.b.p])) / 100)
  const x = (v: number) => 46 + 84 * v
  const y = (p: number) => 215 - 176 * p / ceiling
  const curves = steps.map(({ a, b, process }) => Array.from({ length: 41 }, (_, i) => {
    const v = a.v + (b.v - a.v) * i / 40
    const p = process === 'isochoric' ? a.p + (b.p - a.p) * i / 40 : stage(a, process, v).b.p
    return [x(v), y(p)]
  }))
  const last = curves[curves.length - 1]
  const fill = closed ? curves.flat() : [[x(current.a.v), y(0)], ...last, [x(current.b.v), y(0)]]
  return <svg viewBox="0 0 410 262" role="img" aria-label={t('lab.piston.chart')}>
    <g fill="var(--text-muted)" fontSize="12">
      <text x="8" y="20">p (kPa)</text>
      <text x="382" y="253" textAnchor="end">V (L)</text>
      {ticks.map(i => {
        const p = i * ceiling / 4
        return <g key={i}>
          <path d={`M46 ${y(p)}H382 M${x(i)} 39V215`} stroke="var(--border)" fill="none" />
          <text x="38" y={y(p) + 4} textAnchor="end">{p}</text>
          <text x={x(i)} y="232" textAnchor="middle">{i}</text>
        </g>
      })}
    </g>
    <path d="M46 39V215H382" stroke="var(--text-faint)" fill="none" />
    <polygon points={fill.join(' ')} fill={closed ? teal : blue} opacity=".14" />
    {curves.map((points, i) => {
      const [x0,y0] = points[0], [x1,y1] = points[40], [cx,cy] = points[20]
      const angle = Math.atan2(points[21][1] - cy, points[21][0] - cx) * 180 / Math.PI
      return <g key={i} color={points === last ? blue : teal}>
        <polyline points={points.join(' ')} fill="none" stroke="currentColor" strokeWidth="2.5" />
        {Math.hypot(x1 - x0, y1 - y0) > 20 && <path d="M-5 -5L5 0L-5 5Z" fill="currentColor" transform={`translate(${cx} ${cy}) rotate(${angle})`} />}
        <circle cx={x0} cy={y0} r={i ? 3 : 5} fill="var(--surface)" stroke="currentColor" strokeWidth="2" />
      </g>
    })}
    <circle cx={x(current.b.v)} cy={y(current.b.p)} r="5" fill={orange} stroke="var(--surface)" strokeWidth="1.5" />
  </svg>
}

export function PistonLab({ setup, change, record, full }: Bench<Piston>) {
  const [preview, setPreview] = useState<number | null>(null)
  const s = preview === null ? setup : { ...setup, end: preview }
  const path = pistonPath(s)
  const { steps, current, total, closed, temperature } = path
  const { a, b } = current
  const fixed = s.process === 'isochoric', insulated = s.process === 'adiabatic'
  const [low, high] = limits(a, s.process)
  const stroke = headY(b.v)
  const range = high - low
  const heatRatio = range < 1e-8 ? .5 : s.process === 'isothermal'
    ? Math.log(s.end / low) / Math.log(high / low) : (s.end - low) / range
  const start = fixed ? a.p : a.v
  const changed = Math.abs(start - s.end) > 1e-8

  function adjust(event: PointerEvent<SVGGElement>, heat: boolean) {
    if (!event.isPrimary || event.button !== 0 || (heat ? insulated : fixed)) return
    const svg = event.currentTarget.ownerSVGElement!
    const begin = position(svg, event)
    let next = s.end
    function move(e: PointerEvent<SVGGElement> | globalThis.PointerEvent) {
      const point = position(svg, e)
      const ratio = clamp((point.x - 47) / 154, 0, 1)
      const target = !heat ? s.end + (begin.y - point.y) / 40 :
        s.process === 'isothermal' ? low * (high / low) ** ratio : low + ratio * range
      const scale = fixed ? 1 : 100
      next = clamp(Math.round(target * scale) / scale, low, high)
      setPreview(next)
    }
    if (heat) move(event)
    drag(event, move, cancel => {
      setPreview(null)
      if (!cancel && next !== s.end) change({ ...s, end: next })
    })
  }

  function configure(next: Piston) {
    const origin = s.path ? a : { p: next.pressure, v: next.volume }
    change({ ...next, end: clamp(next.end, ...limits(origin, next.process)) })
  }
  function add() {
    const item = `${s.process}:${s.end}`
    change({ ...s, path: s.path ? s.path + ',' + item : item,
      process: fixed ? 'isobaric' : 'isochoric', end: fixed ? b.v : b.p })
  }
  function back() {
    const { process, end } = steps[steps.length - 2]
    change({ ...s, process, end, path: s.path.split(',').slice(0, -1).join(',') })
  }
  function switchProcess(process: Piston['process']) {
    configure({ ...s, process, end: process === 'isochoric' ? a.p : fixed ? a.v : s.end })
  }
  const label = t('lab.piston.step', { n: String(steps.length) })
  return <>
    {!s.path && <div className="lab-row lab-piston-start">
      <Field name={t('lab.piston.initialV')} unit="L" min={.5} max={4} step={.1} value={s.volume} onChange={volume => configure({ ...s, volume })} />
      <Field name={t('lab.piston.initialP')} unit="kPa" min={20} max={500} step={5} value={s.pressure} onChange={pressure => configure({ ...s, pressure })} />
      <Field name={t('lab.piston.initialT')} unit="K" min={150} max={600} step={10} value={s.temperature} onChange={temperature => configure({ ...s, temperature })} />
    </div>}
    <div className="lab-row lab-piston-steps">
      <b>{label}</b>
      <select aria-label={t('lab.piston.process')} value={s.process} onChange={e => switchProcess(e.target.value as Piston['process'])}>
        {processes.map(p => <option key={p} value={p}>{t(`lab.piston.${p}`)}</option>)}
      </select>
      <Field name={t(fixed ? 'lab.piston.endP' : 'lab.piston.endV')} unit={fixed ? 'kPa' : 'L'} min={low} max={high} step={fixed ? 1 : .01}
        value={Number(fmt(s.end))} onChange={end => configure({ ...s, end })} />
      <div className="lab-spacer" />
      <button aria-label={t('lab.piston.back')} title={t('lab.piston.back')} disabled={!s.path} onClick={back}><ArrowLeft /></button>
      <button disabled={!changed || steps.length >= maxStages} onClick={add}><Plus />{t('lab.piston.next')}</button>
    </div>
    {steps.length === maxStages && <span className="lab-muted">{t('lab.piston.limit')}</span>}
    <div className="lab-board lab-cylinder">
      <svg viewBox="0 0 250 262">
        <path d="M61 28V204H187V28" fill="none" stroke="var(--border-strong)" strokeWidth="6" strokeLinejoin="round" />
        <rect x="64" y={stroke} width="120" height={204 - stroke} fill={blue} opacity=".12" />
        {Array.from({ length: 21 }, (_, i) => <circle key={i} r="2" fill={blue} opacity=".65"
          cx={73 + (i % 7) * 16 + 4 * Math.sin(i)} cy={stroke + (204 - stroke) * (.13 + Math.floor(i / 7) * .33 + .08 * Math.sin(i * 7))} />)}
        <path d={`M61 ${headY(a.v)}H187`} stroke="var(--text-faint)" strokeDasharray="4 4" />
        {ticks.slice(1).map(i => <g key={i}>
          <path d={`M190 ${headY(i)}h8`} stroke="var(--text-faint)" />
          <text x="205" y={headY(i) + 4} fontSize="12" fill="var(--text-muted)">{i} L</text>
        </g>)}
        <g className={fixed ? '' : 'lab-grab lab-piston-head'} transform={`translate(124 ${stroke})`}
          aria-label={t('lab.piston.head')} onPointerDown={e => adjust(e, false)}>
          <path d="M0 -8V-29M-21 -29H21" stroke="var(--text-muted)" strokeWidth="8" strokeLinecap="round" />
          <rect x="-60" y="-18" width="120" height="18" rx="4" fill={fixed ? 'var(--text-muted)' : blue} />
          <path d="M-12 -11h24M-12 -7h24" stroke="white" strokeWidth="2" />
        </g>
        <text x="124" y="226" textAnchor="middle" fill="var(--text-muted)" fontSize="12">
          {insulated ? 'Q = 0' : t('lab.piston.control')}
        </text>
        {!insulated && <g className="lab-grab lab-heater" aria-label={t('lab.piston.control')} onPointerDown={e => adjust(e, true)}>
          <rect x="34" y="228" width="180" height="30" fill="transparent" />
          <path d="M47 243H201" stroke="var(--border-strong)" strokeWidth="6" strokeLinecap="round" />
          <path d="M20 243h12" stroke={blue} strokeWidth="2" /><path d="M216 243h12m-6 -6v12" stroke={orange} strokeWidth="2" />
          <circle cx={47 + 154 * heatRatio} cy="243" r="8" fill={current.q < 0 ? blue : orange} stroke="var(--surface)" strokeWidth="2" />
        </g>}
      </svg>
      <Diagram path={path} />
    </div>
    <div className="lab-row lab-piston-readings" aria-live="polite">
      <b>V = {fmt(b.v)} L</b><b>p = {fmt(b.p)} kPa</b><b>T = {fmt(temperature)} K</b>
      {closed && <b style={{ color: teal }}>{t('lab.piston.closed')}</b>}
    </div>
    <table className="lab-piston-energy">
      <thead><tr><th>ΔU = Q + W</th><th>{t('lab.piston.heat')} Q</th><th>{t('lab.piston.work')} W</th><th>{t('lab.piston.energy')} ΔU</th></tr></thead>
      <tbody>{(s.path ? [current, total] : [current]).map((r,i) => <tr key={i}>
        <td>{i ? t('lab.piston.total') : label}</td><td>{fmt(r.q)} J</td><td>{fmt(r.w)} J</td><td>{fmt(r.du)} J</td>
      </tr>)}</tbody>
    </table>
    <div className="lab-row lab-bottom">
      <button onClick={() => change(exampleCycle)}>{t('lab.piston.example')}</button>
      <div className="lab-spacer" />
      <RecordButton disabled={full} onClick={() => record(s)} />
    </div>
  </>
}
