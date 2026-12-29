import { describe, expect, it } from 'vitest'
import { checkHolds, exerciseDone, exerciseGroups, filesRead, findExercises, nameMatches, parseCheck } from '../../src/shared/exercises'
import type { ExerciseFacts } from '../../src/shared/exercises'
import { shortcutOfAccelerator } from '../../src/shared/shortcuts'

const facts = (more: Partial<ExerciseFacts> = {}): ExerciseFacts => ({
  keys: [],
  commands: [],
  opened: [],
  events: [],
  file: () => null,
  files: [],
  setting: () => undefined,
  ...more
})

describe('reading checks', () => {
  it('reads each kind of check', () => {
    expect(parseCheck('has **bold**')).toEqual({ kind: 'has', text: '**bold**' })
    expect(parseCheck(' lacks  red ')).toEqual({ kind: 'lacks', text: 'red' })
    expect(parseCheck('re /^## A/m')?.kind).toBe('re')
    expect(parseCheck('key run in *.py')).toEqual({ kind: 'key', shortcut: 'run', file: '*.py' })
    expect(parseCheck('key bold')).toEqual({ kind: 'key', shortcut: 'bold', file: null })
    expect(parseCheck('did lang:insert:md.bold')).toEqual({ kind: 'did', command: 'lang:insert:md.bold', file: null })
    expect(parseCheck('opened 动量.md')).toEqual({ kind: 'opened', file: '动量.md' })
    expect(parseCheck('event mode:source')).toEqual({ kind: 'event', name: 'mode:source' })
    expect(parseCheck('file ../A new note.md')).toEqual({ kind: 'file', path: '../A new note.md', has: null, pattern: null })
    expect(parseCheck('file ../new.md has hello world')).toEqual({ kind: 'file', path: '../new.md', has: 'hello world', pattern: null })
    expect(parseCheck('setting noteLineNumbers = true')).toEqual({ kind: 'setting', key: 'noteLineNumbers', value: true })
  })

  it('leaves comments that are not checks alone, and throws on checks that cannot be read', () => {
    expect(parseCheck('just a note')).toBeNull()
    expect(() => parseCheck('has')).toThrow()
    expect(() => parseCheck('re /(/')).toThrow()
    expect(() => parseCheck('setting x = {')).toThrow()
    expect(() => parseCheck('step')).toThrow()
    expect(() => parseCheck('step y')).toThrow()
    expect(() => parseCheck('step y =')).toThrow()
    expect(() => parseCheck('step y < x')).toThrow()
    expect(() => parseCheck('step y = \\int_0^1 x\\,dx')).toThrow()
  })

  it('keeps no place between tests of a pattern', () => {
    const check = parseCheck('re /a/g')
    expect(check?.kind === 're' && check.pattern.flags).toBe('u')
  })
})

