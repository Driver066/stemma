import { describe, expect, it } from 'vitest'
import {
  INBOX,
  MAX_DONE,
  addDays,
  applyTaskAction,
  asTaskAction,
  daysFrom,
  defaultTaskState,
  doneTasks,
  dueCount,
  groupWord,
  groupWordAt,
  groupsMatching,
  normalizeTaskState,
  openTasks,
  parseCapture,
  parseDueWord
} from '../../src/shared/tasks'
import type { TaskAction, TaskState } from '../../src/shared/tasks'

function run(actions: TaskAction[], start: TaskState = defaultTaskState()): TaskState {
  return actions.reduce((state, action, index) => applyTaskAction(state, action, 1000 + index), start)
}

const withGroups = (): TaskState =>
  run([
    { type: 'group-add', id: 'chem', name: 'CHEM 1210' },
    { type: 'group-add', id: 'math', name: 'MATH  4181 ' },
    { type: 'add', id: 'a', text: '  Lab report\n7 ', group: 'chem' },
    { type: 'add', id: 'b', text: 'Problem set 9', group: 'chem' },
    { type: 'add', id: 'c', text: 'Email the TA' },
    { type: 'add', id: 'd', text: 'Homework 10', group: 'math', due: '2026-12-15' }
  ])

describe('the to-do list', () => {
  it('adds tasks to their group, cleaned, or to the inbox', () => {
    const state = withGroups()
    expect(state.groups.map((group) => group.name)).toEqual(['', 'CHEM 1210', 'MATH 4181'])
    expect(openTasks(state, 'chem').map((task) => task.text)).toEqual(['Lab report 7', 'Problem set 9'])
    expect(openTasks(state, INBOX).map((task) => task.id)).toEqual(['c'])
    expect(state.tasks.find((task) => task.id === 'd')?.due).toBe('2026-12-15')
    // Empty text, a repeated id, or a group that is not there.
    const after = run([
      { type: 'add', id: 'e', text: '   ' },
      { type: 'add', id: 'a', text: 'again' },
      { type: 'add', id: 'f', text: 'lost', group: 'gone' }
    ], state)
    expect(after.tasks).toHaveLength(5)
    expect(after.tasks.find((task) => task.id === 'f')?.group).toBe(INBOX)
  })

  it('ticks tasks off and on, the latest done first', () => {
    const state = run(
      [
        { type: 'done', id: 'a', done: true },
        { type: 'done', id: 'b', done: true }
      ],
      withGroups()
    )
    expect(openTasks(state, 'chem')).toEqual([])
    expect(doneTasks(state, 'chem').map((task) => task.id)).toEqual(['b', 'a'])
    const back = applyTaskAction(state, { type: 'done', id: 'a', done: false }, 5000)
    expect(back.tasks.find((task) => task.id === 'a')).toMatchObject({ done: false, doneAt: null })
    expect(applyTaskAction(back, { type: 'clear-done', group: 'chem' }, 6000).tasks.map((task) => task.id)).toEqual(['a', 'c', 'd'])
  })

  it('moves tasks before another or to the end of a group', () => {
    let state = applyTaskAction(withGroups(), { type: 'move', id: 'b', group: 'chem', before: 'a' }, 0)
    expect(openTasks(state, 'chem').map((task) => task.id)).toEqual(['b', 'a'])
    state = applyTaskAction(state, { type: 'move', id: 'c', group: 'math', before: null }, 0)
    expect(openTasks(state, 'math').map((task) => task.id)).toEqual(['d', 'c'])
    expect(applyTaskAction(state, { type: 'move', id: 'c', group: 'gone', before: null }, 0)).toBe(state)
  })

  it('edits, dates and removes tasks; an action about one gone changes nothing', () => {
    const state = run(
      [
        { type: 'edit', id: 'c', text: 'Email the TA about lab 7' },
        { type: 'due', id: 'c', due: '2026-12-20' },
        { type: 'due', id: 'd', due: null },
        { type: 'remove', id: 'a' }
      ],
      withGroups()
    )
    expect(state.tasks.find((task) => task.id === 'c')).toMatchObject({ text: 'Email the TA about lab 7', due: '2026-12-20' })
    expect(state.tasks.find((task) => task.id === 'd')?.due).toBeNull()
    expect(state.tasks.some((task) => task.id === 'a')).toBe(false)
    expect(applyTaskAction(state, { type: 'edit', id: 'zz', text: 'x' }, 0)).toBe(state)
    expect(applyTaskAction(state, { type: 'due', id: 'c', due: '2026-02-30' }, 0).tasks.find((task) => task.id === 'c')?.due).toBeNull()
  })

  it('renames, reorders and removes groups; the inbox stays first and stays', () => {
    let state = run(
      [
        { type: 'done', id: 'b', done: true },
        { type: 'group-rename', id: 'chem', name: 'Chemistry' },
        { type: 'group-rename', id: INBOX, name: 'Mine' },
        { type: 'group-move', id: 'math', before: INBOX },
        { type: 'group-remove', id: INBOX }
      ],
      withGroups()
    )
    expect(state.groups.map((group) => group.id)).toEqual([INBOX, 'math', 'chem'])
    expect(state.groups[0].name).toBe('')
    expect(state.groups[2].name).toBe('Chemistry')
    state = applyTaskAction(state, { type: 'group-remove', id: 'chem' }, 0)
    // What was still to do goes to the inbox; what was done goes.
    expect(state.groups.map((group) => group.id)).toEqual([INBOX, 'math'])
    expect(openTasks(state, INBOX).map((task) => task.id)).toEqual(['a', 'c'])
    expect(state.tasks.some((task) => task.id === 'b')).toBe(false)
  })

  it('keeps only so many tasks done', () => {
    const actions: TaskAction[] = []
    for (let i = 0; i < MAX_DONE + 5; i++) actions.push({ type: 'add', id: `t${i}`, text: `Task ${i}` }, { type: 'done', id: `t${i}`, done: true })
    const state = run(actions)
    expect(state.tasks).toHaveLength(MAX_DONE)
    expect(state.tasks[0].id).toBe('t5')
  })

  it('counts what is due today or late', () => {
    const state = run([
      { type: 'add', id: 'a', text: 'late', due: '2026-12-10' },
      { type: 'add', id: 'b', text: 'today', due: '2026-12-14' },
      { type: 'add', id: 'c', text: 'later', due: '2026-12-15' },
      { type: 'add', id: 'd', text: 'done', due: '2026-12-01' },
      { type: 'done', id: 'd', done: true }
    ])
    expect(dueCount(state, '2026-12-14')).toBe(2)
  })

  it('reads a list kept by hand or by another version', () => {
    const state = normalizeTaskState({
      groups: [{ id: 'inbox', name: 'x' }, { id: 'g', name: '  Group ' }, { id: 'g', name: 'twice' }, { id: 'h', name: '' }, 'junk'],
      tasks: [
        { id: 'a', text: 'One', group: 'g', done: true, doneAt: 5, due: '2026-13-01' },
        { id: 'a', text: 'again' },
        { id: 'b', text: 'Two', group: 'nowhere', created: 3 },
        { id: 'c', text: '' },
        null
      ]
    })
    expect(state.groups).toEqual([{ id: INBOX, name: '' }, { id: 'g', name: 'Group' }])
    expect(state.tasks).toEqual([
      { id: 'a', text: 'One', group: 'g', done: true, doneAt: 5, created: 0, due: null },
      { id: 'b', text: 'Two', group: INBOX, done: false, doneAt: null, created: 3, due: null }
    ])
    expect(normalizeTaskState('nonsense')).toEqual(defaultTaskState())
  })

  it('checks the actions a page sends', () => {
    expect(asTaskAction({ type: 'add', id: 'a', text: 'x', due: 'soon' })).toEqual({ type: 'add', id: 'a', text: 'x', group: undefined, due: null, before: null })
    expect(asTaskAction({ type: 'group-add', id: 'g', name: 'G' })).toEqual({ type: 'group-add', id: 'g', name: 'G' })
    expect(asTaskAction({ type: 'clear-done', group: 'g' })).toEqual({ type: 'clear-done', group: 'g' })
    expect(() => asTaskAction({ type: 'done', id: 'a', done: 'yes' })).toThrow()
    expect(() => asTaskAction({ type: 'explode' })).toThrow()
  })
})

