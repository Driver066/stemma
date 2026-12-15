import katex from '../katex'
import { macrosVersion } from '../../../shared/mathMacros'
import { typesetDefinitions } from '../../../shared/formulas/latex'

/** Rendered formulas by source, so that moving the cursor does not typeset again. */
const rendered = new Map<string, string>()
const CACHE_LIMIT = 500

/** A formula of a note typeset as HTML, as the editor shows it: inline, or as display math. */
export function formulaHtml(tex: string, display: boolean): string {
  // The user's own commands change how math is typeset.
  const key = `${macrosVersion()}${display ? 'D' : 'I'}${tex}`
  let html = rendered.get(key)
  if (html === undefined) {
    html = katex.renderToString(typesetDefinitions(tex), {
      displayMode: display,
      // A formula with a mistake shows the mistake instead of failing.
      throwOnError: false,
      // The app's own color for errors, which also suits the dark look.
      errorColor: 'var(--danger)',
      strict: 'ignore',
      // Commands that load things from outside, such as \href, stay off.
      trust: false
    })
    if (rendered.size >= CACHE_LIMIT) rendered.delete(rendered.keys().next().value as string)
    rendered.set(key, html)
  }
  return html
}
