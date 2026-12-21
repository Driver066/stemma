import { useMemo, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { field, fieldText, sampleField } from '../../../shared/lab/field'
import type { Field as FieldSetup } from '../../../shared/lab/field'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'
import './field.css'

const scale = 94
const X = (x: number) => 330 + scale * x
const Y = (y: number) => 164 - scale * y
const teal = 'var(--icon-teal)'
const color = (q: number) => q > 0 ? 'var(--icon-orange)' : q < 0 ? 'var(--icon-blue)' : 'var(--text-muted)'
const ticks = Array.from({ length: 13 }, (_, i) => (i - 6) / 2)
const levels = [-48, -24, -12, -6, -3, 0, 3, 6, 12, 24, 48]
const arrow = 'M-8 0H8M3 -4L8 0L3 4'

// Interpolate crossings on the edges of a 5 cm grid. In a saddle cell, use
// the centre's sign to pair edges instead of connecting across the saddle.
function contours(s: FieldSetup) {
  const grid = Array.from({ length: 61 }, (_, j) =>
    Array.from({ length: 121 }, (_, i) => sampleField(s, (i - 60) / 20, (30 - j) / 20).v))
  const paths = levels.map(() => '')
  for (let j = 0; j < 60; j++) for (let i = 0; i < 120; i++) {
    const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i]
    if (a == null || b == null || c == null || d == null) continue
    const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d)
    for (let k = 0; k < levels.length; k++) {
      const v = levels[k]
      if (v < lo || v >= hi) continue
      const points: string[] = []
      const point = (x: number, y: number) => points.push(
        X((i + x - 60) / 20).toFixed(2) + ',' + Y((30 - j - y) / 20).toFixed(2))
      if ((a > v) !== (b > v)) point((v - a) / (b - a), 0)
      if ((b > v) !== (c > v)) point(1, (v - b) / (c - b))
      if ((c > v) !== (d > v)) point((v - d) / (c - d), 1)
      if ((d > v) !== (a > v)) point(0, (v - a) / (d - a))
      if (points.length === 4 && ((a + b + c + d) / 4 > v) !== (a > v)) points.push(points.shift()!)
      for (let n = 0; n < points.length; n += 2) paths[k] += `M${points[n]}L${points[n + 1]}`
    }
  }
  return paths.map((d, i) => <path key={i} d={d} fill="none" stroke={levels[i] ? color(levels[i]) : teal}
    strokeWidth={levels[i] ? 1.4 : 2.5} opacity={levels[i] ? .6 : .95} />)
}

function arrows(s: FieldSetup) {
  const paths = []
  for (let j = -5; j <= 5; j++) for (let i = -10; i <= 10; i++) {
    const x = 3 * i / 10, y = 3 * j / 10
    const { a, b, angle } = sampleField(s, x, y)
    if (angle == null || Math.min(a.r, b.r) < .26) continue
    paths.push(<path key={i + ',' + j} d={arrow} transform={`translate(${X(x)} ${Y(y)}) rotate(${-angle})`} />)
  }
  return <g fill="none" stroke="var(--text-muted)" strokeWidth="1.6" opacity=".48">{paths}</g>
}

type Pin = 'a' | 'b' | 'p'
const pins = ['a', 'b', 'p'] as const
const charge = { a: 'qa', b: 'qb', p: 'q' } as const
const names = { a: 'lab.fieldChargeA', b: 'lab.fieldChargeB', p: 'lab.fieldProbe' } as const

function Meter({ label, value, unit, angle }: { label: string; value: number | null; unit: string; angle?: number | null }) {
  return <div className="lab-meter">
    <span>{label}</span>
    <strong>{fieldText(value)} <small>{unit}</small></strong>
    {angle != null && <small> · {fieldText(angle)}°</small>}
  </div>
}

