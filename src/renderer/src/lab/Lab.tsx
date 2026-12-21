import { useState } from 'react'
import { ChartSpline } from 'lucide-react'
import { Atom, CircleDot, CodeXml, FlaskConical, Gauge, Magnet, MoveUpRight, Play, RotateCcw, Sun, Table2, Trash2, Unplug, Waves } from 'lucide-react'
import type { Bench } from './controls'
import { initial, maxRecords } from '../../../shared/lab/session'
import type { Session, Setup } from '../../../shared/lab/session'
import { labMarkdown, measurements } from '../../../shared/lab/report'
import { t, useLocale } from '../i18n'
import { CircuitLab } from './CircuitLab'
import { PendulumLab } from './PendulumLab'
import { TitrationLab } from './TitrationLab'
import { TransformLab } from './TransformLab'
import { CollisionLab } from './CollisionLab'
import { InclineLab } from './InclineLab'
import { RcLab } from './RcLab'
import { SpringLab } from './SpringLab'
import { SlitsLab } from './SlitsLab'
import { Orbit } from 'lucide-react'
import { PhasorLab } from './PhasorLab'
import { PistonLab } from './PistonLab'
import { ProjectileLab } from './ProjectileLab'
import { RollingLab } from './RollingLab'
import { FieldLab } from './FieldLab'
import { InductionLab } from './InductionLab'
import { StandingLab } from './StandingLab'
import { Sigma, Tangent } from 'lucide-react'
import { SeriesLab } from './SeriesLab'
import { SecantLab } from './SecantLab'
import { PhotoelectricLab } from './PhotoelectricLab'
import './lab.css'

const icons = {
  transform: ChartSpline,
  projectile: MoveUpRight, rolling: CircleDot, field: Atom, induction: Magnet, standing: Waves, photoelectric: Sun,
  phasor: Orbit,
  pendulum: Play, spring: Play, incline: Play, collision: Play, circuit: Unplug, rc: Unplug, slits: Waves,
  series: Sigma, secant: Tangent,
  titration: FlaskConical, piston: Gauge
}

interface Props {
  data: Session
  save: (next: Session) => void
  edit?: () => void
  insert: (table: string) => void
  locked: boolean
}

export function Lab({ data: { setup, records }, save, edit, insert, locked }: Props) {
  useLocale()
  const [revision, setRevision] = useState(0)
  const { kind } = setup
  const full = records.length >= maxRecords
  function change(next: Setup) { save({ setup: next, records }) }
  function restore(next: Setup) { setRevision(n => n + 1); change(next) }
  function record(next: Setup) {
    if (!full) save({ setup: next, records: [...records, next] })
  }
  const props = { change, record, full }
  const Icon = icons[kind]
  return <section className={`lab lab-${kind}`} aria-label={t(`lab.${kind}`)} inert={locked}>
    <div className="lab-heading">
      <Icon size={17} /><strong>{t(`lab.${kind}`)}</strong><span>{t('lab.simulation')}</span>
      <div className="lab-spacer" />
      <button title={t('lab.reset')} aria-label={t('lab.reset')} onClick={() => restore(initial(kind))}><RotateCcw /></button>
      {edit && <button title={t('lab.source')} aria-label={t('lab.source')} onClick={edit}><CodeXml /></button>}
    </div>
    <details className="lab-guide"><summary title={t('lab.help')}>{t(`lab.${kind}Hint`)}</summary>{t(`lab.${kind}Guide`)}</details>
    <Apparatus key={revision} {...props} setup={setup} />
    {full && <div className="lab-error">{t('lab.full')}</div>}
    {records.length > 0 && <div className="lab-log">
      <div className="lab-row"><b>{t('lab.records')} · {records.length}</b><div className="lab-spacer" />
        <button onClick={() => insert(labMarkdown(records, t))}><Table2 />{t('lab.insert')}</button>
      </div>
      <div className="lab-scroll"><table>
        <thead><tr><th>#</th>{measurements(records[0], t).headers.map(h => <th key={h}>{h}</th>)}<th /></tr></thead>
        <tbody>{records.map((row, i) => <tr key={i}>
          <td>{i + 1}</td>{measurements(row, t).values.map((v, j) => <td key={j}>{v}</td>)}
          <td><button title={t('lab.restore')} aria-label={t('lab.restore')} onClick={() => restore(row)}><RotateCcw /></button>
            <button title={t('lab.remove')} aria-label={t('lab.remove')} onClick={() => save({ setup, records: records.filter((_, j) => j !== i) })}><Trash2 /></button>
          </td>
        </tr>)}</tbody>
      </table></div>
    </div>}
  </section>
}

function Apparatus(props: Bench<Setup>) {
  const { setup } = props
  switch (setup.kind) {
    case 'pendulum': return <PendulumLab {...props} setup={setup} />
    case 'circuit': return <CircuitLab {...props} setup={setup} />
    case 'titration': return <TitrationLab {...props} setup={setup} />
    case 'transform': return <TransformLab {...props} setup={setup} />
    case 'collision': return <CollisionLab {...props} setup={setup} />
    case 'incline': return <InclineLab {...props} setup={setup} />
    case 'rc': return <RcLab {...props} setup={setup} />
    case 'spring': return <SpringLab {...props} setup={setup} />
    case 'slits': return <SlitsLab {...props} setup={setup} />
    case 'phasor': return <PhasorLab {...props} setup={setup} />
    case 'piston': return <PistonLab {...props} setup={setup} />
    case 'projectile': return <ProjectileLab {...props} setup={setup} />
    case 'rolling': return <RollingLab {...props} setup={setup} />
    case 'field': return <FieldLab {...props} setup={setup} />
    case 'induction': return <InductionLab {...props} setup={setup} />
    case 'standing': return <StandingLab {...props} setup={setup} />
    case 'series': return <SeriesLab {...props} setup={setup} />
    case 'secant': return <SecantLab {...props} setup={setup} />
    case 'photoelectric': return <PhotoelectricLab {...props} setup={setup} />
  }
}
