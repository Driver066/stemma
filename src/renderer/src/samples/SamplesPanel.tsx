import { BuildProfiles } from '../run/BuildProfiles'
import { useEffect, useRef, useState } from 'react'
import { CircleCheck, CircleDashed, CircleX, Clock3, Copy, FileCode2, ListChecks, Play, PlayCircle, Plus, RefreshCw, RotateCw, Save, Square, Trash2, TriangleAlert } from 'lucide-react'
import { baseName } from '../../../shared/paths'
import { MAX_CASES, MAX_TIMEOUT, MIN_TIMEOUT, sampleLanguageOfFile } from '../../../shared/samples'
import type { SampleCase, SampleResult } from '../../../shared/samples'
import { PanelEmpty, PanelHeader } from '../panels/PanelHeader'
import { t, useLocale } from '../i18n'
import { FileFields } from './FileFields'
import { blankSample, editSet, failedCases, loadSamples, runCases, saveSamples, selectSample, stale, stopSamples, useSamples, useSource } from './store'
import type { Book } from './store'
import './samples.css'

interface Props {
  active: boolean
  path: string | null
}

function Editor({ book, sample }: { book: Book; sample: SampleCase }) {
  const { set } = book
  const fileCount = sample.inputs.length + sample.outputs.length
  const [files, setFiles] = useState(fileCount > 0 && sample.stdout === null)
  const [deleting, setDeleting] = useState(false)
  const previousOutput = useRef('')
  const patch = (change: Partial<SampleCase>): void => {
    const cases = set.cases.map((c) => c === sample ? { ...c, ...change } : c)
    editSet(book, { ...set, cases })
  }
  const duplicate = (): void => {
    const copy = { ...sample, id: crypto.randomUUID(), name: t('samples.clone', { name: sample.name }).slice(0, 100) }
    const cases = set.cases.slice()
    cases.splice(cases.indexOf(sample) + 1, 0, copy)
    editSet(book, { ...set, cases }, copy.id)
  }
  const remove = (): void => {
    const i = set.cases.indexOf(sample)
    const cases = set.cases.filter((c) => c !== sample)
    editSet(book, { ...set, cases }, cases[Math.min(i, cases.length - 1)]?.id ?? '')
  }
  return (
    <>
      <div className="sample-name-row">
        <input
          className="sample-name" value={sample.name} onChange={(e) => patch({ name: e.target.value })}
          maxLength={100} aria-label={t('samples.name')} placeholder={t('samples.name')}
        />
        {deleting ? (
          <>
            <button type="button" className="sample-remove" onClick={remove}>{t('samples.confirm')}</button>
            <button type="button" onClick={() => setDeleting(false)}>{t('samples.cancel')}</button>
          </>
        ) : (
          <>
            <button type="button" className="icon-button" aria-label={t('samples.duplicate')} title={t('samples.duplicate')} disabled={set.cases.length >= MAX_CASES} onClick={duplicate}>
              <Copy size={14} />
            </button>
            <button type="button" className="icon-button" aria-label={t('samples.delete')} title={t('samples.delete')} onClick={() => setDeleting(true)}>
              <Trash2 size={14} />
            </button>
          </>
        )}
      </div>
      <div className="sample-mode">
        <button type="button" aria-pressed={!files} onClick={() => setFiles(false)}>{t('samples.console')}</button>
        <button type="button" aria-pressed={files} onClick={() => setFiles(true)}>
          {t('samples.files')}{fileCount > 0 && <span>{fileCount}</span>}
        </button>
      </div>
      {files ? (
        <>
          <FileFields output={false} files={sample.inputs} onChange={(inputs) => patch({ inputs })} />
          <FileFields output files={sample.outputs} onChange={(outputs) => patch({ outputs })} />
          <label className="sample-switch">
            <input type="checkbox" checked={!!sample.strictFiles} onChange={(e) => patch({ strictFiles: e.target.checked })} />
            {t('samples.strict')}
          </label>
        </>
      ) : (
        <>
          <label className="sample-field-label" htmlFor="sample-input">{t('samples.stdin')}</label>
          <textarea id="sample-input" className="sample-stdin" value={sample.stdin} rows={3} spellCheck={false}
            placeholder={t('samples.inputHint')} onChange={(e) => patch({ stdin: e.target.value })} />
          <label className="sample-switch">
            <input
              className="sample-check-stdout" type="checkbox" checked={sample.stdout !== null}
              onChange={(e) => {
                if (!e.target.checked) previousOutput.current = sample.stdout ?? ''
                patch({ stdout: e.target.checked ? previousOutput.current : null })
              }}
            />
            {t('samples.stdout')}
          </label>
          {sample.stdout !== null && (
            <textarea className="sample-stdout" rows={3} value={sample.stdout} spellCheck={false}
              aria-label={t('samples.stdout')} placeholder={t('samples.emptyOutput')} onChange={(e) => patch({ stdout: e.target.value })} />
          )}
        </>
      )}
      {sample.stdout === null && !sample.outputs.length && !sample.strictFiles && <p className="sample-help">{t('samples.exitOnly')}</p>}
      <details className="sample-options">
        <summary>{t('samples.options')}</summary>
        <label>{t('samples.tolerance')}
          <input type="number" step="any" min="0" placeholder={t('samples.exact')} defaultValue={sample.tolerance}
            onChange={(e) => patch({ tolerance: e.target.value === '' ? undefined : e.target.valueAsNumber })} />
        </label>
        <label>{t('samples.timeout')}
          <input type="number" min={MIN_TIMEOUT / 1000} max={MAX_TIMEOUT / 1000} step="0.1" defaultValue={set.timeoutMs / 1000}
            onChange={(e) => editSet(book, { ...set, timeoutMs: Math.round(e.target.valueAsNumber * 1000) })} />
        </label>
        <p className="sample-help">{t('samples.helpCompare')}</p>
        <p className="sample-help">{t('samples.help')}</p>
        <p className="sample-help">{t('samples.helpSave')}</p>
      </details>
    </>
  )
}

