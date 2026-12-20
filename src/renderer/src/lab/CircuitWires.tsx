import { useMemo, useState } from 'react'
import type { PointerEvent } from 'react'
import type { Circuit, Part } from '../../../shared/lab/circuit'
import { routeWires } from '../../../shared/lab/routing'
import { t } from '../i18n'
import { clamp, drag, position } from './controls'
import type { Point } from './controls'

/** Wire pins and terminals are indexed together even on part deletion. */
export function withoutWires(setup: Circuit, remove: (wire: [number, number], index: number) => boolean) {
  const wires: Circuit['wires'] = [], vias: NonNullable<Circuit['vias']> = []
  setup.wires.forEach((w, i) => {
    if (remove(w, i)) return
    wires.push(w)
    vias.push(setup.vias?.[i] ?? null)
  })
  return { ...setup, wires, vias: vias.some(Boolean) ? vias : undefined }
}

interface Props {
  setup: Circuit
  parts: Part[]
  width: number
  height: number
  commit: (next: Circuit) => void
}

export function CircuitWires({ setup, parts, width, height, commit }: Props) {
  const [preview, setPreview] = useState<{ index: number; point: Point } | null>(null)
  function pinned(index: number, point: Point | null) {
    return setup.wires.map((_, i) => i === index ? point && [point] : setup.vias?.[i] ?? null)
  }
  const vias = preview ? pinned(preview.index, preview.point) : setup.vias
  const routes = useMemo(() => routeWires(parts, setup.wires, width, height, vias), [parts, setup.wires, width, height, vias])
  function cut(index: number) { commit(withoutWires(setup, (_, i) => i === index)) }
  function pin(index: number, point: Point | null) {
    const next = pinned(index, point)
    commit({ ...setup, vias: next.some(Boolean) ? next : undefined })
  }
  function pull(e: PointerEvent<SVGElement>, index: number, onPin: boolean) {
    const svg = e.currentTarget.ownerSVGElement!
    let next: Point | null = null
    drag(e, event => {
      if (!next && Math.hypot(event.clientX - e.clientX, event.clientY - e.clientY) < 4) return
      const pos = position(svg, event)
      next = { x: clamp(Math.round(pos.x), 4, width - 4), y: clamp(Math.round(pos.y), 4, height - 4) }
      setPreview({ index, point: next })
    }, cancel => {
      setPreview(null)
      if (cancel) return
      if (next || onPin) pin(index, next)
      else cut(index)
    })
  }
  return <>
    {routes.map((path, i) => {
      const points = path.map(p => p.x + ',' + p.y).join(' ')
      return <g key={i} className="lab-wire" role="button" tabIndex={0} aria-label={t('lab.removeWire') + ' ' + (i + 1)}
        onPointerDown={e => pull(e, i, false)}
        onClick={e => { if (e.detail === 0) cut(i) }}
        onKeyDown={e => {
          if (['Enter', ' ', 'Delete', 'Backspace'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); cut(i) }
        }} fill="none" strokeLinejoin="round">
        <title>{t('lab.dragWire')}</title>
        <polyline points={points} stroke="transparent" strokeWidth="14" />
        <polyline points={points} stroke="var(--lab-paper)" strokeWidth="7" />
        <polyline points={points} stroke="currentColor" strokeWidth="3" />
      </g>
    })}
    {vias?.map((v, i) => v && routes[i]?.some(p => p.x === v[0].x && p.y === v[0].y) && <circle key={i} className="lab-pin" cx={v[0].x} cy={v[0].y} r="6" role="button" tabIndex={0}
      aria-label={t('lab.unpin') + ' ' + (i + 1)} onPointerDown={e => pull(e, i, true)}
      onClick={e => { if (e.detail === 0) pin(i, null) }}
      onKeyDown={e => {
        if (['Enter', ' ', 'Delete', 'Backspace'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); pin(i, null) }
      }}><title>{t('lab.unpin')}</title></circle>)}
  </>
}
