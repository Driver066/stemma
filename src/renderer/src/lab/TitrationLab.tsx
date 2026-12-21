import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { ArrowUpDown, Droplet, RotateCcw } from 'lucide-react'
import { acids, aligned, bases, dose, equivalent, indicators, pH, transition } from '../../../shared/lab/titration'
import type { Indicator, Titration } from '../../../shared/lab/titration'
import { numberText, volumeError } from '../../../shared/lab/report'
import { t } from '../i18n'
import { clamp, drag, Field, position, RecordButton } from './controls'
import type { Bench } from './controls'
import './titration.css'

const X = (v: number) => 32 + v * 6
const Y = (ph: number) => 255 - ph * 16

function Curve({ s }: { s: Titration }) {
  const { volume, base, molarity, acid, baseType, acidInBurette } = s
  const titrant = (acidInBurette ? acids[acid] : bases[baseType]).formula
  const eq = equivalent(s)
  const curve = useMemo(() => {
    // Sample densely on both sides of the equivalence point, even when
    // it falls between the graduations of the burette.
    const grid = Array.from({ length: 251 }, (_, i) => i * 0.2)
    for (const offset of [0, 0.00001, 0.0001, 0.001, 0.01, 0.05, 0.1]) grid.push(eq - offset, eq + offset)
    return grid.filter(v => v >= 0 && v <= 50).sort((a,b) => a-b).map(v => `${X(v)},${Y(pH(s, v))}`).join(' ')
  }, [volume, base, molarity, acid, baseType, acidInBurette, eq])
  const { low, high } = indicators[s.indicator]
  const x = X(s.added), y = Y(pH(s))
  return <svg className="lab-curve" viewBox="0 0 354 306" role="img" aria-label={t('lab.curve', { formula: titrant })}>
    <g fill="var(--text-muted)" fontSize="13">
      {[0, 2, 4, 6, 8, 10, 12, 14].map(ph => <g key={ph}>
        <path d={`M32 ${Y(ph)}h300`} stroke="var(--border)" />
        <text x="23" y={Y(ph) + 4} textAnchor="end">{ph}</text></g>)}
      {[0, 10, 20, 30, 40, 50].map(v => <text key={v} x={X(v)} y="274" textAnchor="middle">{v}</text>)}
      <text x="5" y="14">pH</text><text x="182" y="297" textAnchor="middle">{titrant} (mL)</text>
    </g>
    <rect x="32" y={Y(high)} width="300" height={Y(low) - Y(high)} fill="var(--icon-teal)" opacity=".13" />
    {eq <= 50 && <line x1={X(eq)} x2={X(eq)} y1="31" y2="255" stroke="var(--icon-orange)" strokeDasharray="4 4" strokeWidth="1.6" />}
    <polyline points={curve} fill="none" stroke="var(--accent)" strokeWidth="2.6" strokeLinejoin="round" />
    <path d={`M32 ${y} H${x} V255`} stroke="var(--text-muted)" strokeDasharray="3 3" fill="none" />
    <circle cx={x} cy={y} r="6" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
  </svg>
}

