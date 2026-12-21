import { useState, type PointerEvent } from 'react'
import {
  maxStep, minStep, probeSecant, sampleFormula, secantCurves, secantFunction, secantText as show, selectCurve,
  type Secant
} from '../../../shared/lab/secant'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton, type Bench } from './controls'
import './secant.css'

const leftColor = 'var(--icon-teal)', rightColor = 'var(--icon-orange)', tangentColor = 'var(--icon-blue)'
const muted = 'var(--text-muted)', paper = 'var(--lab-paper)'
const curves = Object.keys(secantCurves) as Secant['curve'][]
const step = (h: number) => Number(clamp(h, minStep, maxStep).toFixed(5))
type Result = ReturnType<typeof probeSecant>

const center = 344, width = 246, top = 26, bottom = 201
function Graph({ s, f, result, radius, adjust }: {
  s: Secant; f: (x: number) => number; result: Result; radius: number
  adjust: (e: PointerEvent<SVGSVGElement>) => void
}) {
  const { value, left, right, limits } = result
  const motion = s.curve === 'motion'
  const X = (x: number) => center + (x - s.a) / radius * width
  const samples = Array.from({ length: 401 }, (_, i) => {
    const x = s.a + (i - 200) * radius / 200
    return { x, y: f(x) }
  })
  const ys = samples.map(p => p.y).filter(Number.isFinite)
  for (const y of [value, left.y, right.y]) if (y !== null) ys.push(y)
  // Normalize first. A very large user expression can overflow even when
  // both endpoints of the displayed range are individually finite.
  const scale = ys.reduce((n, y) => Math.max(n, Math.abs(y)), 0) || 1
  const lo = ys.length ? Math.min(...ys) / scale : -1
  const hi = ys.length ? Math.max(...ys) / scale : 1
  // A quadratic near a stationary point should flatten as h shrinks.
  // A separate vertical fit to every visible sample would hide that change.
  const minHeight = motion || s.curve === 'square' || s.curve === 'sine' ? radius * 0.25 / scale : 0
  const mid = (lo + hi) / 2, half = Math.max((hi - lo) / 2, minHeight) || 0.5
  const Y = (y: number) => (top + bottom) / 2 - (y / scale - mid) / half * 74
  const curve = samples.map(({ x, y }, i) => {
    if (!Number.isFinite(y)) return ''
    // Never bridge a jump or fill a hole. User curves are point samples.
    if (s.curve === 'custom') return `M${X(x)} ${Y(y)}h0.1`
    if (s.curve === 'jump') return ''
    return `${!i || !Number.isFinite(samples[i - 1].y) ? 'M' : 'L'}${X(x)} ${Y(y)}`
  }).join('')
  const start = s.a - radius, end = s.a + radius
  const visible = (x: number) => start <= x && end >= x
  function line(slope: number, color: string, dashed = false) {
    if (value === null) return null
    const y = Y(value)
    // Work in screen coordinates so steep secants stop inside the graph.
    const rise = slope / scale * radius / half * 74
    const length = (bound: number) => Math.min(1, Math.abs((bound - y) / rise))
    const before = rise ? length(rise > 0 ? bottom : top) : 1
    const after = rise ? length(rise > 0 ? top : bottom) : 1
    if (!Number.isFinite(rise)) return null
    return <line x1={center - before * width} y1={y + rise * before}
      x2={center + after * width} y2={y - rise * after}
      stroke={color} strokeWidth={dashed ? 2.7 : 1.9} strokeDasharray={dashed ? '7 5' : undefined} />
  }
  function dot(x: number, y: number, open = false) {
    return <circle cx={X(x)} cy={Y(y)} r="5" stroke="currentColor" strokeWidth="2" fill={open ? paper : 'currentColor'} />
  }
  function probe({ x, y }: Result['left'], color: string) {
    return <g>
      {y !== null && <>
        <path d={`M${X(x)} ${bottom}V${Y(y)}`} stroke={color} strokeDasharray="3 4" />
        <circle className="secant-probe" cx={X(x)} cy={Y(y)} r="6.5" stroke={paper} strokeWidth="1.8" fill={color} />
      </>}
    </g>
  }
  return <svg className="lab-board secant-chart" viewBox="0 0 640 236" aria-label={t('lab.secantGraph')}
    role="img" fontSize="13" onPointerDown={adjust}>
    <g fill={muted}>
      <text x={center - width} y="17">{motion ? 's (m)' : 'f(x)'}</text>
      <text x="627" y={bottom + 4} textAnchor="end">{motion ? 't (s)' : 'x'}</text>
      {[-1, 0, 1].map(i => {
        const y = (mid + i * half) * scale
        return Number.isFinite(y) && <g key={i}>
          <path d={`M${center - width} ${Y(y)}h${2 * width}`} stroke={y ? 'var(--border)' : muted} />
          <text x={center - width - 10} y={Y(y) + 4} textAnchor="end">{show(Number(y.toPrecision(8)))}</text>
        </g>
      })}
      {[-1, -0.5, 0, 0.5, 1].map(i => <g key={i}>
        <path d={`M${center + i * width} ${top}V${bottom}`} stroke={i ? 'var(--border)' : muted} strokeDasharray={i ? undefined : '4 4'} />
        <text x={center + i * width} y="221" textAnchor="middle">{show(s.a + i * radius)}</text>
      </g>)}
    </g>
    {s.curve === 'jump' ? <>
      {start < 0 && <path d={`M${X(start)} ${Y(0)}H${X(Math.min(0, end))}`} stroke="currentColor" strokeWidth="2.5" />}
      {end >= 0 && <path d={`M${X(Math.max(0, start))} ${Y(1)}H${X(end)}`} stroke="currentColor" strokeWidth="2.5" />}
    </> : <path d={curve} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />}
    {left.slope !== null && line(left.slope, leftColor)}
    {right.slope !== null && line(right.slope, rightColor)}
    {limits?.derivative != null && line(limits.derivative, tangentColor, true)}
    {probe(left, leftColor)}
    {probe(right, rightColor)}
    {value !== null && dot(s.a, value)}
    {s.curve === 'hole' && visible(1) && dot(1, 2, true)}
    {s.curve === 'jump' && visible(0) && <>{start < 0 && dot(0, 0, true)}{dot(0, 1)}</>}
  </svg>
}

