import katex from 'katex'
import type { KatexOptions } from 'katex'
// Chemistry: \ce{2H2 + O2 -> 2H2O} and units with \pu{}. It adds its
// commands to KaTeX's own list, so everything typeset through this module,
// or through KaTeX after it was loaded, knows them.
import 'katex/contrib/mhchem'
import { activeMacros, katexMacros, macrosVersion } from '../../shared/mathMacros'

let built = -1
let macros: Record<string, string> = {}

/** The user's own commands from the settings, in a new object each time, since KaTeX adds to the one it is given. */
function userMacros(): Record<string, string> {
  if (built !== macrosVersion()) {
    macros = katexMacros(activeMacros())
    built = macrosVersion()
  }
  return { ...macros }
}

/**
 * KaTeX with the commands of mhchem, and the user's own commands from the
 * settings. Import it from here rather than from 'katex'.
 */
const withMacros = {
  ...katex,
  renderToString(tex: string, options: KatexOptions = {}): string {
    return katex.renderToString(tex, { ...options, macros: { ...userMacros(), ...options.macros } })
  },
  render(tex: string, element: HTMLElement, options: KatexOptions = {}): void {
    katex.render(tex, element, { ...options, macros: { ...userMacros(), ...options.macros } })
  }
} as typeof katex

export default withMacros
