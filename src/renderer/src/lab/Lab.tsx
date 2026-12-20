import { useState } from 'react'
import { CodeXml, FlaskConical, Play, RotateCcw, Table2, Trash2, Unplug } from 'lucide-react'
import { initial, maxRecords } from '../../../shared/lab/session'
import type { Session, Setup } from '../../../shared/lab/session'
import { labMarkdown, measurements } from '../../../shared/lab/report'
import { t, useLocale } from '../i18n'
import { CircuitLab } from './CircuitLab'
import { PendulumLab } from './PendulumLab'
import { TitrationLab } from './TitrationLab'
import './lab.css'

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
  const Icon = kind === 'circuit' ? Unplug : kind === 'titration' ? FlaskConical : Play
  return <section className={`lab lab-${kind}`} aria-label={t(`lab.${kind}`)} inert={locked}>
    <div className="lab-heading">
      <Icon size={17} /><strong>{t(`lab.${kind}`)}</strong><span>{t('lab.simulation')}</span>
      <div className="lab-spacer" />
      <button title={t('lab.reset')} aria-label={t('lab.reset')} onClick={() => restore(initial(kind))}><RotateCcw /></button>
      {edit && <button title={t('lab.source')} aria-label={t('lab.source')} onClick={edit}><CodeXml /></button>}
    </div>
    <details className="lab-guide"><summary title={t('lab.help')}>{t(`lab.${kind}Hint`)}</summary>{t(`lab.${kind}Guide`)}</details>
    {setup.kind === 'pendulum' ? <PendulumLab key={revision} {...props} setup={setup} /> :
      setup.kind === 'circuit' ? <CircuitLab key={revision} {...props} setup={setup} /> :
        <TitrationLab key={revision} {...props} setup={setup} />}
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
