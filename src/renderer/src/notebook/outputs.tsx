import DOMPurify from 'dompurify'
import katex from '../katex'
import { memo, useMemo } from 'react'
import type { NotebookOutput } from '../../../shared/notebook'
import { joinText, stripAnsi, terminalText } from '../../../shared/notebook'
import { drawStructures, renderMarkdown } from './markdown'

/**
 * The outputs of a code cell, shown as Jupyter shows them: text as the
 * terminal would, pictures, tables and formulas. HTML from the kernel is
 * cleaned of scripts and anything that could act on the page.
 */

/** The kinds of data a display can carry, best first. */
const PREFERRED = [
  'text/html',
  'image/svg+xml',
  'image/png',
  'image/jpeg',
  'image/gif',
  'text/markdown',
  'text/latex',
  'application/json',
  'text/plain'
] as const

type Bundle = Record<string, unknown>

function textOf(value: unknown): string {
  return typeof value === 'string' || Array.isArray(value) ? joinText(value) : ''
}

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

function Data({ data }: { data: Bundle }) {
  const mime = PREFERRED.find((type) => type in data) ?? Object.keys(data).find((type) => type.startsWith('image/'))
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
    return <img className="nb-image" alt="" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} />
  }
  if (mime.startsWith('image/')) {
    const base64 = textOf(data[mime]).replace(/\s+/g, '')
    return <img className="nb-image" alt="" src={`data:${mime};base64,${base64}`} />
  }
  if (mime === 'application/json') {
    return <pre className="nb-text">{JSON.stringify(data[mime], null, 2)}</pre>
  }
  return <pre className="nb-text">{terminalText(stripAnsi(textOf(data[mime])))}</pre>
}

function Output({ output }: { output: NotebookOutput }) {
  switch (output.output_type) {
    case 'stream':
      return (
        <pre className="nb-text nb-stream" data-stream={String(output.name ?? 'stdout')}>
          {terminalText(stripAnsi(textOf(output.text)))}
        </pre>
      )
    case 'error': {
      const traceback = Array.isArray(output.traceback) ? output.traceback.map(String).join('\n') : ''
      return (
        <pre className="nb-text nb-error" role="alert">
          {stripAnsi(traceback) || `${String(output.ename ?? '')}: ${String(output.evalue ?? '')}`}
        </pre>
      )
    }
    case 'execute_result':
    case 'display_data':
      return typeof output.data === 'object' && output.data !== null ? <Data data={output.data as Bundle} /> : null
    default:
      return null
  }
}

export const Outputs = memo(function Outputs({ outputs }: { outputs: readonly NotebookOutput[] }) {
  if (outputs.length === 0) return null
  return (
    <div className="nb-outputs">
      {outputs.map((output, index) => (
        <div className="nb-output" data-type={output.output_type} key={index}>
          <Output output={output} />
        </div>
      ))}
    </div>
  )
})
