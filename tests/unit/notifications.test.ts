import { describe, expect, it } from 'vitest'
import { addMessage } from '../../src/renderer/src/notifications'
import type { Message } from '../../src/renderer/src/notifications'

describe('notifications', () => {
  it('keeps only three cards and thirty messages, preserving a pending alert', () => {
    let list = addMessage([], 0, 'alert', 'Unsaved')
    for (let i = 1; i <= 40; i++) list = addMessage(list, i, 'toast', String(i))
    expect(list).toHaveLength(30)
    expect(list.filter((item) => item.visible).map((item) => item.id)).toEqual([40, 39, 0])
  })

  it('counts repeats even when another card arrived between them, without merging different kinds', () => {
    let list: Message[] = []
    list = addMessage(list, 1, 'notice', 'A')
    list = addMessage(list, 2, 'toast', 'A')
    list = addMessage(list, 3, 'notice', 'A')
    expect(list.map(({ kind, count }) => [kind, count])).toEqual([['notice', 2], ['toast', 1]])
  })

  it('records formula hints without making extra cards', () => {
    const list = addMessage(addMessage([], 1, 'inline', 'A'), 2, 'inline', 'A')
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ visible: false, count: 2 })
  })
})
