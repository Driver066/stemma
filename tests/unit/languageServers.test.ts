import { describe, expect, it } from 'vitest'
import { fallbackFlags } from '../../src/main/languageServers'

describe('fallbackFlags', () => {
  it('keeps the options that matter for reading code, with a standard', () => {
    expect(fallbackFlags('-std=c++20 -O2 -Wall -Iinclude -DDEBUG')).toEqual(['-std=c++20', '-Iinclude', '-DDEBUG'])
    expect(fallbackFlags('-O2 -Wall')).toEqual(['-std=c++17'])
    expect(fallbackFlags('')).toEqual(['-std=c++17'])
  })
})
