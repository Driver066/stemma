import { describe, expect, it, vi } from 'vitest'
import { detailOf, parsePlace, publishDetail, subscribeDetails } from '../../src/renderer/src/statusDetails'
import type { PdfDetail } from '../../src/renderer/src/statusDetails'

const pdf = (page: number): PdfDetail => ({ kind: 'pdf', page, pages: 10, scale: 1, goToPage: () => undefined })

describe('status details', () => {
  it('shows what the tab used last told about a file, and forgets a closed tab', () => {
    const first = {}
    const second = {}
    const heard = vi.fn()
    const stop = subscribeDetails(heard)
    publishDetail(first, 'a.pdf', pdf(1))
    publishDetail(second, 'a.pdf', pdf(5))
    expect(detailOf('a.pdf')).toMatchObject({ page: 5 })
    publishDetail(first, 'a.pdf', pdf(2))
    expect(detailOf('a.pdf')).toMatchObject({ page: 2 })
    publishDetail(first, '', null)
    expect(detailOf('a.pdf')).toMatchObject({ page: 5 })
    publishDetail(second, '', null)
    expect(detailOf('a.pdf')).toBeUndefined()
    expect(detailOf(null)).toBeUndefined()
    expect(heard).toHaveBeenCalledTimes(5)
    stop()
  })

  it('follows a tab whose file was renamed', () => {
    const tab = {}
    publishDetail(tab, 'old.pdf', pdf(3))
    publishDetail(tab, 'new.pdf', pdf(3))
    expect(detailOf('old.pdf')).toBeUndefined()
    expect(detailOf('new.pdf')).toMatchObject({ page: 3 })
    publishDetail(tab, '', null)
  })
})

describe('parsePlace', () => {
  it('reads a line, or a line and a column', () => {
    expect(parsePlace('12')).toEqual({ line: 12 })
    expect(parsePlace(' 12:5 ')).toEqual({ line: 12, column: 5 })
    expect(parsePlace('12,5')).toEqual({ line: 12, column: 5 })
    expect(parsePlace('12：5')).toEqual({ line: 12, column: 5 })
    expect(parsePlace('12 5')).toEqual({ line: 12, column: 5 })
    expect(parsePlace('12:0')).toEqual({ line: 12 })
  })

  it('refuses anything else', () => {
    expect(parsePlace('')).toBeNull()
    expect(parsePlace('0')).toBeNull()
    expect(parsePlace('abc')).toBeNull()
    expect(parsePlace('-3')).toBeNull()
    expect(parsePlace('1:2:3')).toBeNull()
  })
})
