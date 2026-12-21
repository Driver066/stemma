import { useRef, useState } from 'react'
import { ArrowRightLeft } from 'lucide-react'
import { families, familyFormula, transformModel, validTransform } from '../../../shared/lab/transform'
import type { Family, Transform } from '../../../shared/lab/transform'
import { t } from '../i18n'
import { Field, RecordButton } from './controls'
import type { Bench, Point } from './controls'
import { TransformGraph } from './TransformGraph'
import './transform.css'

function point(p: Point) {
  const n = (v: number) => Number(v.toPrecision(5))
  return Number.isFinite(p.x) && Number.isFinite(p.y) ? `(${n(p.x)}, ${n(p.y)})` : t('lab.transform.undefined')
}

export function TransformLab({ setup, change, record, full }: Bench<Transform>) {
  const [preview, setPreview] = useState<Transform | null>(null)
  const [invalid, setInvalid] = useState(false)
  const sliding = useRef<Transform | null>(null)
  const s = preview ?? setup
  const model = transformModel(s)
  const inverse = s.mode === 'inverse', compose = s.mode === 'compose'

  function commit(next: Transform) {
    setPreview(null)
    setInvalid(!validTransform(next))
    if (validTransform(next)) change(next)
  }
  function choose(patch: Partial<Transform>) {
    const next = { ...s, ...patch }
    // Start the inverse on the chosen branch. The probe can still move
    // outside it afterwards to test the restriction.
    if (next.mode === 'inverse' && (next.family === 'square' || next.family === 'abs')) {
      next.u = (next.branch === 'negative' ? -1 : 1) * Math.abs(next.u)
    }
    commit(next)
  }

  function family(key: 'family' | 'inner') {
    return <label>{key === 'family' ? 'f(x)' : 'h(x)'} =
      <select aria-label={t(key === 'family' ? 'lab.transform.function' : 'lab.transform.inner')} value={s[key]}
        onChange={e => choose({ [key]: e.target.value as Family })}>
        {families.map(f => <option key={f} value={f}>{familyFormula(f)}</option>)}
      </select>
    </label>
  }

  function control(key: 'a' | 'b' | 'c' | 'd' | 'u') {
    const scale = key === 'a' || key === 'b'
    const max = scale ? 5 : 10
    return <div className="transform-control">
      <Field name={key} value={s[key]} min={-max} max={max} unit="" step={0.1}
        onChange={value => commit({ ...s, [key]: value })} />
      <input type="range" aria-label={key} min={-max} max={scale ? 4.9 : max} step={0.1}
        value={scale && s[key] > 0 ? s[key] - 0.1 : s[key]} aria-valuetext={String(s[key])}
        onPointerDown={e => {
          if (e.button !== 0 || !e.isPrimary) return
          sliding.current = s
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onChange={e => {
          let value = e.target.valueAsNumber
          if (scale && value >= 0) value = Math.round(10 * value + 1) / 10
          const next = { ...s, [key]: value }
          if (sliding.current) {
            sliding.current = next
            setPreview(next)
          } else commit(next)
        }}
        onPointerCancel={() => { sliding.current = null; setPreview(null) }}
        onLostPointerCapture={() => {
          const next = sliding.current
          sliding.current = null
          if (next && next[key] !== setup[key]) commit(next)
          else setPreview(null)
        }} />
    </div>
  }

  const properties = ['domain', 'range', 'zeros', 'asymptotes'] as const
  return <>
    <div className="lab-row transform-mode">
      {(['transform', 'compose', 'inverse'] as const).map(mode =>
        <button key={mode} aria-pressed={s.mode === mode} onClick={() => choose({ mode })}>
          {t(mode === 'transform' ? 'lab.transform.mode' : `lab.transform.${mode}`)}
        </button>)}
      <div className="lab-spacer" />
      {family('family')}
      {compose && <>
        <button title={t('lab.transform.swap')} onClick={() => choose({ family: s.inner, inner: s.family })}><ArrowRightLeft /></button>
        {family('inner')}
      </>}
      {inverse && (s.family === 'square' || s.family === 'abs') &&
        <select aria-label={t('lab.transform.branch')} value={s.branch}
          onChange={e => choose({ branch: e.target.value as Transform['branch'] })}>
          <option value="positive">x ≥ 0</option>
          <option value="negative">x ≤ 0</option>
        </select>}
    </div>
    <div className="transform-functions">
      <span>{compose ? 'h' : 'f'}(x) = {model.original}</span>
      <span>g(x) = {inverse ? 'f⁻¹(x) = ' : compose ? 'f(h(x)) = ' : 'a f(b(x − c)) + d = '}{model.formula}</span>
      {inverse && <span>y = x</span>}
    </div>
    <TransformGraph s={s} model={model} preview={setPreview} commit={commit} />
    <div className="lab-row transform-probe">
      {control('u')}
      <div className="transform-pair">
        <b>P {point(model.p)}</b> → <b>Q {point(model.q)}</b>
      </div>
      <RecordButton disabled={full} onClick={() => record(s)} />
    </div>
    {s.mode === 'transform' &&
      <div className="transform-params">{control('a')}{control('b')}{control('c')}{control('d')}</div>}
    {invalid && <div role="alert" className="lab-error">{t('lab.transform.scale')}</div>}
    <dl className="lab-bottom transform-facts">
      {properties.map(key => <div key={key}>
        <dt>{t(`lab.transform.${key}`)}</dt><dd>{model[key]}</dd>
      </div>)}
      {model.holes.length > 0 && <div>
        <dt>{t('lab.transform.holes')}</dt><dd>{model.holes.map(point).join(', ')}</dd>
      </div>}
    </dl>
  </>
}