export function FieldLab({ setup, change, record, full }: Bench<FieldSetup>) {
  const [preview, setPreview] = useState<FieldSetup | null>(null)
  const s = preview ?? setup
  const m = sampleField(s)
  const { ax, ay, bx, by, qa, qb, px, py } = s
  const tip = Math.min(41, 162 - Math.abs(py) * scale)
  const map = useMemo(() => s.vectors && arrows(s), [ax, ay, bx, by, qa, qb, s.vectors])
  const lines = useMemo(() => s.contours && contours(s), [ax, ay, bx, by, qa, qb, s.contours])

  function move(pin: Pin, dx: number, dy: number) {
    const x = `${pin}x` as const, y = `${pin}y` as const
    return { ...s, [x]: clamp(Number((s[x] + dx).toFixed(5)), -3, 3),
      [y]: clamp(Number((s[y] + dy).toFixed(5)), -1.5, 1.5) }
  }

  function pull(e: PointerEvent<SVGGElement>, pin: Pin) {
    const svg = e.currentTarget.ownerSVGElement!
    const begin = position(svg, e)
    let next = s
    drag(e, event => {
      const p = position(svg, event)
      next = move(pin, Math.round((p.x - begin.x) * 100 / scale) / 100, Math.round((begin.y - p.y) * 100 / scale) / 100)
      setPreview(next)
    }, cancel => {
      setPreview(null)
      if (!cancel && next !== s) change(next)
    })
  }

  function nudge(e: KeyboardEvent, pin: Pin) {
    const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const dy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0
    if (!dx && !dy) return
    e.preventDefault()
    e.stopPropagation()
    change(move(pin, dx / 100, dy / 100))
  }

  function preset(next: Partial<FieldSetup>) {
    change({ ...field, ...next, contours: s.contours, vectors: s.vectors })
  }

  return <>
    <div className="lab-row field-options">
      <button onClick={() => preset({})}>{t('lab.fieldDipole')}</button>
      <button onClick={() => preset({ qb: 1 })}>{t('lab.fieldLike')}</button>
      <button onClick={() => preset({ ax: 0, bx: -2, by: 1, qb: 0, px: 1 })}>{t('lab.fieldSingle')}</button>
      <div className="lab-spacer" />
      <label><input type="checkbox" checked={s.vectors} onChange={() => change({ ...s, vectors: !s.vectors })} />{t('lab.fieldVectors')}</label>
      <label><input type="checkbox" checked={s.contours} onChange={() => change({ ...s, contours: !s.contours })} />{t('lab.fieldContours')}</label>
    </div>
    <svg className="lab-board field-map" viewBox="0 0 660 340">
      <g fill="var(--text-muted)" fontSize="12" textAnchor="middle">
        {ticks.map(n => <g key={n}>
          <path d={`M${X(n)} 23V305`} stroke={n ? 'var(--border)' : 'var(--border-strong)'} />
          {Number.isInteger(n) && <text x={X(n)} y="333">{n}</text>}
          {Math.abs(n) <= 1.5 && <>
            <path d={`M48 ${Y(n)}H612`} stroke={n ? 'var(--border)' : 'var(--border-strong)'} />
            <text x="14" y={Y(n) + 4}>{n}</text>
          </>}
        </g>)}
        <text x="637" y="333">x (m)</text><text x="24" y="12">y (m)</text>
      </g>
      {lines}{map}
      <g fill="none" strokeWidth="1.8" strokeDasharray="4 4">
        {qa !== 0 && <line x1={X(ax)} y1={Y(ay)} x2={X(px)} y2={Y(py)} stroke={color(qa)} />}
        {qb !== 0 && <line x1={X(bx)} y1={Y(by)} x2={X(px)} y2={Y(py)} stroke={color(qb)} />}
      </g>
      {m.angle != null && <g transform={`translate(${X(px)} ${Y(py)}) rotate(${-m.angle})`}
        fill="none" stroke={teal} strokeWidth="3" strokeLinejoin="round">
        <path d={`M0 0H${tip}m-7 -6l7 6l-7 6`} />
      </g>}
      {pins.map(pin => {
        const x = s[`${pin}x`], y = s[`${pin}y`], q = s[charge[pin]]
        const probe = pin === 'p'
        return <g key={pin} className={'lab-grab field-' + (probe ? 'probe' : pin)} tabIndex={0}
          aria-label={`${t(names[pin])} (${x}, ${y})`} onPointerDown={e => pull(e, pin)} onKeyDown={e => nudge(e, pin)}
          transform={`translate(${X(x)} ${Y(y)})`} color={probe ? teal : color(q)}>
          <circle r="21" fill="currentColor" opacity=".14" />
          <circle r={probe ? 12 : 15} fill={probe || !q ? 'var(--surface)' : 'currentColor'} stroke="currentColor"
            strokeWidth={probe ? 3 : 2} strokeDasharray={!probe && !q ? '4 2' : undefined} />
          <text textAnchor="middle" y="5" fontSize="14" fontWeight="bold" fill={probe || !q ? 'currentColor' : 'var(--surface)'}>
            {pin.toUpperCase()}{!probe && <tspan dy="-3" fontSize="12">{q > 0 ? '+' : q < 0 ? '−' : '0'}</tspan>}
          </text>
        </g>
      })}
    </svg>
    {s.contours && <div className="lab-muted">{t('lab.fieldLevels')}</div>}
    {m.e == null && <div className="lab-error" role="alert">{t('lab.fieldSingular')}</div>}
    <div className="lab-meters lab-readout">
      <Meter label={t('lab.fieldSum') + ' E'} value={m.e} unit="N/C" angle={m.angle} />
      <Meter label={t('lab.fieldPotential') + ' V'} value={m.v} unit="V" />
      <Meter label={t('lab.fieldForce') + ' F'} value={m.f} unit="nN" angle={m.forceAngle} />
    </div>
    <div className="lab-scroll">
      <table className="field-results">
        <thead><tr><th></th><th>r (m)</th><th>Eₓ (N/C)</th><th>Eᵧ (N/C)</th><th>V (V)</th><th>E (N/C)</th></tr></thead>
        <tbody>{[m.a, m.b, m].map((part, i) => {
          const { ex, ey, v } = part
          const e = ex == null || ey == null ? null : Math.hypot(ex, ey)
          return <tr key={i}>
            <th style={{ color: i === 2 ? teal : color(i ? qb : qa) }}>{['A', 'B', 'Σ'][i]}</th>
            <td>{'r' in part ? fieldText(part.r) : '—'}</td>
            <td>{fieldText(ex)}</td><td>{fieldText(ey)}</td><td>{fieldText(v)}</td>
            <td>{fieldText(e)}<svg width="22" height="22" viewBox="-11 -11 22 22" aria-hidden="true">
              {e && ex != null && ey != null ? <path d={arrow} transform={`rotate(${-Math.atan2(ey, ex) * 180 / Math.PI})`}
                fill="none" stroke="currentColor" strokeWidth="2" /> : null}
            </svg></td>
          </tr>
        })}</tbody>
      </table>
    </div>
    <div className="lab-muted">{t('lab.fieldAngles')}</div>
    <div className="lab-bottom lab-row">
      <div className="field-params">
        {pins.map(pin => {
          const key = charge[pin], x = `${pin}x` as const, y = `${pin}y` as const
          return <div key={pin}>
            <Field name={t(names[pin])} unit="nC" value={s[key]} min={-10} max={10} step={.1} onChange={v => change({ ...s, [key]: v })} />
            <Field name={pin === 'p' ? t('lab.fieldProbeX') : pin.toUpperCase() + ' x'} unit="m" value={s[x]}
              min={-3} max={3} step={.01} onChange={v => change({ ...s, [x]: v })} />
            <Field name={pin === 'p' ? t('lab.fieldProbeY') : pin.toUpperCase() + ' y'} unit="m" value={s[y]}
              min={-1.5} max={1.5} step={.01} onChange={v => change({ ...s, [y]: v })} />
          </div>
        })}
      </div>
      <div className="lab-spacer" />
      <RecordButton disabled={full || m.e == null} onClick={() => record(s)} />
    </div>
  </>
}
