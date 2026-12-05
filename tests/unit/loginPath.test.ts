import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { PRINT_PATH, joinPaths, pathFromShellOutput } from '../../src/main/runner'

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
})
