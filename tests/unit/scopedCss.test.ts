import { describe, expect, it } from 'vitest'
import { scopeCss } from '../../src/shared/scopedCss'

describe('scopeCss', () => {
  it('keeps the rules inside the root it is given', () => {
    const css = scopeCss('.sidebar { border-radius: 8px; }', '.pdf-panel')
    expect(css).toBe('@scope (.pdf-panel) {\n.sidebar { border-radius: 8px; }\n}\n')
  })

  it("moves the page's rules to the root and drops the page's color scheme", () => {
    const css = scopeCss(':root {\n  color-scheme: light dark;\n  --a: 1;\n}\n.x { color-scheme: light dark; }\n@media (forced-colors: active) { :root { --a: 2; } }', '.p')
    expect(css).toContain(':scope {\n  --a: 1;')
    expect(css).toContain(':scope { --a: 2; }')
    expect(css).not.toContain(':root')
    // Only the page's own color scheme goes.
    expect(css).toContain('.x { color-scheme: light dark; }')
  })
})
