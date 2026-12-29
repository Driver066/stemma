import { describe, expect, it } from 'vitest'
import { formatEntry } from '../../src/shared/formatting'
import { createTranslator } from '../../src/shared/i18n'
import { compilerStandard, isNotebookAction, languageMenu, MENU_LANGUAGES, runLabels, withCompilerStandard } from '../../src/shared/languageMenu'
import type { MenuInput, MenuSpec } from '../../src/shared/languageMenu'
import { DEFAULT_SETTINGS } from '../../src/shared/settings'

function input(change: Partial<MenuInput> = {}): MenuInput {
  return {
    context: { language: 'python', mode: null },
    settings: DEFAULT_SETTINGS,
    t: createTranslator('zh-CN'),
    locale: 'zh-CN',
    platform: 'darwin',
    pythons: [],
    ...change
  }
}

function items(specs: MenuSpec[]): Extract<MenuSpec, { kind: 'item' }>[] {
  return specs.flatMap((spec) => (spec.kind === 'item' ? [spec] : spec.kind === 'submenu' ? items(spec.items) : []))
}

describe('language menus', () => {
  it('only offers Java source actions for compiled files', () => {
    const commands = (jshellScript: boolean) => items(languageMenu(input({
      context: { language: 'java', mode: null, jshellScript }
    }))?.items ?? []).map(({ command }) => command)
    for (const command of ['lang:debug-line', 'check', 'format-code']) {
      expect(commands(false)).toContain(command)
      expect(commands(true)).not.toContain(command)
    }
    expect(commands(true)).toContain('run')
  })

  it('has none for plain text', () => {
    expect(languageMenu(input({ context: { language: null, mode: null } }))).toBeNull()
  })

  it('is named after the language, and every item that inserts names an aid', () => {
    for (const language of MENU_LANGUAGES) {
      const menu = languageMenu(input({ context: { language, mode: 'live' } }))
      expect(menu?.label).toBe({ python: 'Python', c: 'C', cpp: 'C++', java: 'Java', markdown: 'Markdown', latex: 'LaTeX', notebook: 'Jupyter' }[language])
      for (const item of items(menu?.items ?? [])) {
        if (item.command.startsWith('lang:insert:')) {
          expect(formatEntry(item.command.slice('lang:insert:'.length)), item.command).toBeDefined()
        }
      }
    }
  })

  it('lists the Pythons found and marks the one in the settings', () => {
    const pythons = [
      { path: '/opt/miniconda3/bin/python', label: 'Python 3.12.4 · conda: base' },
      { path: '/opt/miniconda3/envs/phys/bin/python', label: 'Python 3.11.9 · conda: phys' }
    ]
    const menu = languageMenu(
      input({ pythons, settings: { ...DEFAULT_SETTINGS, pythonPath: '/opt/miniconda3/envs/phys/bin/python' } })
    )
    const checked = items(menu?.items ?? []).filter((item) => item.type === 'radio' && item.checked)
    expect(checked.map((item) => item.label)).toEqual(['Python 3.11.9 · conda: phys'])
  })

  it('says that it is still looking for Pythons', () => {
    const menu = languageMenu(input({ pythons: null }))
    expect(items(menu?.items ?? []).some((item) => item.label === '正在查找 Python…' && item.enabled === false)).toBe(true)
  })

  it('marks the editing mode of the note and the C++ standard', () => {
    const note = languageMenu(input({ context: { language: 'markdown', mode: 'source' } }))
    expect(items(note?.items ?? []).find((item) => item.command === 'lang:mode:source')?.checked).toBe(true)
    const cpp = languageMenu(input({ context: { language: 'cpp', mode: null } }))
    expect(items(cpp?.items ?? []).find((item) => item.command === 'lang:std:c++17')?.checked).toBe(true)
  })

  it('keeps C standards, snippets and documentation separate from C++', () => {
    const settings = { ...DEFAULT_SETTINGS, cFlags: '-Wall -std=c11', cppFlags: '-std=c++20' }
    const c = items(languageMenu(input({ context: { language: 'c', mode: null }, settings }))!.items)
    const cpp = items(languageMenu(input({ context: { language: 'cpp', mode: null }, settings }))!.items)
    expect(c.filter((entry) => entry.type === 'radio').map((entry) => entry.label)).toEqual(['C99', 'C11', 'C17', 'C23'])
    expect(c.find((entry) => entry.checked)?.command).toBe('lang:std:c11')
    expect(cpp.find((entry) => entry.checked)?.command).toBe('lang:std:c++20')
    expect(c.find((entry) => entry.command === 'docs-open')?.label).toBe('C 参考')
    expect(cpp.find((entry) => entry.command === 'docs-open')?.label).toBe('C++ 参考')
    const commands = c.map((entry) => entry.command)
    expect(commands).toEqual(expect.arrayContaining([
      'lang:insert:c.program', 'lang:insert:c.readInt', 'lang:insert:c.printInt', 'lang:insert:c.arrayPointer',
      'lang:open-url:https://en.cppreference.com/w/c/header', 'lang:open-url:https://en.cppreference.com/w/c/io'
    ]))
    expect(c.some((entry) => entry.command.includes('/w/cpp/') || entry.label.includes('C++'))).toBe(false)
    expect(cpp.some((entry) => entry.command.startsWith('lang:insert:c.'))).toBe(false)
    expect(runLabels('c')).toEqual(runLabels('cpp'))
  })

  it.each(['c', 'cpp'] as const)('offers a debug build rather than sanitizers on Windows for %s', (language) => {
    const choices = (platform: string) => items(languageMenu(input({ context: { language, mode: null }, platform }))!.items)
    const windows = choices('win32')
    expect(windows.find((entry) => entry.command === 'lang:run-debug')?.label).toContain('-g -O0')
    expect(windows.some((entry) => entry.command === 'lang:run-sanitize' || entry.label.includes('Sanitizer'))).toBe(false)
    expect(choices('linux').find((entry) => entry.command === 'lang:run-sanitize')?.label).toContain('Sanitizer')
  })

  it('offers mode changes and exports without editing commands while reading', () => {
    for (const mode of ['read', 'read-source-highlight', 'read-source'] as const) {
      const menu = languageMenu(input({ context: { language: 'markdown', mode } }))
      const choices = items(menu?.items ?? [])
      expect(choices.find((item) => item.checked)?.command).toBe(`lang:mode:${mode}`)
      expect(choices.map((item) => item.command)).toEqual(expect.arrayContaining(['lang:mode:live', 'export-pdf', 'export-word']))
      expect(choices.some((item) => item.command.startsWith('lang:insert:'))).toBe(false)
    }
  })

  it('gathers the math of a note in one place, with the keys the Edit menu answers', () => {
    const menu = languageMenu(input({ context: { language: 'markdown', mode: 'live' } }))
    const math = menu?.items.find((spec) => spec.kind === 'submenu' && spec.label === '公式')
    const commands = items(math?.kind === 'submenu' ? math.items : []).map((item) => item.command)
    expect(commands).toEqual(expect.arrayContaining(['lang:insert:math.frac', 'evaluate-math', 'toggle-sigfigs', 'symbolic-simplify', 'plot-math', 'formulas']))
    const evaluate = items(menu?.items ?? []).find((item) => item.command === 'evaluate-math')
    expect(evaluate).toMatchObject({ label: '算出结果', accelerator: 'Shift+CmdOrCtrl+E', shownOnly: true })
  })

  it('names the keys of bold and italic, which the editor answers', () => {
    const mac = languageMenu(input({ context: { language: 'markdown', mode: 'live' } }))
    expect(items(mac?.items ?? []).find((item) => item.command === 'lang:insert:md.bold')?.label).toMatch(/\(⌘B\)$/)
    const windows = languageMenu(input({ context: { language: 'latex', mode: null }, platform: 'win32' }))
    expect(items(windows?.items ?? []).find((item) => item.command === 'lang:insert:tex.italic')).toMatchObject({
      accelerator: 'CmdOrCtrl+I',
      shownOnly: true
    })
  })

  it('names F5 and F6 as the language does', () => {
    const t = createTranslator('zh-CN')
    expect(t(runLabels('cpp').run)).toBe('编译并运行')
    expect(t(runLabels('python').check)).toBe('检查语法')
    expect(t(runLabels('markdown').run)).toBe('运行这个代码块')
    expect(t(runLabels(null).run)).toBe('运行代码')
  })

  it('gathers what a notebook does in the Jupyter menu, with the keys of its command mode', () => {
    const menu = languageMenu(input({ context: { language: 'notebook', mode: null } }))
    const all = items(menu?.items ?? [])
    const commands = all.map((item) => item.command)
    expect(commands).toEqual(
      expect.arrayContaining([
        'lang:nb:run-all',
        'lang:nb:run-to-here',
        'lang:nb:run-below',
        'lang:nb:restart-clear',
        'lang:nb:restart-run-all',
        'lang:nb:split',
        'lang:nb:merge-below',
        'lang:nb:clear-all',
        'lang:nb:export-python',
        'docs-lookup'
      ])
    )
    for (const command of commands.filter((each) => each.startsWith('lang:nb:'))) {
      expect(isNotebookAction(command.slice('lang:nb:'.length)), command).toBe(true)
    }
    // Single letters are only named: a menu that took them would take them from typing.
    expect(all.find((item) => item.command === 'lang:nb:insert-code-above')).toMatchObject({ label: '在上方插入代码单元格  (A)' })
    expect(all.find((item) => item.command === 'lang:nb:insert-code-above')?.accelerator).toBeUndefined()
    expect(all.find((item) => item.command === 'lang:nb:run-next')?.label).toMatch(/\(⇧↩\)$/)
    expect(all.find((item) => item.command === 'lang:nb:run')).toMatchObject({ accelerator: 'F5', shownOnly: true })
    const windows = languageMenu(input({ context: { language: 'notebook', mode: null }, platform: 'win32' }))
    expect(items(windows?.items ?? []).find((item) => item.command === 'lang:nb:split')).toMatchObject({ accelerator: 'Ctrl+Shift+-', shownOnly: true })
    expect(createTranslator('zh-CN')(runLabels('notebook').run)).toBe('运行单元格')
  })

  it('keeps Jupyter commands but switches documentation with the notebook kernel', () => {
    const menu = languageMenu(input({ context: { language: 'notebook', mode: null, javaNotebook: true } }))
    const commands = items(menu?.items ?? []).map((entry) => entry.command)
    expect(commands).toEqual(expect.arrayContaining(['lang:nb:run-all', 'docs-lookup', 'docs-open']))
    expect(commands.join(' ')).not.toMatch(/docs\.python|numpy\.org/)
  })

  it('only shows keys that the editor answers itself', () => {
    const menu = languageMenu(input())
    const run = items(menu?.items ?? []).find((item) => item.command === 'run')
    expect(run).toMatchObject({ accelerator: 'F5', shownOnly: true })
  })
})

describe('C and C++ standards', () => {
  it('reads and replaces the standard in the options', () => {
    expect(compilerStandard('-std=c++17 -O2 -Wall')).toBe('c++17')
    expect(withCompilerStandard('-std=c++17 -O2 -Wall', 'c++20')).toBe('-std=c++20 -O2 -Wall')
    expect(withCompilerStandard('-O2', 'c++23')).toBe('-std=c++23 -O2')
    expect(compilerStandard('-O2')).toBeNull()
    expect(compilerStandard('-std=c99 -std=c17')).toBe('c17')
    expect(withCompilerStandard('-I"my headers" -std=gnu11 -Wall', 'c17')).toBe('-I"my headers" -std=c17 -Wall')
  })
})
