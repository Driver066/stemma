import { macrosVersion } from '../../../shared/mathMacros'
import katex from '../katex'
import 'katex/dist/katex.min.css'

/** Typeset math by source and the user's commands it was typeset with, so that showing it again is quick. */
const rendered = new Map<string, string>()

/** Math typeset with KaTeX, inside a line or, with `display`, on its own. */
export function Tex({ latex, display = false }: { latex: string; display?: boolean }) {
  const key = `${macrosVersion()}${display ? 'D' : 'I'}${latex}`
  let html = rendered.get(key)
  if (html === undefined) {
    html = katex.renderToString(latex, {
      displayMode: display,
      throwOnError: false,
      errorColor: 'var(--danger)',
      strict: 'ignore',
      trust: false
    })
    if (rendered.size > 1000) rendered.clear()
    rendered.set(key, html)
  }
  return <span className="formula-math" dangerouslySetInnerHTML={{ __html: html }} />
}
