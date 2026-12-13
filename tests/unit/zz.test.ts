import { it } from 'vitest'
import { EditorState } from '@codemirror/state'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { mathItems } from '../../src/renderer/src/editor/noteMath'
import { checkMath } from '../../src/shared/check/steps'
import type { Skipped } from '../../src/shared/check/steps'
const section = String.raw`# 6. Radial oscillations in another potential

> [!given]
> $V(r) = cr^4$, $c = 1.00 \, \mathrm{J / m^4}$, $m = 1.00 \, \mathrm{kg}$, $\ell = 16.0 \, \mathrm{kg \cdot m^2 / s}$

$$
V_{eff}(r) = \frac{\ell^2}{2mr^2} + cr^4
$$

$$
\begin{align*}
V_{eff}'(r) = - \frac{\ell^2}{mr^3} + 4 cr^3 \implies r_{c}^6 = \frac{\ell^2}{4cm} = 64\,\mathrm{m^{6}} \implies r_{c} = 2\,\mathrm{m}
\end{align*}
$$

$$
E = V_{eff}(r_{c}) = \frac{\ell^2}{2 m r_{c}^2} + 1.00\, \mathrm{J / m^4} \cdot 16 \, \mathrm{m^4} = 48 \, \mathrm{J}
$$

$$
LINE
$$
`
const run = (line: string) => {
  const doc = section.replace('LINE', line)
  const state = EditorState.create({ doc, extensions: markdown({ base: markdownLanguage, extensions: [mathSyntax, obsidianSyntax] }) })
  const skipped: Skipped[] = []
  const found = checkMath(mathItems(state), new Map(), skipped).map((f) => `${f.kind}: ${doc.slice(f.from, f.to).trim()}`)
  console.log(found, JSON.stringify(skipped.map((s) => ({ ...s, text: doc.slice(s.from, s.to) }))))
}
it('c', () => {
  run(String.raw`V(r) \approx V(r_{c}) + \frac{1}{2} V''(r_{c}) \cdot r^2 = 16 \,\mathrm{J} + \frac{1}{2} \cdot 12 \,\mathrm{\frac{J}{m^4}}\cdot 4 \,\mathrm{m^2} \cdot r^2 = 16 \,\mathrm{J} + 24r^2 \,\mathrm{J}`)
  run(String.raw`V''(r_{c}) = 48\,\mathrm{J/m^2}`)
  run(String.raw`V''(r_{c}) = 40\,\mathrm{J/m^2}`)
})