function resultLabel(result?: SampleResult): string {
  if (!result) return t('samples.idle')
  if (result.status === 'failed') {
    const first = result.checks.find((check) => check.verdict !== 'pass' && check.verdict !== 'info')
    if (first?.verdict === 'missing') return t('samples.missing')
    if (first) return t(`samples.result.${first.verdict}`)
  }
  return t(`samples.result.${result.status}`)
}

function SetView({ book }: { book: Book }) {
  const { batch } = useSamples()
  const source = useSource(book.path)
  const [confirmReload, setConfirmReload] = useState(false)
  const { set, path, results, busy, selected } = book
  const { cases } = set
  const current = cases.find((c) => c.id === selected)
  const active = batch?.path === path ? batch : undefined
  const locked = !!busy || !!active
  const failed = failedCases(book)
  const passed = cases.filter((c) => !active?.pending.has(c.id) && results.get(c.id)?.result.status === 'passed' && !stale(book, c, source)).length
  const saveTitle = t('samples.saveHint', { file: baseName(path) + '.samples.json' })
  const add = (): void => {
    const sample = blankSample(cases.length + 1)
    editSet(book, { ...set, cases: [...cases, sample] }, sample.id)
  }
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  return (
    <div className="samples-panel">
      <PanelHeader title={t('samples.title')} help={t('samples.noSource')}>
        <button className="icon-button sample-reload" type="button" disabled={!!active || busy === 'saving'} aria-label={t('samples.reload')} title={t('samples.reload')}
          onClick={() => book.dirty ? setConfirmReload(true) : void loadSamples(path, true)}>
          <RefreshCw size={14} />
        </button>
        <button className="icon-button sample-save" type="button" aria-label={t('samples.save')} title={saveTitle}
          disabled={locked || (!book.dirty && !!book.revision)} onClick={() => void saveSamples(book)}>
          <Save size={15} />
        </button>
      </PanelHeader>
      <div className="sample-title">
        <span title={path}>{baseName(path)}</span>
        <small title={saveTitle}>{book.dirty ? t('samples.unsaved') : book.revision ? t('samples.saved') : t('samples.memory')}</small>
      </div>
      <BuildProfiles path={path} />
      {confirmReload && (
        <div className="sample-reload-check">
          <button className="sample-remove" type="button" onClick={() => void loadSamples(path, true)}>{t('samples.discard')}</button>
          <button type="button" onClick={() => setConfirmReload(false)}>{t('samples.cancel')}</button>
        </div>
      )}
      {book.error && <div role="alert">{book.error}</div>}
      {busy !== 'unavailable' && (
        <>
          <div className="sample-actions">
            {active ? (
              <button className="sample-stop" type="button" disabled={active.stage === 'stopping'} onClick={stopSamples}>
                <Square size={12} fill="currentColor" />{t('samples.stop')}
              </button>
            ) : (
              <button className="sample-run-all" type="button" disabled={!!batch || locked || !cases.length} onClick={() => void runCases(book, 'all')}>
                <Play size={13} fill="currentColor" />{t('samples.runAll')}
              </button>
            )}
            <button className="sample-run-failed" type="button" disabled={!!batch || !!busy || !failed.length} onClick={() => void runCases(book, 'failed')}>
              <RotateCw size={13} />{t('samples.failed')}
            </button>
            <button className="icon-button sample-add" type="button" aria-label={t('samples.add')} title={t('samples.add')}
              disabled={locked || cases.length >= MAX_CASES} onClick={add}><Plus size={17} /></button>
          </div>
          {batch && !active && <div className="sample-help sample-busy">{t('samples.busy')} {baseName(batch.path)}</div>}
          {!!cases.length && (
            <div className="sample-progress" role="status">
              <span>{active ? t(`samples.${active.stage}`) : t('samples.count', { passed: String(passed), total: String(cases.length) })}</span>
              <div aria-hidden="true">{cases.map((c) => <i key={c.id} data-status={active?.pending.has(c.id) || stale(book, c, source) ? 'stale' : results.get(c.id)?.result.status} />)}</div>
            </div>
          )}
          <div className="sample-list" ref={list}>
            {cases.map((c, i) => {
              const result = results.get(c.id)?.result
              const pending = active && active.pending.has(c.id)
              const status = pending ? active.current === c.id ? active.stage : 'queued'
                : stale(book, c, source) ? 'stale' : result?.status ?? 'idle'
              const Icon = pending ? Clock3 : status === 'idle' ? CircleDashed
                : status === 'stale' ? TriangleAlert : status === 'passed' ? CircleCheck : CircleX
              const label = pending ? t(active.current === c.id ? `samples.${active.stage}` : 'samples.queued')
                : status === 'stale' ? t('samples.stale') : resultLabel(result)
              return (
                <button type="button" className="sample-row" key={c.id} aria-pressed={selected === c.id} data-status={status}
                  onClick={() => selectSample(path, c.id)}>
                  <span>{String(i + 1).padStart(2, '0')}</span>
                  <bdi>{c.name || t('samples.name')}</bdi>
                  <small><Icon size={13} />{label}</small>
                </button>
              )
            })}
          </div>
          {current ? (
            <>
              <fieldset className="sample-editor" key={current.id} disabled={locked}>
                <Editor book={book} sample={current} />
              </fieldset>
              <div className="sample-footer">
                <button type="button" className="sample-run-one" disabled={!!batch || !!busy} onClick={() => void runCases(book, 'one')}>
                  <PlayCircle size={15} />{t('samples.runOne')}
                </button>
              </div>
            </>
          ) : <PanelEmpty icon={ListChecks}>{t('samples.none')}</PanelEmpty>}
        </>
      )}
    </div>
  )
}

export function SamplesPanel({ path, active }: Props) {
  useLocale()
  const { books } = useSamples()
  const source = path && sampleLanguageOfFile(path) ? path : null
  useEffect(() => {
    if (active && source) void loadSamples(source)
  }, [active, source])
  if (!active) return null
  const book = source ? books.get(source) : null
  if (!book || book.busy === 'loading') {
    return (
      <div className="samples-panel">
        <PanelHeader title={t('samples.title')} help={t('samples.noSource')} />
        {source ? <p className="sample-empty">{t('samples.loading')}</p>
          : <PanelEmpty icon={FileCode2}>{t('samples.noFile')}</PanelEmpty>}
      </div>
    )
  }
  return <SetView key={source} book={book} />
}
