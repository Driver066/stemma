import { describe, expect, it, vi } from 'vitest'

vi.mock('../../src/renderer/src/notebook/markdown', () => ({ renderMarkdown: (text: string) => text }))
vi.mock('../../src/renderer/src/i18n', () => ({ t: (key: string) => key, useLocale: () => 'en' }))
const { unwrap } = await import('../../src/renderer/src/components/DocBody')

describe('unwrap', () => {
  it('joins the lines of a paragraph, and keeps lists, indented code and lines before them', () => {
    expect(unwrap('If skipkeys is true then\nkeys are skipped.\n\nNext para\n- a\n- b\n    code\nExample:\n>>> f()\nend')).toBe(
      'If skipkeys is true then keys are skipped.\n\nNext para\n- a\n- b\n    code\nExample:\n>>> f()\nend'
    )
  })

  it('keeps fenced code, headings, tables and math blocks as they are', () => {
    const text = ['Sums two', 'numbers.', '```python', 'x = 1', 'y = 2', '```', '## Notes', 'Fast', 'enough.', '| a | b |', '| - | - |', '$$', 'x + y', '$$'].join('\n')
    expect(unwrap(text)).toBe(
      ['Sums two numbers.', '```python', 'x = 1', 'y = 2', '```', '## Notes', 'Fast enough.', '| a | b |', '| - | - |', '$$', 'x + y', '$$'].join('\n')
    )
  })
})
