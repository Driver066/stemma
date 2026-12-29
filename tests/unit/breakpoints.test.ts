import { ChangeSet, Text } from '@codemirror/state'
import { expect, it } from 'vitest'
import { Breakpoints, debuggable, remapLines } from '../../src/renderer/src/run/breakpoints'

it('separates source files and folders, clears marks on deletion and follows moves', () => {
  const marks = new Breakpoints()
  marks.setRoot('/work')
  marks.toggle('a/Test.java', 9)
  marks.toggle('a/Test.java', 3)
  marks.toggle('b/Test.java', 2)
  marks.relocate('a', 'c')
  expect(marks.lines('a/Test.java')).toEqual([])
  expect(marks.lines('c/Test.java')).toEqual([3, 9])
  marks.toggle('c/Test.java', 3)
  marks.relocate('c/Test.java', 'c/Answer.java')
  expect(marks.lines('c/Answer.java')).toEqual([9])
  marks.relocate('c')
  expect(marks.lines('c/Answer.java')).toEqual([])
  expect(marks.lines('b/Test.java')).toEqual([2])
  marks.setRoot('/other')
  expect(marks.lines('b/Test.java')).toEqual([])
  expect(debuggable('script.jsh')).toBe(false)
  expect(debuggable('a.cpp')).toBe(true)
})

it('follows edits above the line and drops a completely deleted line', () => {
  const doc = Text.of(['one', 'two', 'three'])
  const remap = (from: number, to: number, insert: string) => {
    const changes = ChangeSet.of({ from, to, insert }, doc.length)
    return remapLines([2, 3], changes, doc, changes.apply(doc))
  }
  expect(remap(4, 4, 'above\n')).toEqual([3, 4])
  expect(remap(4, 8, '')).toEqual([2])
  expect(remap(7, doc.length, '')).toEqual([2])
  expect(remap(4, 7, 'changed')).toEqual([2, 3])
  expect(remap(0, doc.length, ' one\n\n  two\n  three')).toEqual([3, 4])
})

function memory() {
  const data = new Map<string, string>()
  return {
    data,
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() { return data.size },
    getItem: (key: string) => data.get(key) ?? null,
    setItem(key: string, value: string) { data.set(key, value) },
    removeItem(key: string) { data.delete(key) }
  }
}

it('restores each project separately and moves closed files with their folder', () => {
  const db = memory()
  const one = new Breakpoints(() => db)
  one.setRoot('/lab')
  one.update('src/Calc.java', [5, 2])
  one.setRoot('/lab2')
  one.toggle('src/Calc.java', 9)
  const two = new Breakpoints(() => db)
  two.setRoot('/lab')
  expect(two.lines('src/Calc.java')).toEqual([2, 5])
  two.relocate('src', 'test')
  one.setRoot('/lab')
  expect(one.lines('src/Calc.java')).toEqual([])
  expect(one.lines('test/Calc.java')).toEqual([2, 5])
  one.relocate('test')
  two.refresh(null)
  expect(two.lines('test/Calc.java')).toEqual([])
  two.setRoot('/lab2')
  expect(two.lines('src/Calc.java')).toEqual([9])
})

it('accepts changes from another window, ignoring malformed or unrelated records', () => {
  const db = memory()
  const one = new Breakpoints(() => db)
  const two = new Breakpoints(() => db)
  one.setRoot('/lab')
  two.setRoot('/lab')
  one.toggle('main.cpp', 7)
  const [key] = db.data.keys()
  two.toggle('a.py', 4)
  two.refresh(key)
  expect(two.lines('main.cpp')).toEqual([7])
  db.setItem(key, '{')
  two.refresh(key)
  expect(two.lines('main.cpp')).toEqual([])
  db.setItem(key, '[0, "not a number"]')
  two.refresh(null)
  expect(two.lines('main.cpp')).toEqual([])
  expect(two.lines('a.py')).toEqual([4])
  db.data.clear()
  two.refresh(null)
  expect(two.lines('a.py')).toEqual([])
})

it('keeps session marks available and warns once if storage is unavailable', () => {
  const marks = new Breakpoints(() => { throw new Error('unavailable') })
  let warned = 0
  marks.storageFailed.subscribe(() => warned++)
  marks.setRoot('/lab')
  marks.toggle('main.py', 5)
  expect(marks.lines('main.py')).toEqual([5])
  expect(warned).toBe(1)
})
