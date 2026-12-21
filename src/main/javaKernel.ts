import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { KernelMessage } from '../shared/kernel'
import { JSHELL_SPEC } from '../shared/notebook'
import source from './StemmaKernel.java?raw'

/** The source launcher needs a real file outside app.asar. Never write it into a course folder. */
export async function javaKernelSource(): Promise<{ file: string; cleanup: () => Promise<void> }> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-jshell-'))
  const file = path.join(dir, 'StemmaKernel.java')
  const cleanup = (): Promise<void> => fs.rm(dir, { recursive: true, force: true }).catch(() => undefined)
  try {
    await fs.writeFile(file, source, 'utf8')
    return { file, cleanup }
  } catch (error) {
    await cleanup()
    throw error
  }
}

export function javaCommand(command: { op: string; id?: string; value?: string; code?: string }): string {
  const encode = (text = ''): string => Buffer.from(text).toString('base64')
  return [command.op, encode(command.id), encode(command.code ?? command.value)].join('\t')
}

/** Private per-kernel state, independent of Python or an installed Jupyter server. */
export function javaEvents(): (line: string) => KernelMessage | null {
  const failed = new Set<string>()
  return (line) => {
    const [op, ...fields] = line.trimEnd().split('\t')
    const [id, value = '', text = ''] = fields.map((field) => Buffer.from(field, 'base64').toString('utf8'))
    switch (op) {
      case 'started': return { type: 'started', kernel: { ...JSHELL_SPEC, python: id } }
      case 'status': return { type: 'status', state: id as 'busy' | 'idle' | 'restarting' }
      case 'fail': return { type: 'fail', message: id }
      case 'count': return { type: 'count', id, count: Number(value) }
      case 'input': return { type: 'input', id, prompt: 'System.in', password: false }
      case 'stdout':
      case 'stderr':
        return { type: 'output', id, output: { output_type: 'stream', name: op, text: value } }
      case 'result':
        return { type: 'output', id, output: {
          output_type: 'execute_result', execution_count: Number(value), data: { 'text/plain': text }, metadata: {}
        } }
      case 'error':
        failed.add(id)
        return { type: 'output', id, output: {
          output_type: 'error', ename: value, evalue: text, traceback: [value + ': ' + text]
        } }
      case 'aborted': return { type: 'done', id, status: 'aborted' }
      case 'done': return { type: 'done', id, status: failed.delete(id) ? 'error' : 'ok' }
      default: return null
    }
  }
}
