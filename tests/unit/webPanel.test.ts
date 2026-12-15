import { describe, expect, it } from 'vitest'
import { hostOf, parseSites, SUGGESTED_SITES } from '../../src/shared/webPanel'

describe('the pages kept in the web panel', () => {
  it('reads web pages only, once each, naming those without a title by their host', () => {
    const raw = JSON.stringify([
      { title: 'Radio', url: 'https://radio.example/' },
      { title: '', url: 'https://www.music.example/list' },
      { title: 'Again', url: 'https://radio.example/' },
      { title: 'Local', url: 'file:///etc/passwd' },
      'nonsense',
      null
    ])
    expect(parseSites(raw)).toEqual([
      { title: 'Radio', url: 'https://radio.example/' },
      { title: 'music.example', url: 'https://www.music.example/list' }
    ])
  })

  it('reads nothing from nothing or from what is not a list', () => {
    expect(parseSites(null)).toEqual([])
    expect(parseSites('{')).toEqual([])
    expect(parseSites('{"url":"https://a.example"}')).toEqual([])
  })

  it('names an address by its host', () => {
    expect(hostOf('https://www.youtube.com/watch?v=1')).toBe('youtube.com')
    expect(hostOf('not an address')).toBe('not an address')
  })

  it('suggests only web pages', () => {
    for (const site of SUGGESTED_SITES) expect(site.url).toMatch(/^https:\/\//)
  })
})
