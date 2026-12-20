import { describe, expect, it } from 'vitest'
import { rankCommands, scoreText } from '../../src/shared/commandSearch'
import type { CommandEntry } from '../../src/shared/commandSearch'

function command(label: string, path: string[] = [], kind: CommandEntry['kind'] = 'command'): CommandEntry {
  return { id: [...path, label].join('/'), kind, label, path }
}

const ZH: CommandEntry[] = [
  command('打开文件夹…', ['文件']),
  command('转到文件…', ['文件']),
  command('算出结果', ['编辑']),
  command('化简', ['编辑', '符号计算']),
  command('展开', ['编辑', '符号计算']),
  command('设置…', ['文件']),
  command('显示文件', ['视图']),
  command('重做', ['编辑']),
  command('外观', ['设置'], 'setting'),
  command('画图', ['使用手册', '函数画图'], 'manual'),
  command('画图', ['编辑'])
]

const EN: CommandEntry[] = [
  command('Open Folder…', ['File']),
  command('Work Out Result', ['Edit']),
  command('Simplify', ['Edit', 'Symbolic Math']),
  command('Plot', ['Edit']),
  command('Bold', ['Markdown', 'Format']),
  command('Toggle Sidebar', ['View']),
  command('Show Outline', ['View'])
]

const labels = (ranked: ReturnType<typeof rankCommands>): string[] => ranked.map((item) => item.entry.label)

describe('rankCommands', () => {
  it('shows the same action once while either menu path can still find it', () => {
    const edit = { ...command('Plot Math', ['Edit']), shortcut: '⌥⌘P' }
    const math = { ...command('Plot Math', ['Markdown', 'Math']), shortcut: '⌥⌘P' }
    const items = [edit, math]
    expect(rankCommands(items, 'plot').map((match) => match.entry)).toEqual([edit])
    expect(rankCommands(items, '', [math.id, edit.id]).map((match) => match.entry)).toEqual([math])
    expect(rankCommands(items, 'markdown plot').map((match) => match.entry)).toEqual([math])
    expect(rankCommands(items, 'edit plot', [math.id]).map((match) => match.entry)).toEqual([edit])
    expect(rankCommands([...items, { ...math, shortcut: '⌘P' }, command('Plot Math')], 'plot')).toHaveLength(3)
  })

  it('finds Chinese names by the first letters of their pinyin', () => {
    expect(labels(rankCommands(ZH, 'scjg'))[0]).toBe('算出结果')
    expect(labels(rankCommands(ZH, 'sz'))[0]).toBe('设置…')
    expect(labels(rankCommands(ZH, 'dkwjj'))[0]).toBe('打开文件夹…')
  })

  it('finds Chinese names by whole syllables, and characters with two readings by either', () => {
    expect(labels(rankCommands(ZH, 'suanchu'))[0]).toBe('算出结果')
    expect(labels(rankCommands(ZH, 'cz'))).toContain('重做')
    expect(labels(rankCommands(ZH, 'zz'))).toContain('重做')
  })

  it('puts a name that starts with what is typed before one that only contains it', () => {
    const found = labels(rankCommands(ZH, '文件'))
    expect(found.indexOf('显示文件')).toBeGreaterThan(-1)
    expect(found.indexOf('打开文件夹…')).toBeGreaterThan(-1)
    // Every match of 文件 is inside the name here; the shorter, earlier one wins.
    expect(found[0]).toBe('显示文件')
  })

  it('matches the menus above, counting for less than the name', () => {
    const found = rankCommands(ZH, '符号 化简')
    expect(found[0].entry.label).toBe('化简')
    expect(labels(rankCommands(ZH, '符号'))).toEqual(['化简', '展开'])
  })

  it('puts commands before settings and the manual among equals', () => {
    const found = rankCommands(ZH, '画图')
    expect(found.map((item) => item.entry.kind)).toEqual(['command', 'manual'])
  })

  it('finds English names by letters in order from the starts of words', () => {
    expect(labels(rankCommands(EN, 'wor'))[0]).toBe('Work Out Result')
    expect(labels(rankCommands(EN, 'wkout'))[0]).toBe('Work Out Result')
    expect(labels(rankCommands(EN, 'tsb'))[0]).toBe('Toggle Sidebar')
    expect(labels(rankCommands(EN, 'outline'))[0]).toBe('Show Outline')
  })

  it('does not match syllables scattered over a name', () => {
    expect(rankCommands([command('核对推导')], 'hutu')).toEqual([])
    expect(labels(rankCommands([command('画图'), command('核对推导')], 'huatu'))).toEqual(['画图'])
  })

  it('needs every part to match', () => {
    expect(rankCommands(EN, 'bold nothing')).toEqual([])
    expect(rankCommands(ZH, 'xyzq')).toEqual([])
  })

  it('lists entries used lately first, and puts them first among equals', () => {
    const recent = ['编辑/符号计算/展开']
    expect(labels(rankCommands(ZH, '', recent))[0]).toBe('展开')
    // With nothing typed, only commands are listed after the recent ones.
    expect(labels(rankCommands(ZH, '', recent))).not.toContain('外观')
    const both = labels(rankCommands(ZH, '符号', recent))
    expect(both).toEqual(['展开', '化简'])
  })

  it('marks the places that matched', () => {
    const [first] = rankCommands(EN, 'out')
    expect(first.entry.label).toBe('Show Outline')
    expect(first.marks).toEqual([5, 6, 7])
    const [pinyin] = rankCommands(ZH, 'jg')
    expect(pinyin.entry.label).toBe('算出结果')
    expect(pinyin.marks).toEqual([2, 3])
  })
})

describe('scoreText', () => {
  it('ranks equal, start, word start, inside', () => {
    const scores = ['plot', 'plot math', 'show plot', 'replot'].map((text) => scoreText(text, 'plot')?.score ?? 0)
    expect([...scores].sort((a, b) => b - a)).toEqual(scores)
  })

  it('does not match scattered letters that do not start a word', () => {
    expect(scoreText('settings', 'tg')).toBeNull()
  })
})