describe('typing a task', () => {
  // A Monday.
  const today = '2026-12-14'
  const groups = withGroups().groups

  it('reads the days of @ words', () => {
    expect(parseDueWord('today', today)).toBe(today)
    expect(parseDueWord('明天', today)).toBe('2026-12-15')
    expect(parseDueWord('fri', today)).toBe('2026-12-18')
    expect(parseDueWord('周一', today)).toBe('2026-12-21')
    expect(parseDueWord('Sunday', today)).toBe('2026-12-20')
    expect(parseDueWord('12/20', today)).toBe('2026-12-20')
    expect(parseDueWord('1/5', today)).toBe('2027-01-05')
    expect(parseDueWord('3月2日', today)).toBe('2027-03-02')
    expect(parseDueWord('2027-02-01', today)).toBe('2027-02-01')
    expect(parseDueWord('2/30', today)).toBeNull()
    expect(parseDueWord('someday', today)).toBeNull()
  })

  it('takes #group and @day out of the text', () => {
    expect(parseCapture('Lab report #chem1210 @fri', groups, today)).toEqual({ text: 'Lab report', group: 'chem', due: '2026-12-18' })
    expect(parseCapture('Homework #math @tomorrow', groups, today)).toEqual({ text: 'Homework', group: 'math', due: '2026-12-15' })
    // A word that names nothing stays, as an email address or a hashtag would.
    expect(parseCapture('Email ta@osu.edu about #3 @someday', groups, today)).toEqual({ text: 'Email ta@osu.edu about #3 @someday', group: null, due: null })
    // A beginning shared by two groups is not enough.
    const two = run([{ type: 'group-add', id: 'chem2', name: 'Chem lab' }], withGroups()).groups
    expect(parseCapture('x #chem', two, today).group).toBeNull()
  })

  it('takes the full-width ＃ and ＠ of a Chinese input method', () => {
    expect(parseCapture('作业 ＃chem ＠明天', groups, today)).toEqual({ text: '作业', group: 'chem', due: '2026-12-15' })
    // A word that names nothing stays as it was typed.
    expect(parseCapture('问 ＠someone', groups, today).text).toBe('问 ＠someone')
  })

  it('finds the #word being typed and the groups it may name', () => {
    expect(groupWordAt('Lab #ch', 7)).toEqual({ from: 4, to: 7, query: 'ch' })
    expect(groupWordAt('Lab #', 5)).toEqual({ from: 4, to: 5, query: '' })
    // The caret in the word: the word goes on to its end.
    expect(groupWordAt('Lab #chem now', 6)).toEqual({ from: 4, to: 9, query: 'c' })
    expect(groupWordAt('作业 ＃ma', 6)).toEqual({ from: 3, to: 6, query: 'ma' })
    expect(groupWordAt('Lab report', 10)).toBeNull()
    expect(groupWordAt('Lab #chem ', 10)).toBeNull()
    expect(groupWordAt('a#b', 3)).toBeNull()

    const more = run([{ type: 'group-add', id: 'lab', name: 'Physics lab' }], withGroups()).groups
    // Those that begin with it come first, then those that have it; never the inbox.
    expect(groupsMatching('', more).map((group) => group.id)).toEqual(['chem', 'math', 'lab'])
    expect(groupsMatching('ma', more).map((group) => group.id)).toEqual(['math'])
    expect(groupsMatching('lab', more).map((group) => group.id)).toEqual(['lab'])
    expect(groupsMatching('ics l', more).map((group) => group.id)).toEqual(['lab'])
    expect(groupsMatching('inbox', more)).toEqual([])
    // What is put in names the group again, spaces and all.
    const lab = more.find((group) => group.id === 'lab')!
    expect(groupWord(lab)).toBe('#Physicslab')
    expect(parseCapture(`x ${groupWord(lab)}`, more, today).group).toBe('lab')
  })

  it('counts days between dates', () => {
    expect(daysFrom(today, '2026-12-14')).toBe(0)
    expect(daysFrom(today, '2027-01-01')).toBe(18)
    expect(daysFrom(today, '2026-12-13')).toBe(-1)
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
})
