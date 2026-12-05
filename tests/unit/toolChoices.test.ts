import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => ({
  path: '',
  home: '',
  versions: new Map<string, string | null>(),
  asked: [] as string[],
  asking: 0,
  mostAsking: 0
}))

vi.mock('../../src/main/runner', () => ({
  environment: async () => ({ PATH: fake.path }),
  versionOf: async (file: string) => {
    fake.asked.push(file)
    fake.asking++
    fake.mostAsking = Math.max(fake.mostAsking, fake.asking)
    await new Promise((resolve) => setTimeout(resolve, 5))
    fake.asking--
    return fake.versions.has(file) ? fake.versions.get(file) : 'Version 1'
  }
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
  fake.asked.length = 0
  fake.mostAsking = 0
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
      { path: venv, label: 'venv: .venv', aliases: [], version: '' },
      { path: condaBase, label: 'conda: base', aliases: [path.join(bin, 'python')], version: 'Version 1' },
      { path: physics, label: 'conda: physics', aliases: [], version: 'Version 1' },
      { path: pyenv, label: 'pyenv: 3.11.9', aliases: [], version: 'Version 1' },
      { path: path.join(bin, 'python3'), aliases: [python312], version: 'Version 1' }
    ])
  })

  it('does not run a Python of the open folder, and keeps virtual environments apart from their base', async () => {
    const bin = path.join(base, 'bin')
    const python312 = await program(path.join(bin, 'python3.12'))
    const root = path.join(base, 'work')
    // A virtual environment's python is a link to the Python it was made from.
    await fs.mkdir(path.join(root, '.venv', 'bin'), { recursive: true })
    await fs.writeFile(path.join(root, '.venv', 'pyvenv.cfg'), 'home = /usr/bin\nversion = 3.12.4\n')
    await fs.symlink(python312, path.join(root, '.venv', 'bin', 'python'))
    // An activated environment elsewhere puts its own bin on the PATH.
    const elsewhere = path.join(base, 'tools', 'env')
    await fs.mkdir(path.join(elsewhere, 'bin'), { recursive: true })
    await fs.writeFile(path.join(elsewhere, 'pyvenv.cfg'), 'version_info = 3.12.4.final.0\n')
    await fs.symlink(python312, path.join(elsewhere, 'bin', 'python'))
    fake.path = [path.join(elsewhere, 'bin'), bin].join(path.delimiter)

    const found = (await toolChoices('python', root)).filter((choice) => choice.path.startsWith(base))
    expect(found).toEqual([
      { path: path.join(root, '.venv', 'bin', 'python'), label: 'venv: .venv', aliases: [], version: 'Python 3.12.4' },
      { path: path.join(elsewhere, 'bin', 'python'), aliases: [], version: 'Version 1' },
      { path: python312, aliases: [], version: 'Version 1' }
    ])
    expect(fake.asked.some((file) => file.startsWith(root))).toBe(false)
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

  it('asks a few versions at a time, and keeps the order they were found in', async () => {
    const bin = path.join(base, 'bin')
    const names = Array.from({ length: 10 }, (_, index) => `gcc-${index + 1}`)
    for (const name of names) await program(path.join(bin, name))
    fake.path = bin
    const found = (await toolChoices('c', null)).map((choice) => path.basename(choice.path))
    expect([...found].sort()).toEqual([...names].sort())
    expect(found).toEqual(fake.asked.map((file) => path.basename(file)))
    expect(fake.mostAsking).toBeGreaterThan(1)
    expect(fake.mostAsking).toBeLessThanOrEqual(4)
  })
})
