import { describe, expect, it } from 'vitest'
import { addMessage, clearHistory, emptyNotifications, removeMessage } from '../../src/renderer/src/notifications'
import type { Kind, NotificationState } from '../../src/renderer/src/notifications'

function send(state: NotificationState, id: number, kind: Kind, text: string, reading = false) {
  return addMessage(state, { id, kind, text, time: id * 1000 }, reading)
}

describe('notifications', () => {
  it('keeps only three cards and thirty rows, preserving a pending alert', () => {
    let state = send(emptyNotifications, 0, 'alert', 'Unsaved')
    for (let i = 1; i <= 40; i++) state = send(state, i, 'toast', String(i))
    expect(state.history).toHaveLength(30)
    expect(state.cards.map((item) => item.id)).toEqual([40, 39, 0])
    expect(clearHistory(state).history.map((row) => row.id)).toEqual([0])
    expect(removeMessage(clearHistory(state), 0)).toEqual(emptyNotifications)
  })

  it('counts repeats on screen but keeps the history in delivery order, including different kinds', () => {
    let state = send(emptyNotifications, 1, 'notice', 'A')
    state = send(state, 2, 'toast', 'A')
    state = send(state, 3, 'notice', 'A')
    expect(state.cards.map(({ kind, count }) => [kind, count])).toEqual([['notice', 2], ['toast', 1]])
    expect(state.history.map(({ id }) => id)).toEqual([3, 2, 1])
    expect(removeMessage(state, 2).history).toEqual([{ id: 3, time: 3000, text: 'A', kind: 'notice', count: 2 }])
  })

  it('starts a new card after dismissal and combines adjacent runs using the latest time', () => {
    let state = send(emptyNotifications, 1, 'toast', 'Draft cleared.')
    state = send(state, 2, 'toast', 'Draft cleared.')
    expect(state.cards[0].count).toBe(2)
    state = send({ ...state, cards: [] }, 3, 'toast', 'Draft cleared.')
    expect(state.cards[0].count).toBe(1)
    for (let i = 4; i <= 7; i++) state = send(state, i, 'toast', 'Draft cleared.')
    expect(state.cards[0].count).toBe(5)
    expect(state.history).toHaveLength(1)
    expect(state.history[0]).toMatchObject({ count: 7, time: 7000 })
  })

  it('records inline hints and messages while reading without making cards', () => {
    let state = send(emptyNotifications, 1, 'inline', 'A')
    state = send(state, 2, 'inline', 'A')
    state = send(state, 3, 'notice', 'B', true)
    expect(state.cards).toEqual([])
    expect(state.history.map((row) => row.count)).toEqual([1, 2])
    expect(removeMessage(state, 3).history).toEqual([state.history[1]])
  })
})
