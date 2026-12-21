import { useState } from 'react'
import type { PointerEvent } from 'react'
import { Minimize, Minus, Plus } from 'lucide-react'
import type { Transform, transformModel } from '../../../shared/lab/transform'
import { t } from '../i18n'
import { clamp, drag, position } from './controls'
import type { Point } from './controls'

type Model = ReturnType<typeof transformModel>
const halfWidth = 328, halfHeight = 144
const base = 'var(--icon-teal)', image = 'var(--icon-orange)'
const round = (n: number) => clamp(Math.round(n * 100) / 100, -10, 10)

export function TransformGraph({ s, model, preview, commit }: {
  s: Transform
  model: Model
  preview: (s: Transform | null) => void
  commit: (s: Transform) => void
}) {
  const [scale, setScale] = useState(32)
  const { p, q } = model
  const x = (value: number) => halfWidth + scale * value
  const y = (value: number) => halfHeight - scale * value
  const inView = (v: Point) => Math.abs(v.x * scale) <= halfWidth && Math.abs(v.y * scale) <= halfHeight
  const finite = [p, q].filter(v => Number.isFinite(v.y) && Number.isFinite(v.x))
  const fit = Math.min(64, ...finite.flatMap(v => [(halfWidth - 18) / Math.abs(v.x), (halfHeight - 18) / Math.abs(v.y)]))
  const gap = 2 ** Math.ceil(Math.log2(30 / scale))
  const ticks = (extent: number) => {
    const n = Math.floor((extent - 8) / (scale * gap))
    return Array.from({ length: 2 * n + 1 }, (_, i) => (i - n) * gap)
  }

  // Include the boundary of a translated square root and the tips of inverse sine.
  // Split at known singularities even when no sample lands exactly on one.
  function curve(fn: (u: number) => number, breaks: number[], extra: number[]) {
    const xs = Array.from({ length: 4 * halfWidth + 1 }, (_, i) => (i / 2 - halfWidth) / scale)
    xs.push(...extra.filter(u => Math.abs(u * scale) < halfWidth))
    xs.sort((a, b) => a - b)
    let path = '', last = NaN
    for (const u of xs) {
      const value = fn(u)
      if (!Number.isFinite(value)) { last = NaN; continue }
      // Do not turn undersampled oscillations into apparent low-frequency waves.
      const rapid = fn === model.g && s.mode === 'compose' && s.family === 'sin' &&
        Math.abs(model.f(u) - model.f(last)) > Math.PI / 2
      const cut = rapid || !Number.isFinite(last) || breaks.some(k => last < k && k <= u)
      path += (cut ? 'M' : 'L') + x(u).toFixed(2) + ',' + clamp(y(value), -500, 800).toFixed(2)
      last = u
    }
    return path
  }

  function slide(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0) return
    const svg = e.currentTarget
    const start = position(svg, e)
    const translate = s.mode === 'transform' && (e.target as Element).closest('[data-shift]')
    let next = s
    function move(event: globalThis.PointerEvent) {
      const v = position(svg, event)
      next = translate
        ? { ...s, c: round(s.c + (v.x - start.x) / scale), d: round(s.d - (v.y - start.y) / scale) }
        : { ...s, u: round((v.x - halfWidth) / scale) }
      preview(next)
    }
    if (!translate) move(e.nativeEvent)
    drag(e, move, cancelled => {
      preview(null)
      if (!cancelled && (s.u !== next.u || s.c !== next.c || s.d !== next.d)) commit(next)
    })
  }

  function marker(v: Point, letter: string, color: string) {
    if (!inView(v)) return null
    const shift = letter === 'Q' && s.mode === 'transform'
    const left = x(v.x) > 2 * halfWidth - 22 || (letter === 'P' && x(v.x) > 22)
    return <g transform={`translate(${x(v.x)} ${y(v.y)})`} data-shift={shift || undefined}>
      <circle r="11" fill={color} fillOpacity=".15" />
      <circle r="5" fill={color} stroke="var(--surface)" strokeWidth="1.7" />
      <text x={left ? -18 : 9} y={y(v.y) < 24 ? 18 : -9} fontSize="14" fill={color} fontWeight="600">{letter}</text>
    </g>
  }

  return <div className="transform-graph">
    <svg viewBox="0 0 656 288" className="lab-board" role="img" aria-label={t('lab.transform.chart')} onPointerDown={slide}>
      <g stroke="var(--border)" fill="var(--text-muted)" fontSize="11">
        {ticks(halfWidth).map(u => <g key={u}>
          <path d={`M${x(u)} 0v288`} stroke={u ? undefined : 'var(--text-muted)'} />
          <text x={x(u) + (u ? 0 : -8)} y={halfHeight + 15} textAnchor="middle" stroke="none">{u}</text>
        </g>)}
        {ticks(halfHeight).map(v => <g key={v}>
          <path d={`M0 ${y(v)}h656`} stroke={v ? undefined : 'var(--text-muted)'} />
          {v !== 0 && <text x={halfWidth - 6} y={y(v) + 4} textAnchor="end" stroke="none">{v}</text>}
        </g>)}
      </g>
      <g strokeDasharray="5 5" strokeWidth="1.4">
        {s.mode === 'inverse' && <path d="M184 288L472 0" stroke="var(--text-muted)" />}
        {model.vertical.map(u => <path key={'v' + u} d={`M${x(u)} 0v288`} stroke={image} />)}
        {model.horizontal.map(v => <path key={'h' + v} d={`M0 ${y(v)}h656`} stroke={image} />)}
        {inView(p) && inView(q) && <line x1={x(p.x)} y1={y(p.y)} x2={x(q.x)} y2={y(q.y)} stroke="var(--text)" opacity=".6" />}
      </g>
      <g fill="none" strokeLinejoin="round">
        <path d={curve(model.f, [], [-Math.PI / 2, Math.PI / 2])} stroke={base} strokeWidth="2.4" />
        <path d={curve(model.g, model.breaks, [s.c, -1, 1])} stroke={image} strokeWidth="2.7" />
      </g>
      {model.holes.map(v => <circle key={v.x} cx={x(v.x)} cy={y(v.y)} r="4.5" fill="var(--lab-paper)" stroke={image} strokeWidth="2" />)}
      {marker(p, 'P', base)}
      {marker(q, 'Q', image)}
    </svg>
    <div className="transform-zoom">
      {finite.some(v => !inView(v)) && <span>{t('lab.transform.outside')}</span>}
      <button title={t('lab.transform.zoomOut')} disabled={scale <= 4} onClick={() => setScale(Math.max(4, scale / 2))}><Minus /></button>
      <button title={t('lab.transform.zoomIn')} disabled={scale >= 128} onClick={() => setScale(Math.min(128, scale * 2))}><Plus /></button>
      <button title={t('lab.transform.fit')} disabled={fit < 4} onClick={() => setScale(fit)}><Minimize /></button>
    </div>
  </div>
}
