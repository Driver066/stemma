import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => ({ path: '', home: '', versions: new Map<string, string | null>() }))

vi.mock('../../src/main/runner', () => ({
  environment: async () => ({ PATH: fake.path }),
  versionOf: async (file: string) => (fake.versions.has(file) ? fake.versions.get(file) : 'Version 1')
}))

vi.mock('node:os', async (original) => {
  const actual = await original<typeof import('node:os')>()
  return { ...actual, default: { ...actual, homedir: () => fake.home }, homedir: () => fake.home }
})

const { toolChoices } = await import('../../src/main/toolChoices')

let base: string

async function program(file: string): Promise<string> {
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, '#!/bin/sh\n', { mode: 0o755 })
  return file
}

beforeEach(async () => {
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-tools-'))
  fake.home = path.join(base, 'home')
  fake.versions.clear()
})

afterEach(async () => {
  await fs.rm(base, { recursive: true, force: true })
})

describe.skipIf(process.platform === 'win32')('toolChoices', () => {
  it('finds Pythons on the PATH, in conda and pyenv, and in the open folder, each once', async () => {
    const bin = path.join(base, 'bin')
    const python312 = await program(path.join(bin, 'python3.12'))
    await fs.symlink(python312, path.join(bin, 'python3'))
    await program(path.join(bin, 'pythonw'))
    const stub = await program(path.join(base, 'usr', 'python3'))
    fake.versions.set(stub, null)
    const condaBase = await program(path.join(fake.home, 'miniconda3', 'bin', 'python'))
    const physics = await program(path.join(fake.home, 'miniconda3', 'envs', 'physics', 'bin', 'python'))
    const pyenv = await program(path.join(fake.home, '.pyenv', 'versions', '3.11.9', 'bin', 'python'))
    const root = path.join(base, 'work')
    const venv = await program(path.join(root, '.venv', 'bin', 'python'))
    // conda's base is on the PATH as well, under another name.
    await fs.symlink(condaBase, path.join(bin, 'python'))
    fake.path = [bin, path.join(base, 'usr'), path.join(base, 'missing')].join(path.delimiter)

    // Conda installed for everyone on the computer that runs the test is left out.
    const found = (await toolChoices('python', root)).filter((choice) => choice.path.startsWith(base))
    expect(found).toEqual([
      { path: venv, label: 'venv: .venv', aliases: [], version: 'Version 1' },
      { path: condaBase, label: 'conda: base', aliases: [path.join(bin, 'python')], version: 'Version 1' },
      { path: physics, label: 'conda: physics', aliases: [], version: 'Version 1' },
      { path: pyenv, label: 'pyenv: 3.11.9', aliases: [], version: 'Version 1' },
      { path: path.join(bin, 'python3'), aliases: [python312], version: 'Version 1' }
    ])
  })

  it('finds compilers under their versioned names', async () => {
    const bin = path.join(base, 'bin')
    await program(path.join(bin, 'gcc'))
    await program(path.join(bin, 'gcc-14'))
    await program(path.join(bin, 'clang'))
    await program(path.join(bin, 'g++-14'))
    await program(path.join(bin, 'gcc-ar'))
    await program(path.join(bin, 'clang++'))
    fake.path = bin
    expect((await toolChoices('c', null)).map((choice) => path.basename(choice.path))).toEqual(['clang', 'gcc', 'gcc-14'])
    expect((await toolChoices('cpp', null)).map((choice) => path.basename(choice.path))).toEqual(['clang++', 'g++-14'])
  })
})
