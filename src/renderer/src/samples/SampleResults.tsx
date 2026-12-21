import { Check, CircleCheck, CircleX, Crosshair, File, Pencil, RotateCw, Terminal, TriangleAlert } from 'lucide-react'
import { memo, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { baseName } from '../../../shared/paths'
import type { SampleCheck, SampleResult } from '../../../shared/samples'
import { t, useLocale } from '../i18n'
import './sampleResults.css'

interface ResultProps {
  name: string
  path: string
  result: SampleResult | null
  log: string
  running: boolean
  disabled?: boolean
  stale: boolean
  onRerun(): void
  onEdit(): void
}

interface Entry {
  stream?: 'stdout' | 'stderr' | 'log'
  check?: SampleCheck
  text?: string
}

function failed(check: SampleCheck): boolean {
  return check.verdict !== 'pass' && check.verdict !== 'info'
}

/** Keep diagnostic streams separate from the text the assignment actually checks. */
function entriesFor(result: SampleResult, log: string): Entry[] {
  const entries: Entry[] = result.checks.map((check) => ({
    stream: check.path === null ? 'stdout' : undefined, check
  }))
  if (result.status === 'compile') return [{ stream: 'log', text: log || result.stderr }]
  if (!entries.some((entry) => entry.stream === 'stdout') && (result.stdout || !entries.length)) {
    entries.unshift({ stream: 'stdout', text: result.stdout })
  }
  if (result.stderr) entries.push({ stream: 'stderr', text: result.stderr })
  if (log) entries.push({ stream: 'log', text: log })
  return entries
}

function primary(entries: Entry[], result: SampleResult): number {
  const index = result.status === 'passed' || result.status === 'failed'
    ? entries.findIndex(({ check }) => check && failed(check))
    : entries.findIndex(({ stream }) => stream === 'stderr')
  if (index !== -1) return index
  const checked = entries.findIndex(({ check }) => check && check.verdict !== 'info')
  return Math.max(0, checked)
}

function EntryButton({ entry, selected, choose }: { entry: Entry; selected: boolean; choose(): void }) {
  const { check, stream } = entry
  const Icon = !check || check.verdict === 'info' ? (stream ? Terminal : File) : failed(check) ? CircleX : Check
  const label = stream ? t(`samples.result.${stream}`) : check?.path
  const change = check?.change && t(`samples.result.${check.change}`)
  const verdict = check && t(`samples.result.${check.verdict}`)
  const detail = check && failed(check) ? verdict : stream === 'stdout' && !check ? t('samples.result.unchecked') : change
  const title = [...new Set([label, change, verdict, detail].filter(Boolean))].join(' · ')
  return (
    <button
      type="button"
      className="sample-result-entry"
      data-path={check?.path ?? undefined}
      data-stream={stream}
      data-verdict={check?.verdict}
      aria-pressed={selected}
      title={title}
      aria-label={title}
      onClick={choose}
    >
      <Icon size={13} aria-hidden="true" />
      <bdi>{label}</bdi>
      {detail && <span>{detail}</span>}
    </button>
  )
}

/**
 * Split at only one code point, even if the program printed thousands of
 * lines. The checker counts Unicode code points after normalizing line ends.
 */
function marked(value: string, line: number, column: number): ReactNode {
  const text = value.replace(/\r\n?/g, '\n')
  let start = 0
  for (let i = 1; i < line; i++) {
    const next = text.indexOf('\n', start)
    if (next < 0) {
      start = text.length
      break
    }
    start = next + 1
  }
  const end = text.indexOf('\n', start)
  const row = text.slice(start, end < 0 ? undefined : end)
  let offset = 0
  for (const char of row) {
    if (--column === 0) break
    offset += char.length
  }
  const code = row.codePointAt(offset)
  const char = code === undefined ? '' : String.fromCodePoint(code)
  // The marker is drawn by CSS, so copying the program's output still works.
  const hint = char === ' ' ? ['·', t('samples.result.space')] :
    char === '\t' ? ['→', t('samples.result.tab')] :
    char ? null : end < 0 ? ['∅', t('samples.result.end')] : ['↵', t('samples.result.lineBreak')]
  return (
    <>
      {text.slice(0, start)}
      <span className="sample-result-row">
        {row.slice(0, offset)}
        <mark title={hint?.[1]} data-symbol={hint?.[0]}>{char}</mark>
        {row.slice(offset + char.length)}
      </span>
      {end >= 0 && text.slice(end)}
    </>
  )
}

function contents(text: string, line?: number, column?: number): ReactNode {
  if (line && column) return marked(text, line, column)
  return text || <span className="muted">{t('samples.result.empty')}</span>
}

function detailFor(check: SampleCheck): string {
  if (check.verdict === 'missing') return t('samples.result.missingFile')
  if (check.verdict === 'unsafe') return t('samples.result.unsafeFile')
  if (check.binary) {
    if (check.path === null) return t('samples.result.binaryStdout')
    if (check.verdict === 'different') return t('samples.result.binaryDifferent')
    if (check.verdict === 'pass') return t('samples.result.binarySame')
    return t('samples.result.binary')
  }
  if (check.verdict === 'pass') return t('samples.result.fileExists')
  return t(`samples.result.${check.change ?? check.verdict}`)
}

function Comparison({ check }: { check: SampleCheck }) {
  const { expected, actual, line, column } = check
  const note = check.change && check.change !== check.verdict && failed(check)
    ? t(`samples.result.${check.change}`) : check.verdict === 'info' && t('samples.result.unchecked')
  return (
    <>
      {expected !== undefined && (
        <div className="sample-result-pane">
          <div>{t('samples.result.expected')}</div>
          <pre className="sample-result-expected" tabIndex={0}>{contents(expected, line, check.expectedColumn ?? column)}</pre>
        </div>
      )}
      <div className="sample-result-pane">
        <div>{t('samples.result.actual')}{note && ` · ${note}`}</div>
        <pre className="sample-result-actual" tabIndex={0}>
          {actual !== undefined ? contents(actual, line, column) : detailFor(check)}
        </pre>
      </div>
    </>
  )
}

// A source edit can change the stale flag without changing the displayed output.
const Details = memo(function Details({ result, log }: { result: SampleResult; log: string }) {
  useLocale()
  const entries = entriesFor(result, log)
  const [choice, setChoice] = useState<number | null>(null)
  const channels = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const index = choice !== null && choice < entries.length ? choice : primary(entries, result)
  const { check, stream, text } = entries[index]

  // Scroll only the output panes. scrollIntoView would move the editor too.
  const jump = (): void => {
    for (const pane of body.current?.querySelectorAll('pre') ?? []) {
      const mark = pane.querySelector('mark')
      pane.scrollTop = mark ? mark.offsetTop - pane.clientHeight / 3 : 0
      pane.scrollLeft = mark ? mark.offsetLeft - pane.clientWidth / 2 : 0
    }
  }
  useLayoutEffect(() => setChoice(null), [result])
  useLayoutEffect(() => {
    const row = channels.current
    const selected = row?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
    if (row && selected) {
      row.scrollLeft = selected.offsetLeft + (selected.offsetWidth - row.clientWidth) / 2
    }
    jump()
  }, [result, index])

  return (
    <>
      <div className="sample-result-tools">
        <div role="group" aria-label={t('samples.result.channels')} className="sample-result-channels" ref={channels}>
          {entries.map((entry, i) => (
            <EntryButton key={i} entry={entry} selected={i === index} choose={() => setChoice(i)} />
          ))}
        </div>
        {check?.line && check.column && (
          <button type="button" className="sample-result-location" title={t('samples.result.jump')} onClick={jump}>
            <Crosshair size={13} aria-hidden="true" />
            {t('samples.result.location', { line: String(check.line), column: String(check.column) })}
          </button>
        )}
      </div>
      <div className="sample-result-output" ref={body}>
        {check ? <Comparison check={check} /> : (
          <pre className={`sample-result-${stream}`} tabIndex={0}>
            {stream === 'log' && !text ? t('samples.result.noLog') : contents(text ?? '')}
          </pre>
        )}
      </div>
    </>
  )
})

/** A single sample's outcome, shared by the editor and the bottom output panel. */
export function SampleResults({ name, path, result, log, running, disabled, stale, onRerun, onEdit }: ResultProps) {
  useLocale()
  const status = result?.status ?? (running ? 'running' : 'idle')
  const Icon = result?.status === 'passed' ? CircleCheck : CircleX
  return (
    <section className="sample-results" data-status={status} aria-label={name}>
      <div className="sample-result-summary">
        <strong title={name}>{name}</strong>
        {result && (
          <>
            <span className="sample-result-status" role="status">
              <Icon size={14} aria-hidden="true" />
              {t(`samples.result.${result.status}`)}
            </span>
            <span className="sample-result-time">{t('samples.result.time', { ms: String(Math.round(result.ms)) })}</span>
            {result.code !== null && result.code !== 0 && <span>{t('samples.result.exit', { code: String(result.code) })}</span>}
          </>
        )}
        {stale && result && (
          <span className="sample-result-stale">
            <TriangleAlert size={13} aria-hidden="true" />{t('samples.result.stale')}
          </span>
        )}
        <span className="sample-result-source" title={path}>{baseName(path)}</span>
        <button
          type="button"
          className="sample-result-edit"
          aria-label={t('samples.result.edit')}
          title={t('samples.result.edit')}
          onClick={onEdit}
        >
          <Pencil size={13} aria-hidden="true" /><span>{t('samples.result.edit')}</span>
        </button>
        <button
          type="button"
          className="sample-result-rerun output-button"
          aria-label={t('samples.result.rerun')}
          title={t('samples.result.rerun')}
          disabled={disabled || running || !name}
          onClick={onRerun}
        >
          <RotateCw size={13} aria-hidden="true" /><span>{t('samples.result.rerun')}</span>
        </button>
      </div>
      {result ? <Details result={result} log={log} /> : (
        <div className="sample-result-empty" role="status">{running ? t('output.running') : t('samples.result.idle')}</div>
      )}
    </section>
  )
}
