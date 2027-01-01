import { describe, expect, it } from 'vitest'
import {
  addGap, answers, appendSelection, blankCard, readAlternatives, createCard, day, fillGaps, gaps,
  intervals, matches, options, plan, queue, rate, validCard
} from '../../src/shared/studyCards'

const now = new Date(2026, 5, 15, 14)
const fresh = () => createCard({ ...blankCard(), front: '**borrow**', back: '借入', kind: 'word' }, 'english', now)

describe('card collection', () => {
  it('collects back first, appends Markdown and leaves tape boundaries out', () => {
    const a = appendSelection(blankCard(), 'back', '借入', 'note.md', [])
    const b = appendSelection(a, 'front', '%%tape%%**borrow**%%/tape%%', 'book.md', [])
    const c = appendSelection(b, 'back', '$x$ and **y**', 'note.md', [])
    expect(a.front).toBe('')
    expect(c.front).toBe('**borrow**')
    expect(c.back).toBe('借入\n\n$x$ and **y**')
    expect(validCard(c)).toBe(true)
    expect(validCard(a)).toBe(false)
    expect(validCard({ ...b, kind: 'single', back: '' })).toBe(true)
    expect(appendSelection({ ...b, kind: 'single' }, 'back', 'more', 'book.md', []).kind).toBe('basic')
  })

  it('keeps each note’s local pictures and links when collecting into both faces', () => {
    const files = ['a/note.md', 'b/note.md', 'a/image.png', 'b/image.png', 'b/my image.png']
    const initial = appendSelection(blankCard(), 'back', '![](image.png)', 'a/note.md', files)
    const second = appendSelection(initial, 'front', '![](image.png) ![[image.png]]', 'b/note.md', files)
    const result = appendSelection(second, 'back', '![test](my%20image.png) `![](image.png)`', 'b/note.md', files)
    expect(result.source).toBe('a/note.md')
    expect(result.front).toBe('![](../b/image.png) ![[b/image.png]]')
    expect(result.back).toBe('![](image.png)\n\n![test](../b/my%20image.png) `![](image.png)`')
  })

  it('checks the rendered words in formatted answers and keeps literal punctuation in code', () => {
    for (const markup of ['_borrow_', '<u>borrow</u>', '***borrow***', '**_borrow_**', '[borrow](note.md)', '[[loan|borrow]]']) {
      expect(matches('borrow', [markup])).toBe(true)
    }
    expect(matches('take temporarily', ['### **take**<br>_temporarily_'])).toBe(true)
    expect(matches('a & b', ['a &amp; **b**'])).toBe(true)
    expect(matches('_borrow_', ['`_borrow_`'])).toBe(true)
    expect(matches('borrow', ['`_borrow_`'])).toBe(false)
  })

  it('keeps alternatives with the right blank when adding another before it', () => {
    const one = addGap('borrow or lend', 10, 14)
    const two = addGap(one, 0, 6)
    const card = { ...fresh(), kind: 'cloze' as const, front: two, alternatives: { '1': ['give', 'loan'] } }
    expect(gaps(two).map((g) => g.id)).toEqual(['2', '1'])
    expect(fillGaps(two, false)).toBe('〔1〕 or 〔2〕')
    expect(fillGaps(two, true)).toBe('borrow or lend')
    expect(validCard(card)).toBe(true)
    expect(addGap(two, 0, 10)).toBe(two)
    expect(validCard({ ...card, front: one + one })).toBe(false)
    expect(validCard({ ...card, front: 'no gaps' })).toBe(false)
    expect(matches(' LOAN ', options(card, answers(card)[1]))).toBe(true)
    expect(matches('loan', options(card, answers(card)[0]))).toBe(false)
  })

  it('keeps semicolons and formatting inside one answer, but migrates legacy strings once', () => {
    const alternatives = readAlternatives({ meaning: ['**借入**；归还', 'borrow; repay', ''], 1: 'one;two；three' })
    const card = { ...fresh(), alternatives }
    expect(alternatives[1]).toEqual(['one', 'two', 'three'])
    expect(readAlternatives(alternatives)).toEqual(alternatives)
    const accepted = options(card, answers(card)[0])
    expect(matches('借入；归还', accepted)).toBe(true)
    expect(matches('归还', accepted)).toBe(false)
    expect(matches('ＢＯＲＲＯＷ; repay', accepted)).toBe(true)
    expect(matches('borrow', accepted)).toBe(false)
    expect(matches('', accepted)).toBe(false)
  })
})

describe('scheduled and free practice', () => {
  it('shows the same four due dates it commits, and counts learning repeats only when due', () => {
    const card = fresh()
    const dates = intervals(card, now)
    const times = ([1, 2, 3, 4] as const).map((g) => {
      const result = rate(card, 'daily', g, false, now)
      expect(result.schedule.due).toEqual(dates[g].card.due)
      expect(result.schedule.reps).toBe(1)
      expect(result.started).toBe(+now)
      return +result.schedule.due
    })
    expect(times).toEqual([...times].sort((a, b) => a - b))
    expect(new Set(times).size).toBe(4)
    const repeat = rate(card, 'daily', 1, false, now)
    expect(plan([repeat, fresh()], 1, now).fresh).toEqual([])
    expect(queue([repeat], 0, 'daily', now)).toEqual([])
    expect(queue([repeat], 0, 'daily', repeat.schedule.due)).toEqual([repeat])
    expect(queue([repeat, card], 1, 'daily', day(now, 1))).toEqual([repeat, card])
  })

  it('keeps FSRS history out of free practice while tracking and clearing difficult cards', () => {
    const initial = rate(fresh(), 'daily', 4, false, now)
    for (const mode of ['free', 'mistakes'] as const) {
      const wrong = rate(initial, mode, 3, true, day(now, 3))
      expect(wrong.schedule).toEqual(initial.schedule)
      expect(wrong.misses).toBe(1)
      expect(queue([initial, wrong], 1, 'mistakes', now)).toEqual([wrong])
      expect(rate(wrong, mode, 3, false, now).trouble).toBe(false)
      expect(rate(wrong, mode, 2, false, now).trouble).toBe(true)
    }
    expect(rate(fresh(), 'free', 1, true, now).started).toBeUndefined()
  })

  it('forecasts only scheduled reviews in the next seven calendar days', () => {
    const items = [-1, 0, 1, 1, 7, 8].map((offset) => {
      const card = fresh()
      return { ...card, started: +day(now, -3), schedule: { ...card.schedule, due: day(now, offset) } }
    })
    const result = plan([...items, fresh()], 10, now)
    expect(result.forecast.map((b) => b.count)).toEqual([2, 0, 0, 0, 0, 0, 1])
    expect(result.due).toHaveLength(2)
    expect(result.next).toEqual(day(now, 1))
    expect(result.fresh).toHaveLength(1)
  })
})
