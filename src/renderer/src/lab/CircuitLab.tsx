import { useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { Maximize, Minus, Plus, RotateCw, Trash2 } from 'lucide-react'
import { componentKinds, defaultBoard, maxBoard, minBoard, part, partLimit, preset, solve, symbols, terminal, wireLimit } from '../../../shared/lab/circuit'
import type { Circuit, ComponentKind, Part, Reading } from '../../../shared/lab/circuit'
import { CircuitWires, withoutWires } from './CircuitWires'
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

function ReadingValue({ symbol, name, value, unit }: { symbol: string; name: string; value: number | null; unit: string }) {
  return <div className="lab-meter">
    <span>{name} <i>{symbol}</i></span>{' '}
    <strong>{numberText(value)} <small>{unit}</small></strong>
  </div>
}

function activate(event: KeyboardEvent, action: () => void) {
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); action() }
}

export function CircuitLab({ setup, change, record, full }: Bench<Circuit>) {
  const board = useRef<SVGSVGElement>(null)
  const settings = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<typeof defaultBoard | null>(null)
  const [zoom, setZoom] = useState<number | null>(1)
  const width = size?.width ?? setup.width ?? defaultBoard.width
  const height = size?.height ?? setup.height ?? defaultBoard.height
  const pins = setup.vias?.flatMap(v => v ?? []) ?? []
  const minWidth = Math.ceil(Math.max(minBoard.width, ...setup.parts.map(p => p.x + 55), ...pins.map(p => p.x + 4)))
  const minHeight = Math.ceil(Math.max(minBoard.height, ...setup.parts.map(p => p.y + 55), ...pins.map(p => p.y + 4)))
  function resize(e: PointerEvent) {
    const scale = board.current!.getScreenCTM()!.a
    let next = { width, height }
    drag(e, evt => {
      next = {
        width: clamp(Math.round(width + (evt.clientX - e.clientX) / scale), minWidth, maxBoard.width),
        height: clamp(Math.round(height + (evt.clientY - e.clientY) / scale), minHeight, maxBoard.height)
      }
      setSize(next)
    }, cancel => {
      setSize(null)
      if (!cancel && (next.width !== width || next.height !== height)) commit({ ...setup, ...next })
    })
  }
  function place(p: Part, x: number, y: number) {
    return { ...p, x: clamp(Math.round(x / 5) * 5, 55, width - 55), y: clamp(Math.round(y / 5) * 5, 55, height - 55) }
  }
  const [pending, setPending] = useState<number | null>(null)
  const [tip, setTip] = useState<Point | null>(null)
  const [moving, setMoving] = useState<Part | null>(null)
  const [limit, setLimit] = useState(false)
  const parts = moving ? setup.parts.map(p => moving.id === p.id ? moving : p) : setup.parts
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
    const next = withoutWires(setup, w => w.some(n => Math.floor(n / 2) === p.id))
    commit({ ...next, parts: remaining, probe: remaining[0]?.id ?? null })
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
      inside = point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height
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
    const p = part(id, type, Math.round(width / 2), Math.round(height / 2))
    slots: for (let y = 60; y <= height - 55; y += 105) for (let x = 65; x <= width - 55; x += 130) {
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
    <div className="lab-viewport">
      <svg ref={board} viewBox={`0 0 ${width} ${height}`} className="lab-board lab-grid"
        style={{ width: zoom === null ? '100%' : (width / defaultBoard.width * zoom * 100) + '%', backgroundSize: `${2000 / width}% ${2000 / height}%` }}
        onPointerDown={() => setPending(null)}>
        <CircuitWires setup={setup} parts={parts} width={width} height={height} commit={commit} />
        {origin && tip && <line x1={origin.x} y1={origin.y} x2={tip.x} y2={tip.y} stroke="var(--accent)" strokeWidth="3" strokeDasharray="6 4" />}
        {parts.map(p => {
          const vertical = p.turn % 2 !== 0, side = p.x > width - 190 ? -1 : 1
          return <g key={p.id} className="lab-part" data-type={p.type}>
            <g transform={`translate(${p.x} ${p.y})`} className="lab-grab" role="button" tabIndex={0}
              aria-label={t(`lab.${p.type}`) + ' ' + p.id} onPointerDown={e => move(e, p)}
              onDoubleClick={e => {
                if (!['battery', 'resistor', 'lamp'].includes(p.type)) return
                e.preventDefault()
                const input = settings.current?.querySelector('input')
                input?.focus()
                input?.select()
              }}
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
    </div>
    <div className="lab-row lab-board-controls">
      <Field name={t('lab.boardWidth')} min={minWidth} max={maxBoard.width} value={width} step={20} unit=""
        onChange={w => commit({ ...setup, width: Math.round(w) })} />
      <Field name={t('lab.boardHeight')} min={minHeight} max={maxBoard.height} value={height} step={20} unit=""
        onChange={h => commit({ ...setup, height: Math.round(h) })} />
      <div className="lab-spacer" />
      <button title={t('lab.zoomOut')} aria-label={t('lab.zoomOut')} disabled={zoom === 0.5}
        onClick={() => setZoom(Math.max(.5, (zoom ?? defaultBoard.width / width) - .25))}><Minus /></button>
      <button title={t('lab.fit')} aria-label={t('lab.fit')} onClick={() => setZoom(zoom === null ? 1 : null)}>
        <Maximize />{zoom === null ? t('lab.fit') : Math.round(zoom * 100) + '%'}</button>
      <button title={t('lab.zoomIn')} aria-label={t('lab.zoomIn')} disabled={zoom === 2}
        onClick={() => setZoom(Math.min(2, (zoom ?? defaultBoard.width / width) + .25))}><Plus /></button>
      {setup.vias?.some(Boolean) && <button onClick={() => commit({ ...setup, vias: undefined })}>{t('lab.autoRoute')}</button>}
      <span className="lab-resize" onPointerDown={resize} title={t('lab.resizeBoard')} aria-label={t('lab.resizeBoard')}>
        <svg viewBox="0 0 20 20" stroke="currentColor" strokeWidth="2"><path d="M4 17L17 4 M10 17L17 10 M16 17L17 16" /></svg>
      </span>
    </div>
    <div className="lab-row lab-tools" ref={settings}>
      <select aria-label={t('lab.layout')} value="" onChange={e => {
        const template = preset(e.target.value as Parameters<typeof preset>[0])
        commit({ ...template, width: Math.max(width, template.parts.length ? defaultBoard.width : 0),
          height: Math.max(height, template.parts.length ? defaultBoard.height : 0) })
      }}>
        <option value="" disabled>{t('lab.layout')}</option>
        {(['simple','series','parallel','empty'] as const).map(key =>
          <option key={key} value={key}>{t(key === 'series' ? 'lab.circuit.series' : `lab.${key}`)}</option>)}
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
          <div className="lab-meters">
            <ReadingValue symbol="U" name={t('lab.voltage')} value={m.voltage} unit="V" />
            <ReadingValue symbol="I" name={t('lab.current')} value={m.current * 1000} unit="mA" />
            <ReadingValue symbol="P" name={t('lab.power')} value={m.power * 1000} unit="mW" />
          </div>
          <span className="lab-muted">{m.voltage === null ? t('lab.floating') :
            [...readings.values()].every(r => r.current === 0) ? t('lab.noCurrent') : ''}</span>
        </>}
      <div className="lab-spacer" />
      <RecordButton disabled={full || !m || !!issue || pending !== null} onClick={() => record(setup)} />
    </div>
  </div>
}
