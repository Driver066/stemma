/// <reference types="vite/client" />
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { compareText } from '../../src/shared/sampleCompare'
import type { SampleResult } from '../../src/shared/samples'
import { SampleResults } from '../../src/renderer/src/samples/SampleResults'

vi.mock('../../src/renderer/src/i18n', async () => {
  const { createTranslator } = await import('../../src/shared/i18n')
  return { useLocale: () => 'en', t: createTranslator('en') }
})

function render(partial: Partial<SampleResult>): string {
  return renderToStaticMarkup(createElement(SampleResults, {
    name: 'Trial', path: 'score.py', log: '', running: false, stale: false,
    onEdit() {}, onRerun() {},
    result: { id: 'a', ms: 3, code: 0, status: 'failed', stdout: '', stderr: '', checks: [], ...partial }
  }))
}

it('opens the first failure and marks the correct code point on both sides after a tolerated number', () => {
  const html = render({
    checks: [
      { path: null, ...compareText('ok', 'ok') },
      { path: 'score.txt', change: 'created', ...compareText('sum\r\n😀 1.00 2', 'sum\n😀 1 3', 0.1) }
    ],
    stderr: 'trace output'
  })
  expect(html).toContain('Line 2, column 5')
  expect(html).toContain('<mark>2</mark>')
  expect(html).toContain('<mark>3</mark>')
  expect(html).not.toContain('trace output')
})

it('distinguishes a blank line from the end of the expected output', () => {
  const html = render({ checks: [{ path: null, ...compareText('42\n', '42\n\n') }] })
  expect(html).toContain('Line 2, column 1')
  expect(html).toContain('title="End of text"')
  expect(html).toContain('title="Line break"')
})

it('opens diagnostics on a runtime error and treats output as text', () => {
  const html = render({ status: 'error', code: 1, stderr: 'ValueError: <input>', stdout: 'partial text' })
  expect(html).toContain('ValueError: &lt;input&gt;')
  expect(html).not.toContain('partial text')
})
