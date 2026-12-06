import type { TexProblem } from '../../../shared/latex'
import { baseName } from '../../../shared/paths'
import type { RevealTarget } from '../editor/registry'
import { t, useLocale } from '../i18n'
import { buildFailed, buildTex, errorsOf, stopBuild, useBuilds } from '../latex/builds'
import type { BuildView } from '../latex/builds'
import { mainKeys, showKeys } from '../../../shared/shortcuts'

/**
 * The LaTeX view of the panel below the editors: how the last build went,
 * its errors and warnings, each leading to its line, and what the build
 * tool printed.
 */

const BUILD_KEY = showKeys(mainKeys('tex-build', window.stemma.platform), window.stemma.platform)

function statusOf(build: BuildView): { text: string; state: string } {
  if (build.running) return { text: t('tex.building'), state: 'running' }
  if (build.stopped) return { text: t('tex.stopped'), state: 'failed' }
  // From this build alone: the PDF of an earlier one may still be shown.
  if (buildFailed(build)) return { text: t('tex.failed'), state: 'failed' }
  const errors = errorsOf(build)
  if (errors > 0) return { text: t('tex.errors', { count: String(errors) }), state: 'failed' }
  return { text: t('tex.built', { seconds: (build.ms / 1000).toFixed(1) }), state: 'ok' }
}

/** The name, status and buttons of the LaTeX view, in the panel's header. */
export function LatexHeader() {
  useLocale()
  const { builds, latest } = useBuilds()
  const build = latest === null ? null : (builds.get(latest) ?? null)
  if (!build) return <span className="output-spacer" />
  const status = statusOf(build)
  return (
    <>
      <span className="output-name">{baseName(build.root)}</span>
      <span className="output-status" data-state={status.state} role="status">
        {status.text}
      </span>
      <span className="output-spacer" />
      {build.running ? (
        <button type="button" className="output-button" onClick={() => stopBuild(build.root)}>
          {t('output.stop')}
        </button>
      ) : (
        <button type="button" className="output-button" onClick={() => void buildTex(build.file)}>
          {t('output.rerun')}
        </button>
      )}
    </>
  )
}

function ProblemRow({ problem, onOpen }: { problem: TexProblem; onOpen(path: string, target: RevealTarget): void }) {
  const file = problem.path ?? problem.file?.replace(/^\.\//, '') ?? null
  const place = file === null ? '' : problem.line === null ? file : `${file}:${problem.line}`
  const content = (
    <>
      <span className="latex-severity" data-severity={problem.severity} aria-hidden="true" />
      {place && <span className="latex-place">{place}</span>}
      <span className="latex-message">{problem.message}</span>
    </>
  )
  const { path, line } = problem
  return (
    <li className="latex-problem" data-severity={problem.severity}>
      {path !== null && line !== null ? (
        <button type="button" onClick={() => onOpen(path, { line })}>
          {content}
        </button>
      ) : (
        <div>{content}</div>
      )}
    </li>
  )
}

export function LatexView({ onOpenFile }: { onOpenFile(path: string, target: RevealTarget): void }) {
  useLocale()
  const { builds, latest } = useBuilds()
  const build = latest === null ? null : (builds.get(latest) ?? null)
  if (!build) {
    return (
      <div className="latex-view">
        <p className="output-empty">{t('tex.empty', { key: BUILD_KEY })}</p>
      </div>
    )
  }
  const errors = build.problems.filter((problem) => problem.severity === 'error')
  const warnings = build.problems.filter((problem) => problem.severity === 'warning')
  const tool = build.command.split(' ')[0] || 'LaTeX'
  return (
    <div className="latex-view" data-root={build.root}>
      {build.note !== null && (
        <p className="output-note" data-tone="error">
          {build.note}
        </p>
      )}
      {!build.running && build.note === null && build.problems.length === 0 && !build.stopped && (
        <p className="output-note" data-tone="success">
          {t('tex.noProblems')}
        </p>
      )}
      {build.problems.length > 0 && (
        <ul className="latex-problems" aria-label={`${t('tex.errors', { count: String(errors.length) })}, ${t('tex.warnings', { count: String(warnings.length) })}`}>
          {[...errors, ...warnings].map((problem, index) => (
            <ProblemRow key={index} problem={problem} onOpen={onOpenFile} />
          ))}
        </ul>
      )}
      {build.output !== '' && (
        <details className="latex-log" open={build.problems.length === 0 && !build.ok}>
          <summary>{t('tex.log', { tool })}</summary>
          <pre>{build.command !== '' ? `$ ${build.command}\n${build.output}` : build.output}</pre>
        </details>
      )}
    </div>
  )
}
