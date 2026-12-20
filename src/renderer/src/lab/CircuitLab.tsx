import { useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { RotateCw, Trash2 } from 'lucide-react'
import { componentKinds, part, partLimit, preset, solve, symbols, terminal, wireLimit } from '../../../shared/lab/circuit'
import type { Circuit, ComponentKind, Part, Reading } from '../../../shared/lab/circuit'
import { numberText } from '../../../shared/lab/report'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench, Point } from './controls'

function symbol(p: Part, reading?: Reading) {
  switch (p.type) {
    case 'battery':
      return <path d="M-50 0H-7 M-7 -20V20 M7 -10V10 M7 0H50" strokeWidth="3" />
    case 'resistor':
      return <path d="M-50 0H-29l5 -10 10 20 10 -20 10 20 10 -20 10 20 5 -10H50" />
    case 'lamp': {
      const brightness = Math.min(1, Math.sqrt(Math.abs(reading?.power ?? 0)))
      return <>
        <path d="M-50 0H-18 M18 0H50" />
        <circle r="25" fill="#ffb220" opacity={brightness * 0.24} stroke="none" />
        <circle r="18" fill={`rgba(255, 189, 28, ${brightness})`} />
        <path d="M-12 -12L12 12 M-12 12L12 -12" />
      </>
    }
    case 'switch': return <>
      <path d={`M-50 0 H-20 L19 ${p.value ? 0 : -20} M20 0H50`} />
      <circle cx="-20" r="3" fill="currentColor" /><circle cx="20" r="3" fill="currentColor" />
    </>
    default: return <><path d="M-50 0H-18 M18 0H50" /><circle r="18" fill="var(--surface)" />
      <text transform={`rotate(${-p.turn * 90})`} fill="currentColor" stroke="none" textAnchor="middle" y="6" fontSize="18" fontWeight="600">{symbols[p.type]}</text></>
  }
}

function label(p: Part, m?: Reading) {
  switch (p.type) {
    case 'battery': return p.value + ' V'
    case 'lamp':
    case 'resistor': return p.value + ' Ω'
    case 'switch': return t(p.value ? 'lab.closed' : 'lab.open')
    case 'voltmeter': return numberText(m?.voltage ?? null) + ' V'
    case 'ammeter': return numberText(m ? m.current * 1000 : null) + ' mA'
  }
}

function place(p: Part, x: number, y: number): Part {
  return { ...p, x: clamp(Math.round(x / 5) * 5, 60, 600), y: clamp(Math.round(y / 5) * 5, 60, 270) }
}

function route(p: Part, a: number, q: Part, b: number) {
  const u = terminal(p, a), v = terminal(q, b)
  const start = `M${u.x} ${u.y}`, end = `L${v.x} ${v.y}`
  if (p.id === q.id) {
    return start + (p.turn % 2 ? `h-36V${v.y}` : `v-36H${v.x}`) + end
  }
  if (p.turn % 2 !== q.turn % 2) return start + (p.turn % 2 ? `V${v.y}` : `H${v.x}`) + end
  if (p.turn % 2) {
    const y = u.y === v.y ? u.y + Math.sign(u.y - p.y) * 26 : (u.y + v.y) / 2
    return start + `V${clamp(y, 4, 326)}H${v.x}` + end
  }
  const x = u.x === v.x ? u.x + Math.sign(u.x - p.x) * 26 : (u.x + v.x) / 2
  return start + `H${clamp(x, 4, 656)}V${v.y}` + end
}

function activate(event: KeyboardEvent, action: () => void) {
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); action() }
}

