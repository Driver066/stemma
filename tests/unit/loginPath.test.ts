import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { PRINT_PATH, joinPaths, loginShell, pathFromShellOutput } from '../../src/main/runner'

describe('reading the login shell PATH', () => {
  it.skipIf(process.platform === 'win32')('prints the PATH between the markers', () => {
    const stdout = execFileSync('/bin/sh', ['-c', PRINT_PATH], {
      encoding: 'utf8',
      env: { PATH: '/opt/homebrew/bin:/usr/bin:/bin' }
    })
    expect(pathFromShellOutput(stdout)).toBe('/opt/homebrew/bin:/usr/bin:/bin')
  })

  it('ignores what startup files print around it, and finds nothing without both markers', () => {
    expect(pathFromShellOutput('Welcome!\n__STEMMA_PATH__/a:/b__STEMMA_PATH__')).toBe('/a:/b')
    expect(pathFromShellOutput('__STEMMA_PATH__')).toBeNull()
    expect(pathFromShellOutput('__STEMMA_PATH____STEMMA_PATH__')).toBeNull()
    expect(pathFromShellOutput('')).toBeNull()
  })

  it.skipIf(process.platform === 'win32')('keeps the first of each folder, in order', () => {
    expect(joinPaths('/shell:/usr/bin', ['/Library/Frameworks/Python.framework/Versions/3.14/bin', '/usr/local/bin'], '/usr/bin:/bin')).toBe(
      '/shell:/usr/bin:/Library/Frameworks/Python.framework/Versions/3.14/bin:/usr/local/bin:/bin'
    )
    expect(joinPaths('', ['/usr/local/bin'], '/usr/bin:/bin')).toBe('/usr/local/bin:/usr/bin:/bin')
  })

  it('asks the user\'s shell, or the system\'s usual one when none is set', () => {
    const saved = process.env.SHELL
    try {
      process.env.SHELL = '/usr/bin/fish'
      expect(loginShell()).toBe('/usr/bin/fish')
      delete process.env.SHELL
      // Linux has no /bin/zsh unless someone installed it.
      expect(loginShell()).toBe(process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash')
    } finally {
      if (saved === undefined) delete process.env.SHELL
      else process.env.SHELL = saved
    }
  })
})
