import { macrosVersion } from '../../../shared/mathMacros'
import katex from '../katex'
import 'katex/dist/katex.min.css'

/** Typeset math by source and the user's commands it was typeset with, so that showing it again is quick. */
const rendered = new Map<string, string>()

/**
 * Math typeset with KaTeX, inside a line or, with `display`, on its own.
 * Math KaTeX cannot read is shown with the error marked, or as `fallback`
 * when there is one.
 */
export function Tex({ latex, display = false, fallback }: { latex: string; display?: boolean; fallback?: string }) {
  const key = `${macrosVersion()}${display ? 'D' : 'I'}${fallback === undefined ? '' : `${fallback}\u0000`}${latex}`
  let html = rendered.get(key)
  if (html === undefined) {
    const render = (source: string, throwOnError: boolean): string =>
      katex.renderToString(source, {
        displayMode: display,
        throwOnError,
        errorColor: 'var(--danger)',
        strict: 'ignore',
        trust: false
      })
    try {
      html = render(latex, fallback !== undefined)
    } catch {
      html = render(fallback!, false)
    }
    if (rendered.size > 1000) rendered.clear()
    rendered.set(key, html)
  }
  return <span className="formula-math" dangerouslySetInnerHTML={{ __html: html }} />
}
