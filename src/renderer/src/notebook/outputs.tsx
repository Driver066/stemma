import DOMPurify from 'dompurify'
import katex from '../katex'
import { memo, useMemo } from 'react'
import type { CSSProperties } from 'react'
import type { AnsiColor, AnsiRun } from '../../../shared/ansi'
import { AnsiStream } from '../../../shared/ansi'
import type { NotebookOutput } from '../../../shared/notebook'
import { joinText as textOf } from '../../../shared/notebook'
import { displayMime, errorText } from './outputText'
import { t, useLocale } from '../i18n'
import { drawStructures, renderMarkdown } from './markdown'

/**
 * The outputs of a code cell, shown as Jupyter shows them: text as the
 * terminal would, pictures, tables and formulas. HTML from the kernel is
 * cleaned of scripts and anything that could act on the page.
 */

type Bundle = Record<string, unknown>

/** Formulas as a kernel sends them: `$$…$$`, `$…$`, `\[…\]` or a bare environment. */
function latexHtml(source: string): string {
  const text = source.trim()
  const inner =
    /^\$\$([\s\S]*)\$\$$/.exec(text)?.[1] ??
    /^\\\[([\s\S]*)\\\]$/.exec(text)?.[1] ??
    /^\$([\s\S]*)\$$/.exec(text)?.[1] ??
    text
  return katex.renderToString(inner, { displayMode: true, throwOnError: false, output: 'html', strict: false })
}

function cleanHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    // Styles in tables of results (pandas) are kept; forms and frames are not.
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['style']
  })
}

/** A terminal color as CSS: the sixteen follow the theme, the rest are exact. */
function cssColor(color: AnsiColor): string {
  return typeof color === 'number' ? `var(--ansi-${color})` : color
}

function runStyle({ style }: AnsiRun): { className?: string; style?: CSSProperties } {
  const classes: string[] = []
  if (style.bold) classes.push('ansi-bold')
  if (style.dim) classes.push('ansi-dim')
  if (style.italic) classes.push('ansi-italic')
  if (style.underline) classes.push('ansi-underline')
  if (style.strike) classes.push('ansi-strike')
  let fg = style.fg === undefined ? undefined : cssColor(style.fg)
  let bg = style.bg === undefined ? undefined : cssColor(style.bg)
  if (style.inverse) [fg, bg] = [bg ?? 'var(--surface)', fg ?? 'var(--text)']
  const css: CSSProperties = {}
  if (fg) css.color = fg
  if (bg) css.backgroundColor = bg
  return {
    className: classes.length > 0 ? classes.join(' ') : undefined,
    style: fg || bg ? css : undefined
  }
}

/** Text a program wrote for a terminal, in the colors it asked for. */
function TerminalText({ text }: { text: string }) {
  const stream = useMemo(() => new AnsiStream(), [])
  const runs = useMemo(() => stream.read(text), [stream, text])
  return (
    <>
      {runs.map((run, index) => {
        const { className, style } = runStyle(run)
        return className || style ? (
          <span key={index} className={className} style={style}>
            {run.text}
          </span>
        ) : (
          run.text
        )
      })}
    </>
  )
}

/** The width a kernel asks a picture to be shown at, as a retina plot is drawn at twice its size. */
function shownWidth(metadata: unknown, mime: string): number | undefined {
  if (typeof metadata !== 'object' || metadata === null) return undefined
  const own = (metadata as Bundle)[mime]
  const width = typeof own === 'object' && own !== null ? (own as Bundle).width : undefined
  return typeof width === 'number' && width > 0 ? width : undefined
}

function Data({ data, metadata }: { data: Bundle; metadata?: unknown }) {
  const mime = displayMime(data)
  const html = useMemo(() => {
    if (mime === 'text/html') return cleanHtml(textOf(data[mime]))
    if (mime === 'text/markdown') return renderMarkdown(textOf(data[mime]))
    if (mime === 'text/latex') return latexHtml(textOf(data[mime]))
    return null
  }, [data, mime])
  if (!mime) return null
  if (html !== null) {
    return <div ref={drawStructures} className={`nb-output-data nb-${mime.replace('/', '-')}`} dangerouslySetInnerHTML={{ __html: html }} />
  }
  if (mime === 'image/svg+xml') {
    const svg = textOf(data[mime])
    return (
      <img
        className="nb-image"
        alt=""
        width={shownWidth(metadata, mime)}
        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
      />
    )
  }
  if (mime.startsWith('image/')) {
    const base64 = textOf(data[mime]).replace(/\s+/g, '')
    return <img className="nb-image" alt="" width={shownWidth(metadata, mime)} src={`data:${mime};base64,${base64}`} />
  }
  if (mime === 'application/json') {
    return <pre className="nb-text">{JSON.stringify(data[mime], null, 2)}</pre>
  }
  return (
    <pre className="nb-text">
      <TerminalText text={textOf(data[mime])} />
    </pre>
  )
}

function Output({ output }: { output: NotebookOutput }) {
  switch (output.output_type) {
    case 'stream':
      return (
        <pre className="nb-text nb-stream" data-stream={String(output.name ?? 'stdout')}>
          <TerminalText text={textOf(output.text)} />
        </pre>
      )
    case 'error': {
      return (
        <pre className="nb-text nb-error" role="alert">
          <TerminalText text={errorText(output)} />
        </pre>
      )
    }
    case 'execute_result':
    case 'display_data':
      return typeof output.data === 'object' && output.data !== null ? <Data data={output.data as Bundle} metadata={output.metadata} /> : null
    default:
      return null
  }
}

export const Outputs = memo(function Outputs({ outputs, metadata }: {
  outputs: readonly NotebookOutput[]
  metadata?: Record<string, unknown>
}) {
  useLocale()
  if (outputs.length === 0) return null
  const content = (
    <div className="nb-outputs">
      {outputs.map((output, index) => (
        <div className="nb-output" data-type={output.output_type} key={index}>
          <Output output={output} />
        </div>
      ))}
    </div>
  )
  // Imported notebooks may start with collapsed output. Unfolding is local to this tab.
  const jupyter = metadata?.jupyter as { outputs_hidden?: boolean } | undefined
  if (metadata?.collapsed !== true && jupyter?.outputs_hidden !== true) return content
  return (
    <details className="nb-folded-outputs">
      <summary>{t('notebook.foldedOutputs')}</summary>
      {content}
    </details>
  )
})
