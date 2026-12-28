import { expect, it } from 'vitest'
import { parseProfile, sameProfile } from '../../src/shared/cppProfiles'
import { runSteps } from '../../src/shared/run'

it('keeps the list limited to other workspace source files', () => {
  for (const sources of [[], ['../other.cc'], ['/outside.cpp'], ['@args'], ['main.cpp'], ['a.h'], ['a.cc', 'a.cc']]) {
    expect(() => parseProfile('main.cpp', { name: 'A', sources })).toThrow()
  }
  const a = { name: 'A', sources: ['course/a b.cpp'] }
  expect(parseProfile('main.cpp', a)).toEqual(a)
  expect(sameProfile(a, { ...a, sources: ['other.cc'] })).toBe(false)
  expect(sameProfile(a, { ...a, name: 'B' })).toBe(false)
  const steps = runSteps({ language: 'cpp', action: 'run', tool: 'g++', binary: 'bin',
    file: 'main.cpp', shownName: 'main.cpp', cppFlags: '', extraSources: a.sources })
  expect(steps[0].args).toEqual(['main.cpp', 'course/a b.cpp', '-o', 'bin'])
})
