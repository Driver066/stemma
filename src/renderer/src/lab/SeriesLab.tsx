import { useMemo, useState } from 'react'
import type { PointerEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { maxIndex, ranges, sequences, seriesLimits, seriesLimitText, seriesPoints } from '../../../shared/lab/series'
import type { Series } from '../../../shared/lab/series'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'
import './series.css'

const left = 64, width = 244, top = 14, height = 113
function tick(value: number) {
  return Math.abs(value) >= 10000 || (value && Math.abs(value) < 0.001)
    ? value.toExponential(1) : Number(value.toPrecision(3))
}

function SampleChart({ values, n, limit, name, onPointerDown }: {
  values: number[]; n: number; limit?: number | null; name: string
  onPointerDown: (event: PointerEvent<SVGSVGElement>) => void
}) {
  const last = values.length - 1
  const x = (i: number) => left + width * i / last
  let low = Math.min(0, ...values), high = Math.max(0, ...values)
  if (low === high) { low = -1; high = 1 }
  // Show nearby limits; a distant asymptote must not flatten the entire prefix.
  const margin = (high - low) * 0.25
  const showLimit = limit != null && limit >= low - margin && limit <= high + margin
  if (showLimit) { low = Math.min(low, limit); high = Math.max(high, limit) }
  const y = (v: number) => top + height * (high - v) / (high - low)
  const ticks = last === 50 ? 5 : 4
  const radius = last > 50 ? 1.5 : last > 20 ? 2.2 : 3
  return <svg className="series-chart" viewBox="0 0 328 162" role="img" aria-label={name} onPointerDown={onPointerDown}>
    <g fill="var(--text-muted)" stroke="var(--border)" fontSize="11">
      {Array.from({ length: ticks + 1 }, (_, j) => j * last / ticks).map(i =>
        <g key={i}>
          <path d={`M${x(i)} ${top}v${height}`} />
          <text x={x(i)} y="150" textAnchor="middle" stroke="none">{i}</text>
        </g>)}
      {[high, (high + low) / 2, low].map(v =>
        <g key={v}>
          <path d={`M${left} ${y(v)}h${width}`} />
          <text x={left - 8} y={y(v) + 4} textAnchor="end" stroke="none">{tick(v)}</text>
        </g>)}
    </g>
    <path d={`M${left} ${y(0)}h${width}`} stroke="var(--border-strong)" />
    {showLimit && <path d={`M${left} ${y(limit)}h${width}`} stroke="currentColor" strokeDasharray="5 4" strokeWidth="1.5" />}
    <path d={`M${x(n)} ${top - 4}v${height + 8}`} stroke="var(--text-muted)" opacity="0.7" />
    {values.map((v, i) => <g key={i} opacity={i > n ? 0.46 : 1}>
      {last <= 50 && <path d={`M${x(i)} ${y(0)}V${y(v)}`} stroke="currentColor" strokeWidth="2" opacity="0.35" />}
      <circle cx={x(i)} cy={y(v)} r={radius} fill="currentColor" />
    </g>)}
    <circle cx={x(n)} cy={y(values[n])} r="5" fill="var(--surface)" stroke="currentColor" strokeWidth="3" />
  </svg>
}

export function SeriesLab({ setup, change, record, full }: Bench<Series>) {
  const [preview, setPreview] = useState<number | null>(null)
  const n = preview ?? setup.n
  const s = { ...setup, n }
  const points = useMemo(() => seriesPoints(setup, setup.end), [setup])
  const limits = seriesLimits(s)
  const labels = seriesLimitText(limits, t)
  const hasSum = limits.sum !== undefined || limits.symbol !== undefined
  const termSign = limits.term === null ? '·' : Number.isInteger(limits.term) ? '=' : '≈'
  const sumSign = limits.symbol || Number.isInteger(limits.sum) ? '=' : '≈'
  const power = s.model === 'power' || s.model === 'alternating'

  function select(index: number) {
    const next = Math.round(index)
    if (next !== setup.n) change({ ...setup, n: next, end: ranges.find(r => r >= Math.max(next, setup.end))! })
  }
  function slide(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || !e.isPrimary) return
    const svg = e.currentTarget
    let next = n
    function move(x: number) {
      next = clamp(Math.round((x - left) * s.end / width), 0, s.end)
      setPreview(next)
    }
    move(position(svg, e).x)
    drag(e, event => move(position(svg, event).x), cancel => {
      setPreview(null)
      if (!cancel) select(next)
    })
  }

  return <>
    <div className="lab-row series-setup">
      <label className="lab-parameter">{t('lab.series.model')}
        <select value={s.model} aria-label={t('lab.series.model')}
          onChange={e => change({ ...setup, model: e.currentTarget.value as Series['model'] })}>
          {sequences.map(model => <option key={model} value={model}>{t(`lab.series.${model}`)}</option>)}
        </select>
      </label>
      {power ? <Field name="p" value={s.p} min={-2} max={5} step={0.1} unit="" onChange={p => change({ ...setup, p })} />
        : <>
          <Field name="a₀" value={s.a} min={-100} max={100} step={0.1} unit="" onChange={a => change({ ...setup, a })} />
          <Field name="r" value={s.r} min={-2} max={2} step={0.1} unit="" onChange={r => change({ ...setup, r })} />
          {s.model === 'affine' && <Field name="b" value={s.b} min={-100} max={100} step={0.1} unit=""
            onChange={b => change({ ...setup, b })} />}
        </>}
      <span className="series-rule">
        {power ? <>aₙ = {s.model === 'alternating' ? '(−1)ⁿ' : '1'} / (n + 1)ᵖ</>
          : s.model === 'affine' ? 'aₙ₊₁ = r aₙ + b' : s.r === 0 ? 'aₙ = 0  (n ≥ 1)' : 'aₙ = a₀ rⁿ'}
      </span>
    </div>
    <div className="series-graphs">
      <div className="lab-board series-term">
        <div className="lab-row"><span>{t('lab.series.term')}</span><b>a<sub>{n}</sub> ≈ {points[n].term.text}</b></div>
        <SampleChart values={points.map(p => p.term.value)} n={n} limit={limits.term}
          name={t('lab.series.term')} onPointerDown={slide} />
      </div>
      <div className="lab-board series-sum">
        <div className="lab-row"><span>{t('lab.series.sum')}</span><b>S<sub>{n}</sub> ≈ {points[n].sum.text}</b></div>
        <SampleChart values={points.map(p => p.sum.value)} n={n} limit={limits.sum}
          name={t('lab.series.sum')} onPointerDown={slide} />
      </div>
    </div>
    <div className="lab-row lab-tools">
      <div className="lab-row series-index">
        <button aria-label={t('lab.series.previous')} disabled={n === 0} onClick={() => select(n - 1)}><ChevronLeft /></button>
        <Field name={t('lab.series.index')} value={n} min={0} max={maxIndex} step={1} unit="" onChange={select} />
        <button aria-label={t('lab.series.next')} disabled={n === maxIndex} onClick={() => select(n + 1)}><ChevronRight /></button>
      </div>
      <label className="lab-parameter">{t('lab.series.range')}
        <select value={s.end} aria-label={t('lab.series.range')}
          onChange={e => change({ ...setup, end: +e.currentTarget.value })}>
          {ranges.map(end => <option key={end} value={end} disabled={end < s.n}>0 – {end}</option>)}
        </select>
      </label>
      <span className="lab-muted">Sₙ = a₀ + … + aₙ</span>
      <div className="lab-spacer" />
      <RecordButton disabled={full} onClick={() => record(s)} />
    </div>
    <div className="lab-bottom series-limits">
      <div className="lab-row" aria-live="polite">
        <b>lim aₙ {termSign} {labels.term}</b>
        <b>{t('lab.series.test')} · {labels.convergence}{hasSum && ` · ∑aₙ ${sumSign} ${labels.sum}`}</b>
      </div>
      <div className="lab-muted">{t(`lab.series.why.${limits.reason}`)}
        {limits.error && <span> {limits.error.formula} {limits.error.text === '0' ? '=' : '≈'} {limits.error.text}</span>}
      </div>
    </div>
  </>
}