describe('finding exercises', () => {
  const note = [
    'Intro',
    '',
    '## Part',
    '',
    '> [!exercise] Bold it %%has **x**%% %%key bold%%',
    '> Make x bold.',
    '> > [!tip]- Hint',
    '> > Cmd+B',
    '',
    'x and y',
    '',
    '> [!exercise] Plain callout without checks',
    '> stays a callout',
    '',
    '> [!EXERCISE]+ Second %%re /^### /m%% %% a remark %%',
    'Not a quote any more',
    '### Made here',
    '',
    '## Next part',
    'outside',
    '```',
    '> [!exercise] In code %%has a%%',
    '```'
  ].join('\n')

  it('finds exercises with checks, and their titles without the checks', () => {
    const found = findExercises(note)
    expect(found.map((exercise) => exercise.title)).toEqual(['Bold it', 'Second'])
    expect(found[0].checks).toHaveLength(2)
    expect(found[0].comments).toHaveLength(2)
    // A comment that is not a check is neither hidden nor checked.
    expect(found[1].comments).toHaveLength(1)
  })

  it('separates optional work without making the marker a check or changing history titles', () => {
    const text = [
      '> [!exercise] Extra %%optional%% %%has hello%%',
      '',
      'hello',
      '> [!exercise] First %%has world%%',
      '> [!exercise] Just a callout %%optional%%',
      '> [!exercise] More %%key bold%% %% optional %%'
    ].join('\r\n')
    const list = findExercises(text)
    expect(list.map((item) => item.title)).toEqual(['Extra', 'First', 'More'])
    const [extra, first, more] = list
    expect(extra.comments).toHaveLength(2)
    expect(extra.checks).toHaveLength(1)
    expect(exerciseDone(extra, text, 'a.md', facts())).toBe(true)
    expect(exerciseDone(more, text, 'a.md', facts())).toBe(false)
    expect(exerciseGroups(list)).toEqual([
      { kind: 'basic', items: [first] },
      { kind: 'optional', items: [extra, more] }
    ])
    expect(exerciseGroups([extra])).toEqual([{ kind: 'optional', items: [extra] }])
    expect(exerciseGroups([first])).toEqual([{ kind: 'all', items: [first] }])
    expect(exerciseGroups([])).toEqual([])
  })

  it('checks the text after the callout up to the next exercise or heading of level one or two', () => {
    const [first, second] = findExercises(note)
    expect(note.slice(first.answerFrom, first.answerTo)).toContain('x and y')
    expect(note.slice(first.answerFrom, first.answerTo)).toContain('Plain callout')
    expect(note.slice(first.answerFrom, first.answerTo)).not.toContain('Second')
    const answer = note.slice(second.answerFrom, second.answerTo)
    expect(answer).toContain('### Made here')
    expect(answer).not.toContain('outside')
  })

  it('is done once every check holds', () => {
    const [first, second] = findExercises(note)
    expect(exerciseDone(first, note, 'a.md', facts())).toBe(false)
    const bolded = note.replace('x and y', '**x** and y')
    expect(exerciseDone(first, bolded, 'a.md', facts())).toBe(false)
    expect(exerciseDone(first, bolded, 'a.md', facts({ keys: [{ id: 'bold', file: 'a.md' }] }))).toBe(true)
    expect(exerciseDone(second, note, 'a.md', facts())).toBe(true)
  })

  it('reads a note with Windows line endings, as read from disk', () => {
    const windows = note.replace(/\n/g, '\r\n')
    const found = findExercises(windows)
    expect(found.map((exercise) => exercise.title)).toEqual(['Bold it', 'Second'])
    expect(found[0].checks).toHaveLength(2)
    expect(exerciseDone(found[1], windows, 'a.md', facts())).toBe(true)
  })

  it('leaves the checks out of the note that checks of the whole note read', () => {
    const text = '> [!exercise] Write it %%note-has ANSWER%% %%note-re /^ANSWER$/m%%\n> Write ANSWER on a line of its own.\n\n'
    const [exercise] = findExercises(text)
    expect(exerciseDone(exercise, text, 'a.md', facts())).toBe(false)
    expect(exerciseDone(exercise, `${text}ANSWER\n`, 'a.md', facts())).toBe(true)
  })

  it('never counts an exercise with a check that cannot be read as done', () => {
    const [exercise] = findExercises('> [!exercise] Broken %%re /(/%%\n\nanything')
    expect(exercise.broken).toEqual(['re /(/'])
    expect(exerciseDone(exercise, 'anything', 'a.md', facts())).toBe(false)
  })
})

