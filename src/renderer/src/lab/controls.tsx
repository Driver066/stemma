import type { PointerEvent } from 'react'
import { useState } from 'react'
import type { Setup } from '../../../shared/lab/session'
import { t } from '../i18n'

export interface Bench<T extends Setup> {
  setup: T
  change: (next: T) => void
  record: (next: T) => void
  full: boolean
}

export function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n))
}

export function Field({ name, value, min, max, step, unit, onChange }: {
  name: string; value: number; min: number; max: number; step: number; unit: string; onChange: (next: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return <label className="lab-parameter">{name}
    <input type="number" aria-label={name} min={min} max={max} step={step} value={draft ?? value}
      onChange={e => setDraft(e.currentTarget.value)}
      onKeyDown={e => {
        if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
        if (e.key === 'Escape') { e.currentTarget.value = String(value); e.currentTarget.blur() }
      }}
      onBlur={e => {
        const n = e.currentTarget.valueAsNumber
        setDraft(null)
        if (!Number.isFinite(n)) return
        const next = Number(clamp(n, min, max).toFixed(5))
        if (next !== value) onChange(next)
      }} />{unit}
  </label>
}

export function RecordButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return <button className="lab-record" disabled={disabled} onClick={onClick}>{t('lab.record')}</button>
}

export interface Point { x: number; y: number }

export function position(svg: SVGSVGElement, e: { clientX: number; clientY: number }): Point {
  const matrix = svg.getScreenCTM()
  return matrix ? new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse()) : { x: 0, y: 0 }
}

/** Preview pointer motion locally. A completed gesture is one undo step. */
export function drag(e: PointerEvent, move: (e: globalThis.PointerEvent) => void, end: (cancel: boolean) => void) {
  if (!e.isPrimary || e.button !== 0) return
  e.preventDefault()
  e.stopPropagation()
  const target = e.currentTarget as HTMLElement
  if (target.tabIndex >= 0) target.focus({ preventScroll: true })
  const id = e.pointerId
  const track = (event: globalThis.PointerEvent) => { if (event.pointerId === id) move(event) }
  function finish(event: globalThis.PointerEvent) {
    if (event.pointerId !== id) return
    target.removeEventListener('pointermove', track)
    for (const name of endings) target.removeEventListener(name, finish)
    end(event.type !== 'pointerup')
  }
  const endings = ['pointerup', 'pointercancel', 'lostpointercapture'] as const
  target.setPointerCapture(id)
  target.addEventListener('pointermove', track)
  for (const name of endings) target.addEventListener(name, finish)
}
