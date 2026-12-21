import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { SampleRequest } from '../../src/shared/samples'
import { page, useWorkspace, workspace } from './harness'

useWorkspace()

test('ignores stale stop tokens, rejects concurrent batches and accepts a new batch after completion', async () => {
  test.setTimeout(60_000)
  await fs.writeFile(path.join(workspace, 'wait.py'), [
    'import time, sys',
    'from pathlib import Path',
    'flag = Path(__file__).with_name(sys.stdin.read())',
    'while not flag.exists(): time.sleep(0.02)',
    'print(42)'
  ].join('\n'))
  const request = (token: string): SampleRequest => ({
    token,
    path: 'wait.py',
    set: {
      version: 1, timeoutMs: 20_000,
      cases: [{ id: 'one', name: 'Wait', stdin: token, stdout: '42', inputs: [], outputs: [] }]
    }
  })
  for (const token of ['first', 'second']) {
    const job = await page.evaluateHandle((input) => {
      const events: string[] = []
      const off = window.stemma.samples.onEvent((message) => {
        if (message.token === input.token) events.push(message.kind === 'result' ? message.result.status : message.kind)
      })
      return { events, off, done: window.stemma.samples.run(input) }
    }, request(token))
    try {
      await expect.poll(() => job.evaluate((j) => j.events), { timeout: 15_000 }).toContain('running')
      if (token === 'first') {
        await page.evaluate(() => window.stemma.samples.stop('previous'))
        await expect(page.evaluate((input) => window.stemma.samples.run(input), request('second'))).rejects.toThrow('SAMPLES_BUSY')
        await fs.writeFile(path.join(workspace, token), '')
      } else {
        await page.evaluate(() => window.stemma.samples.stop('second'))
      }
      await job.evaluate((j) => j.done)
      expect(await job.evaluate((j) => j.events)).toEqual(['running', token === 'first' ? 'passed' : 'stopped'])
    } finally {
      await job.evaluate((j) => j.off())
      await job.dispose()
    }
  }
})