describe('checks', () => {
  it('reads implicit products consistently in complex answers and in the given expression', () => {
    const check = parseCheck('step C = (z+0i)^2 + z')!
    const holds = (rhs: string) => checkHolds(check, '$C = (z+0i)^2 + z = ' + rhs + '$', '', 'n.md', facts())
    expect(holds('z(z+1)')).toBe(true)
    expect(holds('z\\cdot(z+1)')).toBe(true)
    expect(holds('z(z-1)')).toBe(false)
    expect(checkHolds(parseCheck('step y = x(t)')!, '$y = x = 2x-x$', '', 'n.md', facts())).toBe(false)
  })

  it.each(['mathbf', 'boldsymbol', 'bm', 'vec'])('keeps %s vectors in the equality and its continuation', (command) => {
    const a = '\\' + command + '{a}'
    const b = '\\' + command + '{b}'
    const start = 'y = ' + a + '^2' + b + '^2'
    const check = parseCheck('step ' + start)!
    const holds = (chain: string) => checkHolds(check, '$' + chain + '$', '', 'n.md', facts())
    expect(holds(start + ' = ' + b + '^2' + a + '^2')).toBe(true)
    expect(holds(start + ' = (' + a + '\\cdot' + b + ')^2')).toBe(false)
    expect(holds('y = a^2b^2 = (ab)^2')).toBe(false)
  })

  it('requires the right dimensions and allows valid unit conversions', () => {
    const start = 'd = 1\\mathrm{m}+1\\mathrm{m}'
    const check = parseCheck('step ' + start)!
    const holds = (rhs: string) => checkHolds(check, '$' + start + ' = ' + rhs + '$', '', 'n.md', facts())
    expect(holds('2\\mathrm{m}')).toBe(true)
    expect(holds('200\\mathrm{cm}')).toBe(true)
    expect(holds('2\\mathrm{s}')).toBe(false)
    expect(holds('1\\mathrm{s}+1\\mathrm{m}')).toBe(false)
    expect(holds('2\\mathrm{s} = 2\\mathrm{m}')).toBe(false)
  })

  it('allows unknown units while rejecting incompatible ones', () => {
    const start = 'd = x + 1\\mathrm{m} + 1\\mathrm{m}'
    const check = parseCheck('step ' + start)!
    const holds = (rhs: string) => checkHolds(check, '$' + start + ' = ' + rhs + '$', '', 'n.md', facts())
    expect(holds('x + 2\\mathrm{m}')).toBe(true)
    expect(holds('x + 2\\mathrm{s}')).toBe(false)
    const product = parseCheck('step d = x\\mathrm{m}')!
    expect(checkHolds(product, '$d = x\\mathrm{m} = x\\mathrm{s}$', '', 'n.md', facts())).toBe(false)
  })

  it('checks units jointly when neither factor has a known unit', () => {
    const holds = (start: string, answer: string) => checkHolds(parseCheck('step d = ' + start)!, '$d = ' + start + ' = ' + answer + '$', '', 'n.md', facts())
    expect(holds('xy\\mathrm{m}', 'xy\\mathrm{s}')).toBe(false)
    expect(holds('xy\\mathrm{m}', '100yx\\mathrm{cm}')).toBe(true)
    expect(holds('xy + 1\\mathrm{m} + 1\\mathrm{m}', 'yx + 2\\mathrm{m}')).toBe(true)
    expect(holds('xy + 1\\mathrm{m} + 1\\mathrm{m}', 'yx + 2\\mathrm{s}')).toBe(false)
    expect(holds('xy + 1\\mathrm{m}', 'xy + 1\\mathrm{m} + (yx - yx)\\mathrm{s}')).toBe(false)
    expect(holds('0', '1\\mathrm{m} - 1\\mathrm{m} = 1\\mathrm{s} - 1\\mathrm{s}')).toBe(false)
    expect(holds('0\\mathrm{m}', '0\\mathrm{s}')).toBe(false)
  })

  it('does not drop units raised to a symbolic power', () => {
    const start = 'd = (1\\mathrm{m})^x'
    const check = parseCheck('step ' + start)!
    expect(checkHolds(check, '$' + start + ' = (1\\mathrm{s})^x$', '', 'n.md', facts())).toBe(false)
    const simple = 'd = 2^x\\mathrm{m}'
    expect(checkHolds(parseCheck('step ' + simple)!, '$' + simple + ' = 100\\mathrm{cm} \\cdot 2^x$', '', 'n.md', facts())).toBe(true)
  })

  it.each([
    '(x+1)^2-x^2-2x',
    '(z+1)^2-z^2-2z+0i',
    '3((x+1)^2-x^2-2x)/3',
    '((x+1)^2-x^2-2x)^2',
    '\\sqrt{(x+1)^2-x^2-2x}'
  ])('allows cancellation in %s at large samples', (expression) => {
    const check = parseCheck('step y = ' + expression)!
    const holds = (rhs: string) => checkHolds(check, '$y = ' + expression + ' = ' + rhs + '$', '', 'n.md', facts())
    expect(holds('1')).toBe(true)
    expect(holds('1.00001')).toBe(false)
  })

  it('does not let a large constant swallow a small term', () => {
    const start = 'y = (x+10^{20})-10^{20}'
    const check = parseCheck('step ' + start)!
    const holds = (rhs: string) => checkHolds(check, '$' + start + ' = ' + rhs + '$', '', 'n.md', facts())
    expect(holds('0')).toBe(false)
    expect(holds('x')).toBe(true)
    expect(holds('x+1')).toBe(false)
    expect(holds('x+0.00000000001')).toBe(false)
    expect(holds('x+100000000000000000001-10^{20}')).toBe(false)
    const large = parseCheck('step y = 10^{20} + x')!
    expect(checkHolds(large, '$y = 10^{20} + x = x + 10^{20}$', '', 'n.md', facts())).toBe(true)
    expect(checkHolds(large, '$y = 10^{20} + x = 10^{20}$', '', 'n.md', facts())).toBe(false)
  })

  it.each(['x^{30}', 'x^{100}', '(z+i)^{30}'])('keeps %s within the exact arithmetic budget', (power) => {
    const start = 'y = ' + power + '+' + power
    const check = parseCheck('step ' + start)!
    const holds = (rhs: string) => checkHolds(check, '$' + start + ' = ' + rhs + '$', '', 'n.md', facts())
    expect(holds('2' + power)).toBe(true)
    expect(holds('3' + power)).toBe(false)
    expect(holds('2' + power + '+1')).toBe(false)
  })

  it('checks the conversion factors and dimensions of complex quantities', () => {
    const start = 'C = (2+i)\\mathrm{m}'
    const check = parseCheck('step ' + start)!
    const holds = (rhs: string) => checkHolds(check, '$' + start + ' = ' + rhs + '$', '', 'n.md', facts())
    expect(holds('2\\mathrm{m}+i\\mathrm{m}')).toBe(true)
    expect(holds('(200+100i)\\mathrm{cm}')).toBe(true)
    expect(holds('2\\mathrm{m}+i\\mathrm{s}')).toBe(false)
    expect(holds('(2+i)\\mathrm{cm}')).toBe(false)
  })

  it.each(['\\sqrt{x}', '\\ln x', '\\sqrt{x-10}', '\\ln(x-10)'])('checks %s where the starting expression is defined', (term) => {
    const start = 'y = ' + term + ' + ' + term
    const check = parseCheck('step ' + start)!
    const holds = (rhs: string) => checkHolds(check, '$' + start + ' = ' + rhs + '$', '', 'n.md', facts())
    expect(holds('2' + term)).toBe(true)
    expect(holds('3' + term)).toBe(false)
  })

  it('does not accept an answer that loses part of the original real domain', () => {
    const check = parseCheck('step y = x+x')!
    expect(checkHolds(check, '$y = x+x = 2(\\sqrt{x})^2$', '', 'n.md', facts())).toBe(false)
    expect(checkHolds(check, '$y = x+x = 2\\sqrt{x^2}$', '', 'n.md', facts())).toBe(false)
  })

  it.each([10, 1000, 100000])('samples both sides of a shift by %i even after finding valid points', (offset) => {
    const start = 'y = |x-' + offset + '|'
    const check = parseCheck('step ' + start)!
    expect(checkHolds(check, '$' + start + ' = ' + offset + '-x$', '', 'n.md', facts())).toBe(false)
    expect(checkHolds(check, '$' + start + ' = |' + offset + '-x|$', '', 'n.md', facts())).toBe(true)
  })

  it.each(['\\arg(z^2)', '\\operatorname{Arg}(z^2)', '\\Im(z)'])('recognizes complex math from %s alone', (expression) => {
    const start = 'C = ' + expression
    const check = parseCheck('step ' + start)!
    expect(checkHolds(check, '$' + start + ' = 0$', '', 'n.md', facts())).toBe(false)
    expect(checkHolds(check, '$' + start + ' = 0 + ' + expression + '$', '', 'n.md', facts())).toBe(true)
  })

  it.each(['x', 'z'])('samples all scales for %s inside complex functions', (symbol) => {
    const variable = symbol === 'z' ? '\\Re(z)' : 'x'
    const start = 'C = \\Re(|' + variable + '-1000|)'
    const check = parseCheck('step ' + start)!
    const holds = (rhs: string) => checkHolds(check, '$' + start + ' = ' + rhs + '$', '', 'n.md', facts())
    expect(holds('1000-' + variable)).toBe(false)
    expect(holds('|1000-' + variable + '|')).toBe(true)
  })

  it('keeps conjugates in both the given equality and the answer', () => {
    const holds = (start: string, answer: string) => checkHolds(parseCheck('step C = ' + start)!, '$C = ' + answer + '$', '', 'n.md', facts())
    expect(holds('z + 0i', 'z + 0i = \\overline{z}')).toBe(false)
    expect(holds('z\\overline{z}', 'zz = z^2')).toBe(false)
    expect(holds('z\\overline{z}', 'z\\bar{z} = |z|^2')).toBe(true)
    expect(holds('|z|^2', '|z|^2 = z\\overline{z}')).toBe(true)
  })

  it('keeps the complex domain even when only the given steps mention i', () => {
    const check = parseCheck('step C = (z+0i)^2')!
    const holds = (rhs: string) => checkHolds(check, '$C = (z+0i)^2 = ' + rhs + '$', '', 'n.md', facts())
    expect(holds('z^2 = z \\cdot z')).toBe(true)
    expect(holds('|z|^2')).toBe(false)
    expect(holds('z^2 = |z|^2')).toBe(false)
    const longer = parseCheck('step C = (z+0i)^2 = z^2')!
    expect(checkHolds(longer, '$C = (z+0i)^2 = z^2 = |z|^2$', '', 'n.md', facts())).toBe(false)
  })

  it.each([
    ['x - x', '0', '1'],
    ['b + c - c', 'b', 'c'],
    ['z + 2i - z', '2i', '3i']
  ])('verifies cancellation in %s even when a symbol disappears', (expression, correct, wrong) => {
    const check = parseCheck('step y = ' + expression)!
    const holds = (rhs: string) => checkHolds(check, '$y = ' + expression + ' = ' + rhs + '$', '', 'n.md', facts())
    expect(holds(correct)).toBe(true)
    expect(holds(wrong)).toBe(false)
  })

  it('requires a new, verified step after the given start of the chain', () => {
    const check = parseCheck('step y = (x+1)^2')!
    const holds = (answer: string) => checkHolds(check, answer, '', 'n.md', facts())
    expect(holds('$y = (x + 1)^{2} = (x+1)(x+1) = 1+2x+x^2$')).toBe(true)
    expect(holds('$$\ny = (x+1)^2 = \\boxed{x^2+1+2x}\n$$')).toBe(true)
    for (const answer of [
      '$y = (x+1)^2$',
      '$y = (x+1)^2 = (x + 1)^{2}$',
      '$y = (x-1)^2 = 1-2x+x^2$',
      '$y = (x+1)^2 := 1+2x+x^2$',
      '$y = (x+1)^2 = 1+2x+x^2 =$',
      '$y = (x+1)^2 = 1+2x+x^2+0.1$',
      '$y = (x+1)^2 = \\unknown{x}$',
      '$y = (x+1)^2 = z$',
      '$y = (x+1)^2 = 1+2x+x^2 = 0$',
      '$y = (x+1)^2 = 1+2x+x^2$%%nocheck%%'
    ]) expect(holds(answer), answer).toBe(false)
  })

  it('ignores how much white space there is', () => {
    expect(checkHolds({ kind: 'has', text: 'a  b' }, 'a\n b', '', 'n.md', facts())).toBe(true)
  })

  it('counts keys and commands with the file in front, if one is named', () => {
    const done = facts({ keys: [{ id: 'run', file: 'greet.py' }], commands: [{ id: 'format-code', file: 'messy.cpp' }] })
    expect(checkHolds({ kind: 'key', shortcut: 'run', file: '*.py' }, '', '', 'n.md', done)).toBe(true)
    expect(checkHolds({ kind: 'key', shortcut: 'run', file: '*.cpp' }, '', '', 'n.md', done)).toBe(false)
    expect(checkHolds({ kind: 'did', command: 'format-code', file: null }, '', '', 'n.md', done)).toBe(true)
  })

  it('finds files from the note, and waits for one not read yet', () => {
    const files = ['notes/a.md', 'notes/out/x.pdf', 'other/b.md']
    const read = facts({ files, file: (path) => (path === 'other/b.md' ? 'hello  world' : undefined) })
    expect(checkHolds({ kind: 'file', path: 'out/*.pdf', has: null, pattern: null }, '', '', 'notes/a.md', read)).toBe(true)
    expect(checkHolds({ kind: 'file', path: '../other/b.md', has: 'hello world', pattern: null }, '', '', 'notes/a.md', read)).toBe(true)
    expect(checkHolds({ kind: 'file', path: 'a.md', has: 'x', pattern: null }, '', '', 'notes/a.md', read)).toBeNull()
    expect(checkHolds({ kind: 'file', path: 'c.md', has: null, pattern: null }, '', '', 'notes/a.md', read)).toBe(false)
    const [exercise] = findExercises('> [!exercise] F %%file ../other/*.md has hello%%')
    expect(filesRead([exercise], 'notes/a.md', files)).toEqual(['other/b.md'])
  })

  it('compares settings as JSON', () => {
    const read = facts({ setting: (key) => (key === 'theme' ? 'dark' : undefined) })
    expect(checkHolds({ kind: 'setting', key: 'theme', value: 'dark' }, '', '', 'n.md', read)).toBe(true)
    expect(checkHolds({ kind: 'setting', key: 'theme', value: 'light' }, '', '', 'n.md', read)).toBe(false)
  })

  it('matches names with stars', () => {
    expect(nameMatches('*.py', 'greet.py')).toBe(true)
    expect(nameMatches('*.py', 'a/greet.py')).toBe(false)
    expect(nameMatches('Guide (1).md', 'Guide (1).md')).toBe(true)
  })
})

