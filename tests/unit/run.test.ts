import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { ensureSyntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { describe, expect, it, vi } from 'vitest'
import {
  findLocations,
  runLanguageOfFence,
  runLanguageOfFile,
  runSteps,
  showCommand,
  splitArguments
} from '../../src/shared/run'

vi.mock('../../src/renderer/src/i18n', () => ({ t: (key: string) => key }))
const { codeBlockAt, codeBlocksIn, codeBlockStartingAt, continuationPrefix, markedRunBlock, markRunBlock, runBlockMark } = await import(
  '../../src/renderer/src/editor/codeRun'
)
const { missingDefinition, pathRewriter } = await import('../../src/main/runner')

it('distinguishes missing linker definitions from syntax and header errors', () => {
  for (const message of [
    "main.cpp: undefined reference to `twice(int)'",
    'Undefined symbols for architecture arm64:',
    'ld.lld: error: undefined symbol: twice(int)',
    'main.obj : error LNK2019: unresolved external symbol _twice',
    '对 twice 的未定义的引用'
  ]) expect(missingDefinition(message)).toBe(true)
  expect(missingDefinition('error: undeclared identifier')).toBe(false)
  expect(missingDefinition('fatal error: score.h: No such file or directory')).toBe(false)
})

describe('what can run', () => {
  it('knows Python and C++ files and fences', () => {
    expect(runLanguageOfFile('a/b.py')).toBe('python')
    expect(runLanguageOfFile('x.CPP')).toBe('cpp')
    expect(runLanguageOfFile('x.cc')).toBe('cpp')
    expect(runLanguageOfFile('x.h')).toBeNull()
    expect(runLanguageOfFile('.py')).toBeNull()
    expect(runLanguageOfFence('python')).toBe('python')
    expect(runLanguageOfFence(' py title="x"')).toBe('python')
    expect(runLanguageOfFence('c++')).toBe('cpp')
    expect(runLanguageOfFence('cpp{.numberLines}')).toBe('cpp')
    expect(runLanguageOfFence('js')).toBeNull()
  })

  it('knows C files and fences apart from C++', () => {
    expect(runLanguageOfFile('hw/a.c')).toBe('c')
    expect(runLanguageOfFile('A.C')).toBe('c')
    expect(runLanguageOfFence('c')).toBe('c')
    expect(runLanguageOfFence('C {.numberLines}')).toBe('c')
    expect(runLanguageOfFence('csharp')).toBeNull()
    expect(runLanguageOfFence('')).toBeNull()
  })
})

describe('commands', () => {
  it('splits options as a shell would', () => {
    expect(splitArguments('-std=c++17  -O2 -Wall')).toEqual(['-std=c++17', '-O2', '-Wall'])
    expect(splitArguments(`-I "my dir" -D'NAME=a b' ""`)).toEqual(['-I', 'my dir', '-DNAME=a b', ''])
    expect(splitArguments('   ')).toEqual([])
  })

  it('compiles C++ and then runs the program', () => {
    const steps = runSteps({
      language: 'cpp',
      action: 'run',
      tool: 'g++',
      file: 'a.cpp',
      shownName: 'a.cpp',
      binary: '/tmp/x/program',
      cppFlags: '-std=c++20 -O2'
    })
    expect(steps).toEqual([
      { command: 'g++', args: ['-std=c++20', '-O2', 'a.cpp', '-o', '/tmp/x/program'] },
      { command: '/tmp/x/program', args: [] }
    ])
    const check = runSteps({
      language: 'cpp',
      action: 'check',
      tool: 'g++',
      file: 'a.cpp',
      shownName: 'a.cpp',
      binary: '',
      cppFlags: ''
    })
    expect(check).toEqual([{ command: 'g++', args: ['-fsyntax-only', 'a.cpp'] }])
    const block = runSteps({
      language: 'cpp',
      action: 'check',
      tool: 'g++',
      file: '/tmp/x/block.cpp',
      shownName: 'block.cpp',
      binary: '',
      cppFlags: '-O2',
      includeDir: '/notes'
    })
    expect(block[0].args).toEqual(['-O2', '-iquote', '/notes', '-fsyntax-only', '/tmp/x/block.cpp'])
  })

  it('compiles C with its own options and the math library', () => {
    const steps = runSteps({
      language: 'c',
      action: 'run',
      tool: 'gcc',
      file: 'a.c',
      shownName: 'a.c',
      binary: '/tmp/x/program',
      cppFlags: '-std=c++20',
      cFlags: '-std=c17 -O2'
    })
    expect(steps).toEqual([
      { command: 'gcc', args: ['-std=c17', '-O2', 'a.c', '-o', '/tmp/x/program', '-lm'] },
      { command: '/tmp/x/program', args: [] }
    ])
    const check = runSteps({
      language: 'c',
      action: 'check',
      tool: 'gcc',
      file: '/tmp/x/block.c',
      shownName: 'block.c',
      binary: '',
      cppFlags: '-std=c++20',
      cFlags: '-Wall',
      includeDir: '/notes'
    })
    expect(check).toEqual([
      { command: 'gcc', args: ['-Wall', '-iquote', '/notes', '-fsyntax-only', '/tmp/x/block.c'] }
    ])
  })

  it('compiles a .C file as C, and leaves out -lm for a compiler that has no math library', () => {
    const [compile] = runSteps({
      language: 'c',
      action: 'run',
      tool: 'clang',
      file: 'MAIN.C',
      shownName: 'MAIN.C',
      binary: 'program.exe',
      cppFlags: '',
      cFlags: '',
      mathLibrary: false
    })
    expect(compile).toEqual({ command: 'clang', args: ['-x', 'c', 'MAIN.C', '-o', 'program.exe'] })
  })

  it('runs Python unbuffered, and checks it without running it', () => {
    const base = { language: 'python', tool: 'python3', file: 'a.py', shownName: 'hw/a.py', binary: '', cppFlags: '' } as const
    expect(runSteps({ ...base, action: 'run' })).toEqual([{ command: 'python3', args: ['-u', 'a.py'] }])
    const [check] = runSteps({ ...base, action: 'check' })
    expect(check.args[0]).toBe('-c')
    expect(check.args.slice(2)).toEqual(['a.py', 'hw/a.py'])
    expect(showCommand(check)).toBe('python3 -c … a.py hw/a.py')
    expect(showCommand({ command: 'g++', args: ['my file.cpp', "it's"] })).toBe(
      `g++ 'my file.cpp' 'it'\\''s'`
    )
  })
})

describe('places named in output', () => {
  it('finds Python tracebacks', () => {
    const text = 'Traceback (most recent call last):\n  File "hw/a.py", line 3, in <module>\n'
    expect(findLocations(text)).toEqual([
      { from: 37, to: 59, file: 'hw/a.py', line: 3 }
    ])
    expect(text.slice(37, 59)).toBe('File "hw/a.py", line 3')
  })

  it('finds compiler messages, with and without a column', () => {
    const text = 'a.cpp: In function main:\na.cpp:3:5: error: x was not declared\nb.h:10: warning: odd\n'
    const found = findLocations(text)
    expect(found.map(({ file, line, column }) => [file, line, column])).toEqual([
      ['a.cpp', 3, 5],
      ['b.h', 10, undefined]
    ])
    expect(text.slice(found[0].from, found[0].to)).toBe('a.cpp:3:5')
  })
})

describe('output paths', () => {
  it('names files from the workspace and drops colors and the temporary folder', () => {
    const rewrite = pathRewriter('/home/me/work', '/tmp/stemma-run-1')
    expect(rewrite('File "/home/me/work/hw/a.py", line 1')).toBe('File "hw/a.py", line 1')
    expect(rewrite('/tmp/stemma-run-1/block.cpp:2:1: \u001b[31merror\u001b[0m')).toBe('block.cpp:2:1: error')
  })

  it('takes a folder written with either slash, as programs on Windows do', () => {
    const rewrite = pathRewriter('C:\\Users\\me\\work', 'C:\\Temp\\stemma-run-1')
    expect(rewrite('File "C:\\Users\\me\\work\\hw\\a.py", line 1')).toBe('File "hw\\a.py", line 1')
    expect(rewrite('C:/Temp/stemma-run-1/block.cpp:2:1: error')).toBe('block.cpp:2:1: error')
  })

  it('also knows the folders by their real path, where a link leads to them', () => {
    const rewrite = pathRewriter(
      ['/var/folders/x/work', '/private/var/folders/x/work'],
      ['/var/folders/x/T/stemma-run-1', '/private/var/folders/x/T/stemma-run-1']
    )
    expect(rewrite('File "/private/var/folders/x/work/code/a.py", line 3')).toBe('File "code/a.py", line 3')
    expect(rewrite('File "/var/folders/x/work/a.py"')).toBe('File "a.py"')
    expect(rewrite('/private/var/folders/x/T/stemma-run-1/block.py')).toBe('block.py')
  })
})

describe('code blocks of a note', () => {
  const state = (doc: string) => {
    const initial = EditorState.create({ doc, extensions: [markdown({ base: markdownLanguage }), runBlockMark] })
    // Without a view, finish the parse and publish its tree before looking up fences.
    ensureSyntaxTree(initial, initial.doc.length, 5000)
    return initial.update({}).state
  }

  it('finds blocks, their language and their code', () => {
    const doc = 'Text\n\n```python\nx = 1\n\nprint(x)\n```\n\n```\nplain\n```\n'
    const blocks = codeBlocksIn(state(doc))
    expect(blocks.map((block) => [block.fenceLine, block.codeLine, block.language, block.code])).toEqual([
      [3, 4, 'python', 'x = 1\n\nprint(x)\n'],
      [9, 10, null, 'plain\n']
    ])
  })

  it('takes away the quote marks and the indentation of a block in a quote or list', () => {
    const quoted = state('> [!example]\n> ```cpp\n> int a;\n>\n>   int b;\n> ```\n')
    expect(codeBlocksIn(quoted)[0].code).toBe('int a;\n\n  int b;\n')
    const listed = state('- item\n\n  ```py\n  if x:\n      y()\n  ```\n')
    expect(codeBlocksIn(listed)[0].code).toBe('if x:\n    y()\n')
    // A block that starts on the line of its list marker.
    const marked = state('- ```py\n  if x:\n      y()\n  ```\n')
    expect(codeBlocksIn(marked)[0].code).toBe('if x:\n    y()\n')
    const quotedList = state('> 1. ```py\n>    print(1)\n>    ```\n')
    expect(codeBlocksIn(quotedList)[0].code).toBe('print(1)\n')
    // A quote inside a list item: the code keeps its own indentation.
    const listedQuote = state('- > ```py\n  > def f():\n  >     return 1\n  > ```\n')
    expect(codeBlocksIn(listedQuote)[0].code).toBe('def f():\n    return 1\n')
    const nested = state('- - ```py\n    x = 1\n    ```\n')
    expect(codeBlocksIn(nested)[0].code).toBe('x = 1\n')
  })

  it('goes on after a fence with quote marks kept and list markers turned into spaces', () => {
    expect(continuationPrefix('- > ')).toBe('  > ')
    expect(continuationPrefix('> 1. ')).toBe('>    ')
    expect(continuationPrefix('- - ')).toBe('    ')
    expect(continuationPrefix('> > ')).toBe('> > ')
    expect(continuationPrefix('  ')).toBe('  ')
  })

  it('finds the block at the cursor or by its first line of code', () => {
    const doc = state('a\n```py\nprint(1)\n```\nb\n')
    expect(codeBlockAt(doc, doc.doc.line(3).from)?.code).toBe('print(1)\n')
    expect(codeBlockAt(doc, doc.doc.line(5).from)).toBeNull()
    expect(codeBlockStartingAt(doc, 3)?.fenceLine).toBe(2)
    expect(codeBlockStartingAt(doc, 4)).toBeNull()
  })

  it('runs an unclosed block to the end of the note', () => {
    expect(codeBlocksIn(state('```py\nprint(1)\nprint(2)'))[0].code).toBe('print(1)\nprint(2)\n')
  })

  const tracked = (text: string) => {
    const initial = state(text)
    const { from, close } = codeBlocksIn(initial)[0]
    const key = Symbol()
    return { key, doc: initial.update({ effects: markRunBlock.of({ key, from, close }) }).state }
  }

  it('tracks the same block when a different one takes its line, and reads edits inside it', () => {
    const { doc, key } = tracked('> ~~~python\n> print(1)\n> ~~~\n')
    const line = doc.doc.line(2)
    const moved = doc.update({ changes: [
      { from: 0, insert: '```py\nprint(99)\n```\n\n' },
      { from: line.from, to: line.to, insert: '> print(2)\n> print(3)' }
    ] }).state
    expect(markedRunBlock(moved, key)).toMatchObject({ codeLine: 6, code: 'print(2)\nprint(3)\n' })
    expect(markedRunBlock(moved, Symbol())).toBeNull()
    expect(markedRunBlock(moved.update({ changes: { from: 0, to: moved.doc.line(5).from } }).state, key)?.codeLine).toBe(2)
  })

  it('forgets a deleted or replaced block, even if the next block looks identical', () => {
    const text = '```cpp\nint a;\n```\n'
    const { doc, key } = tracked(text + text)
    for (const insert of ['', text]) {
      const replaced = doc.update({ changes: { from: 0, to: text.length, insert } }).state
      expect(markedRunBlock(replaced, key)).toBeNull()
    }
  })

  it('rejects a merged or split block when the original opening fence survives', () => {
    const { doc, key } = tracked('```c\nint a;\n```\n\n```c\nint b;\n```')
    const merged = doc.update({ changes: { from: doc.doc.line(3).from, to: doc.doc.line(6).from } }).state
    const split = doc.update({ changes: { from: doc.doc.line(2).from, insert: '```\n\n```c\n' } }).state
    expect(markedRunBlock(merged, key)).toBeNull()
    expect(markedRunBlock(split, key)).toBeNull()
  })
})
