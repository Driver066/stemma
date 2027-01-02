import { expect, it } from 'vitest'
import { readAnki } from '../../src/main/anki'
import { imageTapeAt, swept, tapeText } from '../../src/shared/imageTape'
import { blankCard, checkChoices, literalExcerpt, plain, validCard } from '../../src/shared/studyCards'
import { ankiFixture } from '../ankiFixture'

it.each([true, false])('reads deck structure, reversed templates, grouped clozes and media (modern=%s)', (modern) => {
  const image = Buffer.from('89504e470d0a1a0a', 'hex')
  const { notes, media } = readAnki(ankiFixture(modern, image))
  expect(notes.map((c) => c.deck)).toEqual(['Science::Motion', 'Science::Motion', 'Geography', 'Geography'])
  expect(notes[0].front).toContain('Force')
  expect(notes[0].front).not.toContain('leak:')
  expect(notes[0].front).not.toContain('F=ma')
  expect(notes[0].back).toContain('F=ma')
  expect(notes[1].front).not.toContain('Force')
  expect(notes[1].back).toContain('Force')
  expect(notes[0].front).toBe(notes[1].back)
  expect(notes[0].back).toBe(notes[1].front)
  expect(notes[0].back).not.toContain('Force')
  expect(notes[2].front).toBe('{{c1::A}} and {{c2::B}} vs C')
  expect(notes[3].front).toBe('A and B vs {{c1::C}}')
  expect(notes[2].back).toContain('Related places')
  expect(media).toEqual([{ data: new Uint8Array(image), extension: 'png', name: 'gráph 1.png' }])
})

it('rejects invalid packages and skips disguised images', () => {
  expect(() => readAnki(new Uint8Array([1]))).toThrow()
  expect(readAnki(ankiFixture(false, Buffer.from('<svg/>'))).missing).toBe(1)
})

it('serializes covers at one embed only and ignores malformed regions', () => {
  const regions = [{ x: 50, y: 0, width: 100, height: 200 }, { x: 8000, y: 0, width: 2000, height: 10000 }]
  expect(swept(regions[0], { x: 0, y: 5 }, { x: 200, y: 5 })).toBe(true)
  expect(swept(regions[0], { x: 0, y: 250 }, { x: 200, y: 250 })).toBe(false)
  const text = tapeText(regions)
  expect(imageTapeAt(text + 'rest')).toEqual({ regions, length: text.length })
  expect(imageTapeAt(' ' + text).length).toBe(0)
  for (const item of ['0,0,1,0', '0,10000,1,2', '1,1,1', '0,0,1,1;']) {
    expect(imageTapeAt('%%image-tape:' + item + '%%').length).toBe(0)
  }
  const card = { ...blankCard(), kind: 'occlusion' as const, picture: { path: 'graph.png', regions } }
  expect(validCard(card)).toBe(true)
  expect(validCard({ ...card, picture: { path: 'graph.png', regions: [] } })).toBe(false)
})

it('keeps literal PDF syntax in review', () => {
  for (const text of ['__init__', '1. A & B', '**price** $3', 'x < y', '# title', '+ hello']) {
    expect(plain(literalExcerpt(text))).toBe(text)
  }
})

it('requires an exact choice set and a single key for radio cards', () => {
  const choices = ['a', 'b', 'c'].map((text, index) => ({ text, correct: index !== 1 }))
  const card = { ...blankCard(), front: 'Pick', kind: 'choice' as const, choices }
  expect(validCard(card)).toBe(false)
  expect(validCard({ ...card, multiple: true })).toBe(true)
  expect(checkChoices(choices, [2, 0])).toBe(true)
  expect(checkChoices(choices, [0])).toBe(false)
  expect(checkChoices(choices, [0, 1, 2])).toBe(false)
})