describe('shortcuts chosen in the menu by their keys', () => {
  it('are found by their accelerators', () => {
    expect(shortcutOfAccelerator('CmdOrCtrl+Shift+P', 'darwin')).toBe('command-palette')
    expect(shortcutOfAccelerator('Alt+CmdOrCtrl+3', 'linux')).toBe('heading')
    expect(shortcutOfAccelerator('Ctrl+CmdOrCtrl+2', 'darwin')).toBe('sidebar-panel')
    expect(shortcutOfAccelerator('Ctrl+Shift+2', 'win32')).toBe('sidebar-panel')
    expect(shortcutOfAccelerator('F5', 'linux')).toBe('run')
    expect(shortcutOfAccelerator('CmdOrCtrl+Q', 'linux')).toBeNull()
  })
})

describe('domains of equality exercises', () => {
  const grade = (note: string) => findExercises(note).map((ex) => exerciseDone(ex, note, 'work.md', facts()))
  const testStep = (start: string, end: string, given = '') =>
    '> [!exercise] Try %%step ' + start + '%%\n> Simplify.' +
    (given ? '\n>\n> > [!given]\n> > $' + given + '$' : '') + '\n\n$' + start + '=' + end + '$\n\n'

  it('probes excluded points in intermediate and final expressions, keeping the original domain', () => {
    const original = 'y=x+1'
    const quotient = '\\frac{x^2-1}{x-1}'
    expect(grade(testStep(original, quotient))).toEqual([false])
    expect(grade(testStep(original, '(x+1)x/x=x+1'))).toEqual([false])
    expect(grade(testStep(original, '(x+1)(x^2-4)/(x^2-4)'))).toEqual([false])
    expect(grade(testStep('y=' + quotient, 'x+1'))).toEqual([true])
    expect(grade(testStep('y=' + quotient, 'x+1=' + quotient + '+0'))).toEqual([true])
    expect(grade(testStep(original, quotient, 'x>1'))).toEqual([true])
    expect(grade(testStep(original, quotient, 'x\\neq 1'))).toEqual([true])
    expect(grade(testStep(original, quotient, 'x\\ne 0'))).toEqual([false])
    expect(grade(testStep(original, quotient, 'x\\geq 1'))).toEqual([false])
    expect(grade(testStep(original, quotient, 'x\\ge1'))).toEqual([false])
  })

  it('checks the one allowed value where two closed bounds meet', () => {
    const check = (answer: string, ...givens: string[]) =>
      grade(testStep('y=2x', answer, givens.join('$, $')))[0]
    expect(check('2', 'x\\ge 1', 'x\\le 1')).toBe(true)
    expect(check('2', 'x\\leq 1', 'x\\geq 1', 'x=1')).toBe(true)
    expect(check('2', 'x=1', 'x≥1', 'x≤1')).toBe(true)
    expect(check('2', '1≤x≤1')).toBe(true)
    expect(check('2', 'x\\in [1,1]')).toBe(true)
    expect(check('3', 'x\\ge 1', 'x\\le 1')).toBe(false)
    expect(check('2', 'x>1', 'x\\le 1')).toBe(false)
    expect(check('2', 'x\\ge 1', 'x<1')).toBe(false)
    expect(check('2', 'x\\ge 1', 'x\\le 1', 'x\\ne 1')).toBe(false)
    expect(check('2', 'x\\ge 1', 'x\\le 1', 'x=2')).toBe(false)
    expect(check('2', 'x\\ge 2', 'x\\le 1')).toBe(false)
    expect(check('2', 'x=2', 'x=1')).toBe(false)
  })

  it('uses bounds and exact numbers from the prompt without taking assumptions from other answers', () => {
    const start = 'y=\\sqrt{x^2}'
    expect(grade(testStep(start, 'x', 'x>0') + testStep(start, 'x'))).toEqual([true, false])
    expect(grade(testStep(start, 'x', 'x<0'))).toEqual([false])
    expect(grade(testStep('y=|x-10|', 'x-10', 'x>10'))).toEqual([true])
    expect(grade(testStep('y=2a', '6', 'a=3'))).toEqual([true])
    expect(grade(testStep('y=2a', '6', 'a=4'))).toEqual([false])
    expect(grade(testStep('y=2a', '6').replace('Simplify.', 'Assume $a=3$.'))).toEqual([false])
    expect(grade(testStep('y=2a', '6').replace('Simplify.', 'Simplify.\n\n> [!given]\n> $a=3$'))).toEqual([false])
  })

  it('shares explicit givens above the first prompt of a group, excluding code and comments', () => {
    const first = '> [!given]\n> $a=3$\n\n## First\n> [!given]\n> $b=4$\n\n'
    const answer = testStep('y=2a', '6') + testStep('y=2b', '8')
    expect(grade(first + answer + '## Second\n' + answer)).toEqual([true, true, true, false])
    expect(grade('> [!given]\n> `$a=3$` %%$b=4$%%\n\n' + answer)).toEqual([false, false])
  })
})