export function TitrationLab({ setup, change, record, full }: Bench<Titration>) {
  const [preview, setPreview] = useState<Titration | null>(null)
  const [rate, setRate] = useState(0)
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  const s = preview ?? setup
  const { from, to, low, high } = indicators[s.indicator]
  const f = transition(s), eq = equivalent(s), ready = aligned(s) && s.added < 50
  const colorless = s.indicator === 'phenolphthalein' || s.indicator === 'thymolphthalein'
  const middle = s.indicator === 'bromothymol' || s.indicator === 'bromocresolGreen' ? '#24ab69' : null
  const mix = (a: string, b: string, ratio: number) => `color-mix(in srgb, ${b} ${ratio * 100}%, ${a})`
  const color = !middle ? mix(from, to, f) : f < .5 ? mix(from, middle, 2 * f) : mix(middle, to, 2 * f - 1)
  const level = 300 - (s.added + s.volume) * 0.41
  const half = 49 - (303 - level) * 0.56
  const patch = (values: Partial<Titration>) => change({ ...s, ...values })
  function slide(e: PointerEvent<SVGGElement>, key: 'flask' | 'burette') {
    const svg = e.currentTarget.ownerSVGElement!
    const x = position(svg, e).x
    let next = s
    drag(e, event => {
      const dx = position(svg, event).x - x
      next = { ...s, [key]: clamp(Math.round(s[key] + dx), 62, 224) }
      setPreview(next)
    }, cancel => {
      setPreview(null)
      if (!cancel && next !== s) change(next)
    })
  }

  function dispense(e: PointerEvent<SVGGElement>) {
    if (!ready || e.button !== 0 || !e.isPrimary) return
    const svg = e.currentTarget.ownerSVGElement!
    const x = position(svg, e).x
    let speed = 0.25, last = performance.now(), delivered = 0
    function flow(now: number) {
      delivered += (clamp(now - last, 0, 100) / 1000) * speed
      last = now
      const added = dose(s, Math.floor(delivered * 20) / 20)
      setPreview(old => old?.added === added ? old : { ...s, added })
      if (added < 50) frame.current = requestAnimationFrame(flow)
      else setRate(0)
    }
    setRate(speed)
    frame.current = requestAnimationFrame(flow)
    drag(e, event => {
      speed = clamp(Math.round((position(svg, event).x - x) * 2) / 20, 0.05, 5)
      setRate(speed)
    }, cancel => {
      cancelAnimationFrame(frame.current)
      setRate(0)
      setPreview(null)
      if (!cancel) patch({ added: dose(s, Math.max(1, Math.floor(delivered * 20)) / 20) })
    })
  }

  function reagent(vessel: 'burette' | 'flask') {
    const acid = (vessel === 'burette') === s.acidInBurette
    return <div className="lab-row lab-reagent">
      <b>{t(`lab.${vessel}`)}</b>
      {acid
        ? <select aria-label={t('lab.acid')} value={s.acid} onChange={e => patch({ acid: e.target.value as Titration['acid'], added: 0 })}>
          {Object.entries(acids).map(([id, a]) => <option key={id} value={id}>{a.formula}</option>)}
        </select>
        : <select aria-label={t('lab.base')} value={s.baseType} onChange={e => patch({ baseType: e.target.value as Titration['baseType'], added: 0 })}>
          {Object.entries(bases).map(([id, b]) => <option key={id} value={id}>{b.formula}</option>)}
        </select>}
      <Field name={t(acid ? 'lab.acidM' : 'lab.baseM')} value={acid ? s.molarity : s.base} min={0.001} max={1}
        step={0.001} unit="M" onChange={v => patch({ [acid ? 'molarity' : 'base']: v, added: 0 })} />
      {vessel === 'flask' && <Field name={t('lab.volume')} value={s.volume} min={1} max={50} step={1}
        unit="mL" onChange={volume => patch({ volume, added: 0 })} />}
    </div>
  }

  return <>
    <div className="lab-reagents">
      {reagent('burette')}
      {reagent('flask')}
      <button onClick={() => patch({ acidInBurette: !s.acidInBurette, added: 0 })}>
        <ArrowUpDown />{t('lab.swap')}
      </button>
    </div>
    <div className="lab-row lab-mixture">
      <label>{t('lab.indicator')} <select aria-label={t('lab.indicator')} value={s.indicator} onChange={e => patch({ indicator: e.target.value as Indicator })}>
        {(Object.keys(indicators) as Indicator[]).map(key => <option key={key} value={key}>{t(`lab.${key}`)}</option>)}
      </select></label>
      <span className="lab-muted lab-transition">{t('lab.transition')} {low}
        <span aria-hidden style={{ background: `linear-gradient(to right, ${[from, middle, to].filter(Boolean).join(',')})` }} />
        {high}
      </span>
      <div className="lab-spacer" />
      <label><input type="checkbox" checked={s.blind} onChange={e => patch({ blind: e.target.checked })} />{t('lab.hide')}</label>
    </div>
    {s.acid === 'H2SO4' && <p className="lab-muted">{t('lab.sulfate')}</p>}
    {s.acid !== 'H2SO4' && acids[s.acid].ka && bases[s.baseType].kb && <p className="lab-muted">{t('lab.weakPair')}</p>}
    <div className="lab-chemistry lab-board">
      <svg viewBox="0 0 286 336" className="lab-glass">
        <path d="M25 316V16" stroke="var(--border-strong)" strokeWidth="8" strokeLinecap="round" />
        <path d={`M25 74H${s.burette}`} stroke="var(--text-muted)" strokeWidth="6" />
        <circle cx="25" cy="74" r="10" fill="var(--text-muted)" />
        <circle cx="25" cy="74" r="5" fill="var(--border-strong)" />
        <rect x="10" y="316" width="266" height="9" rx="4" fill="var(--text-faint)" />
        <g transform={`translate(${s.burette} 0)`}>
          <g className="lab-grab" aria-label={t('lab.burette')} onPointerDown={e => slide(e, 'burette')}>
            <rect x="-22" y="8" width="48" height="146" fill="transparent" />
            <path d="M-13 12V148L-4 158V187L0 195L4 187V158L13 148V12" stroke="var(--icon-teal)" strokeWidth="2" fill="var(--surface)" />
            <path d={`M-11 ${23 + 2.4 * s.added}q11 4 22 0V147L3 157V187L0 192L-3 187V157L-11 147Z`} fill="#62bfdf" opacity=".45" />
            {Array.from({length:51}, (_,i) => <path key={i} d={`M-13 ${25 + 2.4 * i}h${i%5 ? 4 : 9}`} stroke="var(--text-muted)" />)}
            {[0,10,20,30,40,50].map(n => <text key={n} fill="currentColor" x="18" y={29+n*2.4} fontSize="12">{n}</text>)}
            <rect x="-16" y="70" width="32" height="8" rx="3" fill="var(--text-muted)" />
            <text x="18" y="14" fontSize="12" fill="var(--text-muted)">mL</text>
          </g>
          <g className="lab-tap" role="button" aria-label={t('lab.tap')} aria-disabled={!ready} tabIndex={0}
            onKeyDown={e => {
              if (ready && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); patch({ added: dose(s, 0.05) }) }
            }} onPointerDown={dispense}>
            <rect x="-34" y="151" width="68" height="31" fill="transparent" />
            <rect x="-25" y="161" width="50" height="10" rx="4" fill="var(--text-faint)" />
            <rect x={-31 + rate * 5} y="154" width="11" height="24" rx="4" fill="var(--accent)" />
            <circle cy="166" r="7" fill="var(--icon-teal)" />
            <path d="M13 166h21m-6 -5 6 5-6 5" stroke="var(--accent)" strokeWidth="2" fill="none" />
          </g>
          {rate > 0 && <path className="lab-drop" d="M0 193Q-8 204 0 204Q8 204 0 193" fill="#48b6df" />}
        </g>
        <g className="lab-grab" aria-label={t('lab.flask')} transform={`translate(${s.flask} 0)`} onPointerDown={e => slide(e, 'flask')}>
          <path d="M-16 218V245L-51 304Q-56 315-41 315H41Q56 315 51 304L16 245V218" fill="var(--surface)" fillOpacity=".48" stroke="var(--icon-teal)" strokeWidth="2" />
          <ellipse cy="218" rx="19" ry="3" stroke="var(--icon-teal)" strokeWidth="2" fill="var(--surface)" />
          <path d={`M${-half} ${level}q${half} 6 ${2*half} 0L49 305Q52 313 41 313H-41Q-52 313-49 305Z`} fill={color} opacity={colorless ? 0.35 + 0.65 * f : 0.85} />
          <path d="M-8 225V247L-37 300" stroke="white" strokeOpacity=".55" strokeWidth="5" fill="none" strokeLinecap="round" />
        </g>
        <text x="279" y="199" textAnchor="end" fontSize="13" fill="var(--accent)">{rate > 0 && rate.toFixed(2) + ' mL/s'}</text>
      </svg>
      <div className="lab-graph">
        {s.blind ? <div className="lab-blind"><Droplet size={32} fill={color} />{t('lab.blind')}</div> : <Curve s={s} />}
      </div>
    </div>
    <div className="lab-row lab-tools">
      <b>{t('lab.added')} {s.added.toFixed(2)} mL</b>
      {!s.blind && <><b>pH {pH(s).toFixed(3)}</b><span className="lab-equivalence">{t('lab.equivalence')} {numberText(eq)} mL</span>
        <span>{t('lab.error')} {volumeError(s.added, eq)} mL</span></>}
    </div>
    {!aligned(s) ? <div className="lab-row lab-error">{t('lab.misaligned')}<button onClick={() => patch({ flask: s.burette })}>{t('lab.align')}</button></div>
      : eq > 50 && !s.blind && <div className="lab-error">{t('lab.outside')}</div>}
    <div className="lab-row lab-bottom">
      <button disabled={!ready} className="lab-primary" onClick={() => patch({ added: dose(s, 0.05) })}><Droplet />{t('lab.drop')} · 0.05 mL</button>
      {[1,5].map(v => <button key={v} disabled={!ready || s.added + v > 50} onClick={() => patch({ added: dose(s, v) })}>+{v} mL</button>)}
      <button disabled={!s.added} onClick={() => patch({ added: dose(s, -0.05) })}>{t('lab.back')}</button>
      <button disabled={!s.added} title={t('lab.refill')} aria-label={t('lab.refill')} onClick={() => patch({ added: 0 })}><RotateCcw /></button>
      <div className="lab-spacer" />
      {s.blind ? <button className="lab-record" disabled={full || !s.added} onClick={() => record({ ...s, blind: false })}>{t('lab.endpoint')}</button> :
        <RecordButton disabled={full} onClick={() => record(s)} />}
    </div>
  </>
}
