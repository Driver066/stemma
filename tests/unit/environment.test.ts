import { describe, expect, it } from 'vitest'
import { ENVIRONMENT_ITEMS, installGuide } from '../../src/shared/environment'
import { packageVersions } from '../../src/main/environmentCheck'
import { createTranslator } from '../../src/shared/i18n'
import type { MessageKey } from '../../src/shared/i18n'

const en = createTranslator('en')
const zh = createTranslator('zh-CN')

const report = { platform: 'darwin', python: '/opt/miniconda3/bin/python', texTool: 'latexmk' as const }

describe('installGuide', () => {
  it('installs Python packages into the Python of the settings', () => {
    expect(installGuide('sympy', report)[0]).toEqual({ text: 'pip', command: '/opt/miniconda3/bin/python -m pip install sympy' })
    expect(installGuide('jupyter', report)[0].command).toBe('/opt/miniconda3/bin/python -m pip install ipykernel jupyter_client')
    // A path with spaces is quoted, for PowerShell as it needs.
    expect(installGuide('sympy', { ...report, platform: 'win32', python: 'C:\\Program Files\\Python313\\python.exe' })[0].command).toBe(
      "& 'C:\\Program Files\\Python313\\python.exe' -m pip install sympy"
    )
    // Quotes, dollar signs and backticks reach the shell as they are.
    expect(installGuide('sympy', { ...report, python: "/home/O'Connor/venv/bin/python" })[0].command).toBe(
      "'/home/O'\\''Connor/venv/bin/python' -m pip install sympy"
    )
    expect(installGuide('sympy', { ...report, python: '/opt/$py `x`/python' })[0].command).toBe("'/opt/$py `x`/python' -m pip install sympy")
    expect(installGuide('sympy', { ...report, platform: 'win32', python: "C:\\Users\\O'Connor\\python.exe" })[0].command).toBe(
      "& 'C:\\Users\\O''Connor\\python.exe' -m pip install sympy"
    )
    expect(installGuide('sympy', { ...report, python: null })).toEqual([{ text: 'needPython' }])
  })

  it('gives each platform its own way, and LaTeX the way of the tool chosen', () => {
    expect(installGuide('cpp', report)[0].command).toBe('xcode-select --install')
    expect(installGuide('cpp', { ...report, platform: 'linux' })[0].command).toBe('sudo apt install build-essential')
    expect(installGuide('cpp', { ...report, platform: 'win32' })[0].command).toContain('MSYS2')
    expect(installGuide('latex', report)[0].command).toContain('mactex')
    expect(installGuide('latex', { ...report, texTool: 'tectonic' })[0].command).toBe('brew install tectonic')
  })

  it('has words for every step, in both languages', () => {
    for (const item of ENVIRONMENT_ITEMS) {
      for (const platform of ['darwin', 'win32', 'linux']) {
        for (const texTool of ['latexmk', 'tectonic'] as const) {
          for (const python of ['/usr/bin/python3', null]) {
            for (const step of installGuide(item, { platform, python, texTool })) {
              const key = `envCheck.step.${step.text}` as MessageKey
              expect(en(key), key).not.toBe(key)
              expect(zh(key), key).not.toBe(key)
            }
          }
        }
      }
      expect(en(`envCheck.item.${item}` as MessageKey)).not.toBe(`envCheck.item.${item}`)
      expect(zh(`envCheck.uses.${item}` as MessageKey)).not.toBe(`envCheck.uses.${item}`)
    }
  })
})

describe('packageVersions', () => {
  it('gives null for a package that cannot be imported, and nothing for a Python that is not there', async () => {
    const python = process.platform === 'win32' ? 'python' : 'python3'
    const found = await packageVersions(python, ['json', 'no_such_package_here'], process.env)
    expect(found.no_such_package_here).toBeNull()
    expect(typeof found.json).toBe('string')
    expect(await packageVersions('/no/such/python', ['json'], process.env)).toEqual({ json: null })
  })
})

it('shows how to activate a formatter installed as a module', () => {
  for (const name of ['ruff', 'black'] as const) {
    const guide = installGuide(name, { platform: 'linux', python: '/course/python', texTool: 'latexmk' })
    expect(guide.map((s) => s.text)).toEqual(['pip', 'selectFormatPython'])
  }
})