export function SecantLab({ setup, change, record, full }: Bench<Secant>) {
  const [draft, setDraft] = useState<string | null>(null)
  const [zoom, setZoom] = useState(true)
  const [preview, setPreview] = useState<number | null>(null)
  const s = preview === null ? setup : { ...setup, h: preview }
  const f = secantFunction(s)
  const result = probeSecant(s, f)
  const { limits, value, left, right } = result
  const invalid = draft !== null && !sampleFormula(draft)
  const motion = s.curve === 'motion'
  const unit = motion ? ' s' : ''
  // Keep the viewport fixed throughout a drag, then zoom toward the base.
  const radius = zoom ? 2 * setup.h : 5
  const smaller = step(s.h / 10)
  const hint = !limits ? t('lab.secantSampled') : motion ? t('lab.secantMotion') :
    value === null ? t('lab.secantHole') : limits.left !== limits.right ? t('lab.secantJump') :
      limits.derivative === null ? t('lab.secantCorner') :
        left.y === null || right.y === null ? t('lab.secantNoSample') : null

  function adjust(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0) return
    const svg = e.currentTarget
    const at = (event: { clientX: number; clientY: number }) =>
      step(Math.min(radius, Math.abs(position(svg, event).x - center) / width * radius))
    let h = at(e)
    setPreview(h)
    drag(e, event => {
      h = at(event)
      setPreview(h)
    }, cancel => {
      setPreview(null)
      if (!cancel && h !== setup.h) change({ ...setup, h })
    })
  }

  return <>
    <div className="lab-row secant-tools">
      <select aria-label={t('lab.secantFunction')} value={s.curve} onChange={e => {
        setDraft(null)
        change(selectCurve(e.target.value as Secant['curve'], setup.formula))
      }}>
        {curves.map(c => <option key={c} value={c}>{secantCurves[c] || t('lab.secantCustom')}</option>)}
      </select>
      <Field name={t('lab.secantBase')} min={-8} max={8} value={s.a} step={0.1} unit={unit}
        onChange={a => change({ ...setup, a })} />
      <Field name={t('lab.secantStep')} min={minStep} max={maxStep} value={s.h} step={minStep} unit={unit}
        onChange={h => change({ ...setup, h })} />
      <button className="lab-primary" disabled={s.h <= minStep} onClick={() => change({ ...setup, h: smaller })}>
        {s.h <= minStep || step(smaller * 10) === s.h ? 'h ÷ 10' : `h → ${smaller}`}
      </button>
      <button disabled={s.h * 10 > maxStep} onClick={() => change({ ...setup, h: step(s.h * 10) })}>h × 10</button>
    </div>
    {s.curve === 'custom' && <div className="lab-row secant-tools">
      <label className="lab-parameter">f(x) =
        <input type="text" spellCheck={false} aria-label={t('lab.secantFormula')} aria-invalid={invalid}
          value={draft ?? s.formula} maxLength={120} onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
            if (e.key === 'Escape') setDraft(null)
          }}
          onBlur={() => {
            if (draft !== null && !invalid) {
              if (draft !== setup.formula) change({ ...setup, formula: draft })
              setDraft(null)
            }
          }} />
      </label>
      {invalid && <span className="lab-error" role="alert">{t('lab.secantInvalid')}</span>}
    </div>}
    <Graph s={s} f={f} result={result} radius={radius} adjust={adjust} />
    <div className="lab-row secant-key">
      {left.slope !== null && <span style={{ borderColor: leftColor }}>{t('lab.secantLeft')}</span>}
      {right.slope !== null && <span style={{ borderColor: rightColor }}>{t('lab.secantRight')}</span>}
      {limits?.derivative != null && <span style={{ borderColor: tangentColor }}>{t('lab.secantTangent')}</span>}
      <div className="lab-spacer" />
      <label><input type="checkbox" checked={zoom} onChange={e => setZoom(e.target.checked)} />{t('lab.secantZoom')}</label>
    </div>
    <div className="secant-results">
      <div className="lab-meter">
        <span>{motion ? 't' : 'x'} = a − h = {show(left.x)}{unit}</span>
        <div>{motion ? 's' : 'f'}(a−h) = {show(left.y)}</div>
        <strong style={{ color: leftColor }}><small>{motion ? t('lab.secantVelocity') : 'Δf/Δx'} = </small>{show(left.slope)}{motion && <small> m/s</small>}</strong>
      </div>
      <div className="lab-meter">
        <span>{motion ? 't' : 'x'} = a = {show(s.a)}{unit}</span>
        <div>{motion ? 's' : 'f'}(a) = {show(value)}</div>
        {limits && <strong>{motion ? 'v' : 'f′'}(a) = {limits.derivative === null ? t('lab.secantDne') : show(limits.derivative)}
          {motion && <small> m/s</small>}</strong>}
      </div>
      <div className="lab-meter">
        <span>{motion ? 't' : 'x'} = a + h = {show(right.x)}{unit}</span>
        <div>{motion ? 's' : 'f'}(a+h) = {show(right.y)}</div>
        <strong style={{ color: rightColor }}><small>{motion ? t('lab.secantVelocity') : 'Δf/Δx'} = </small>{show(right.slope)}{motion && <small> m/s</small>}</strong>
      </div>
    </div>
    {hint && <div className="lab-muted lab-readout">{hint}</div>}
    <div className="lab-row lab-bottom">
      {limits && <><b>{t('lab.secantLimit')}</b>
        <span>lim {motion ? 's' : 'f'}(a−h) = {show(limits.left)}</span>
        <span>lim {motion ? 's' : 'f'}(a+h) = {show(limits.right)}</span>
        <span className="lab-muted">(h → 0⁺)</span>
      </>}
      <div className="lab-spacer" />
      <RecordButton disabled={full || invalid} onClick={() => record(s)} />
    </div>
  </>
}
