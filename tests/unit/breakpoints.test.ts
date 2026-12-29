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