export function CircuitLab({ setup, change, record, full }: Bench<Circuit>) {
  const board = useRef<SVGSVGElement>(null)
  const [pending, setPending] = useState<number | null>(null)
  const [tip, setTip] = useState<Point | null>(null)
  const [moving, setMoving] = useState<Part | null>(null)
  const [limit, setLimit] = useState(false)
  const parts = setup.parts.map(p => moving?.id === p.id ? moving : p)
  if (moving && !setup.parts.some(p => p.id === moving.id)) parts.push(moving)
  const byId = new Map(parts.map(p => [p.id, p]))
  const get = (n: number) => byId.get(Math.floor(n / 2))!
  const probe = byId.get(setup.probe ?? -1)
  const { readings, issue } = solve(setup)
  const m = probe && readings.get(probe.id)
  function commit(next: Circuit) {
    setPending(null)
    setLimit(false)
    change(next)
  }
  function update(p: Part) {
    commit({ ...setup, probe: p.id, parts: setup.parts.map(old => old.id === p.id ? p : old) })
  }
  function toggle(p: Part) { update(p.type === 'switch' ? { ...p, value: 1 - p.value } : p) }
  function remove(p: Part) {
    const remaining = setup.parts.filter(part => part !== p)
    commit({ ...setup, parts: remaining, probe: remaining[0]?.id ?? null,
      wires: setup.wires.filter(w => w.every(n => Math.floor(n / 2) !== p.id)) })
  }
  function attach(a: number, b: number) {
    setPending(null)
    if (a === b || setup.wires.some(w => w.includes(a) && w.includes(b))) return
    if (setup.wires.length >= wireLimit) { setLimit(true); return }
    commit({ ...setup, wires: [...setup.wires, [a, b]] })
  }
  function choose(n: number) {
    if (pending === null) setPending(n)
    else attach(pending, n)
  }
  function wire(e: PointerEvent, n: number) {
    const svg = board.current!
    let point: Point | null = null
    const origin = terminal(get(n), n)
    drag(e, event => {
      const pos = position(svg, event)
      if (!point && Math.hypot(pos.x - origin.x, pos.y - origin.y) < 12) return
      point = pos
      setTip(pos)
      setPending(n)
    }, cancel => {
      setTip(null)
      if (cancel) { setPending(null); return }
      if (!point) { choose(n); return }
      let closest = n, distance = 22
      for (const p of parts) for (const end of [p.id * 2, p.id * 2 + 1]) {
        const pos = terminal(p, end)
        const d = Math.hypot(pos.x - point.x, pos.y - point.y)
        if (d < distance) { closest = end; distance = d }
      }
      attach(n, closest)
    })
  }
  function move(e: PointerEvent, p: Part, fresh = false) {
    const svg = board.current!, from = position(svg, e)
    let next: Part | null = null
    let inside = false
    drag(e, event => {
      const point = position(svg, event)
      if (Math.hypot(from.x - point.x, from.y - point.y) < 4 && !next) return
      inside = point.x >= 0 && point.x <= 660 && point.y >= 0 && point.y <= 330
      next = fresh ? place(p, point.x, point.y) : place(p, p.x + point.x - from.x, p.y + point.y - from.y)
      setMoving(next)
    }, cancel => {
      setMoving(null)
      if (cancel) return
      if (fresh) {
        if (!next || inside) commit({ ...setup, parts: [...setup.parts, next ?? p], probe: p.id })
      } else if (next) update(next)
      else toggle(p)
    })
  }
  function add(type: ComponentKind, event?: PointerEvent) {
    if (parts.length >= partLimit) { setLimit(true); return }
    let id = 1
    while (byId.has(id)) id++
    const p = part(id, type, 330, 165)
    slots: for (const y of [165, 60, 270]) for (const x of [195, 465, 330, 65, 595]) {
      if (parts.every(q => Math.abs(q.x - x) >= 120 || Math.abs(q.y - y) >= 90)) {
        p.x = x; p.y = y
        break slots
      }
    }
    if (event) move(event, p, true)
    else commit({ ...setup, parts: [...parts, p], probe: p.id })
  }
  const origin = pending !== null && byId.has(Math.floor(pending / 2)) ? terminal(get(pending), pending) : null

  return <div onKeyDown={e => { if (e.key === 'Escape') setPending(null) }}>
    <div className="lab-row lab-palette">
      {componentKinds.map(type => <button key={type} className="lab-grab" onPointerDown={e => add(type, e)}
        onClick={e => { if (e.detail === 0) add(type) }}>
        <svg viewBox="-53 -24 106 48" fill="none" stroke="currentColor" strokeWidth="5">{symbol(part(0, type, 0, 0))}</svg>{t(`lab.${type}`)}
      </button>)}
    </div>
    <svg ref={board} viewBox="0 0 660 330" className="lab-board lab-grid" onPointerDown={() => setPending(null)}>
      {setup.wires.map(([a, b], i) => {
        const d = route(get(a), a, get(b), b)
        const cut = () => commit({ ...setup, wires: setup.wires.filter((_, j) => j !== i) })
        return <g key={i} className="lab-wire" role="button" tabIndex={0} aria-label={t('lab.removeWire') + ' ' + (i + 1)}
          onClick={cut} onKeyDown={e => activate(e, cut)} fill="none" strokeLinejoin="round">
          <path d={d} stroke="transparent" strokeWidth="14" />
          <path d={d} stroke="currentColor" strokeWidth="3" />
        </g>
      })}
      {origin && tip && <line x1={origin.x} y1={origin.y} x2={tip.x} y2={tip.y} stroke="var(--accent)" strokeWidth="3" strokeDasharray="6 4" />}
      {parts.map(p => {
        const vertical = p.turn % 2 !== 0, side = p.x > 470 ? -1 : 1
        return <g key={p.id} className="lab-part" data-type={p.type}>
          <g transform={`translate(${p.x} ${p.y})`} className="lab-grab" role="button" tabIndex={0}
            aria-label={t(`lab.${p.type}`) + ' ' + p.id} onPointerDown={e => move(e, p)}
            onKeyDown={e => {
              activate(e, () => toggle(p))
              if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(p) }
              if (e.key.startsWith('Arrow')) {
                e.preventDefault()
                update(place(p, p.x + (e.key === 'ArrowLeft' ? -5 : e.key === 'ArrowRight' ? 5 : 0),
                  p.y + (e.key === 'ArrowUp' ? -5 : e.key === 'ArrowDown' ? 5 : 0)))
              }
            }}>
            {vertical && <rect x={side === 1 ? 0 : -96} y="-19" width="96" height="38" fill="transparent" />}
            <g transform={`rotate(${90 * p.turn})`}>
              <rect x="-42" y="-25" width="84" height="50" rx="9" fill={p.id === setup.probe ? 'var(--selection)' : 'transparent'} />
              <g stroke="currentColor" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">{symbol(p, readings.get(p.id))}</g>
            </g>
            <g textAnchor={vertical ? side === 1 ? 'start' : 'end' : 'middle'} fill="currentColor" fontSize="15">
              <text x={vertical ? 30 * side : 0} y={vertical ? -5 : -31} fontWeight="600">{symbols[p.type]}{p.id}</text>
              <text x={vertical ? 30 * side : 0} y={vertical ? 15 : 41}>{label(p, readings.get(p.id))}</text>
            </g>
          </g>
          {[2 * p.id, 2 * p.id + 1].map(n => {
            const pt = terminal(p, n)
            return <g key={n} className="lab-end" role="button" tabIndex={0} aria-pressed={pending === n}
              aria-label={symbols[p.type] + p.id + ' ' + t(n % 2 ? 'lab.negative' : 'lab.positive')}
              onPointerDown={e => wire(e, n)} onKeyDown={e => activate(e, () => choose(n))}>
              <circle r="13" cx={pt.x} cy={pt.y} fill="transparent" />
              <circle r="8" cx={pt.x} cy={pt.y} fill={n % 2 ? 'var(--icon-blue)' : 'var(--icon-red)'} />
              <text x={pt.x} y={pt.y + 4.5} textAnchor="middle" fontWeight="bold" fontSize="13" fill="var(--surface)">{n % 2 ? '−' : '+'}</text>
            </g>
          })}
        </g>
      })}
    </svg>
    <div className="lab-row lab-tools">
      <select aria-label={t('lab.layout')} value="" onChange={e => commit(preset(e.target.value as Parameters<typeof preset>[0]))}>
        <option value="" disabled>{t('lab.layout')}</option>
        {(['simple','series','parallel','empty'] as const).map(key => <option key={key} value={key}>{t(`lab.${key}`)}</option>)}
      </select>
      {probe && <>
        <b>{symbols[probe.type]}{probe.id}</b>
        {probe.type === 'switch' && <button onClick={() => toggle(probe)}>{t(probe.value ? 'lab.openSwitch' : 'lab.closeSwitch')}</button>}
        {(probe.type === 'resistor' || probe.type === 'lamp' || probe.type === 'battery') &&
          <Field key={probe.id} name={t(probe.type === 'battery' ? 'lab.voltage' : 'lab.resistance')} value={probe.value}
            min={0.1} max={probe.type === 'battery' ? 100 : 1e6} step={1} unit={probe.type === 'battery' ? 'V' : 'Ω'}
            onChange={value => update({ ...probe, value })} />}
        <div className="lab-spacer" />
        <button title={t('lab.rotate')} aria-label={t('lab.rotate')} onClick={() => update({ ...probe, turn: (probe.turn + 1) % 4 })}><RotateCw /></button>
        <button title={t('lab.remove')} aria-label={t('lab.remove')} onClick={() => remove(probe)}><Trash2 /></button>
      </>}
    </div>
    <div className="lab-row lab-bottom" aria-live="polite">
      {limit || issue ? <span className="lab-error">{t(limit ? 'lab.limit' : `lab.${issue!}`)}</span> :
        pending !== null ? t('lab.wire') : m && <>
          <b>U {numberText(m.voltage)} V</b><b>I {numberText(m.current * 1000)} mA</b><b>P {numberText(m.power * 1000)} mW</b>
          <span className="lab-muted">{m.voltage === null ? t('lab.floating') :
            [...readings.values()].every(r => r.current === 0) ? t('lab.noCurrent') : ''}</span>
        </>}
      <div className="lab-spacer" />
      <RecordButton disabled={full || !m || !!issue || pending !== null} onClick={() => record(setup)} />
    </div>
  </div>
}
