import { describe, expect, it } from 'vitest'
import { formatEntry } from '../../src/shared/formatting'
import { createTranslator } from '../../src/shared/i18n'
import { parseCodeContext, type CodeContext } from '../../src/shared/codeMenu'
import { notebookMenuLanguage, parseNotebook } from '../../src/shared/notebook'
import { compilerStandard, isNotebookAction, languageMenu, languageMenus, MENU_TITLES, MENU_LANGUAGES, runLabels, withCompilerStandard } from '../../src/shared/languageMenu'
import type { MenuContext, MenuInput, MenuSpec } from '../../src/shared/languageMenu'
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

describe('menus inside notes and notebooks', () => {
  const code: CodeContext = {
    scope: 'block', language: 'python', symbol: true, definition: false, references: false,
    formatter: 'ready', canInsert: false, readOnly: false
  }
  const menus = (change: Partial<MenuContext>) => languageMenus(input({ context: { language: 'notebook', mode: 'live', ...change } }))
  const commands = (menu: MenuSpec[]) => items(menu).map((item) => item.command)

  it('offers anchor insertion next to block IDs in the Markdown menu', () => {
    const entries = commands(menus({ language: 'markdown' })[0].items)
    expect(entries[entries.indexOf('lang:insert:md.blockId') + 1]).toBe('lang:insert:md.anchor')
  })

  it('keeps file-only commands off the menus of blocks and cells of every supported language', () => {
    for (const language of ['python', 'java', 'c', 'cpp'] as const) {
      const note = menus({ language: 'markdown', code: { ...code, language } })
      expect(note.map((menu) => menu.label)).toEqual(['Markdown', MENU_TITLES[language]])
      const block = commands(note[1].items)
      expect(block).toEqual(expect.arrayContaining(['lang:code:run', 'lang:code:check', 'lang:code:format', 'lang:code:copy']))
      expect(items(note[1].items).filter((item) => item.accelerator).every((item) => item.shownOnly)).toBe(true)
      const notebook = menus({ cell: 'code', code: { ...code, scope: 'cell', language } })
      expect(notebook.map((menu) => menu.label)).toEqual(['Jupyter', MENU_TITLES[language]])
      const cell = commands(notebook[1].items)
      expect(cell).toContain('lang:code:format')
      expect(cell).not.toContain('lang:code:run')
      for (const list of [block, cell]) {
        expect(list).toContain('lang:code:comment')
        expect(list.join(' ')).not.toMatch(/run-selection|run-terminal|pytest|debug|rename|pip-install/)
      }
    }
  })

  it('keeps cell Markdown editing local and separates examples from execution', () => {
    const example: CodeContext = { ...code, scope: 'example' }
    const mixed = menus({ cell: 'markdown', cellStyle: 'source', code: example })
    expect(mixed.map((menu) => menu.label)).toEqual(['Jupyter', 'Markdown', 'Python'])
    expect(commands(mixed[1].items)).toEqual(expect.arrayContaining(['lang:insert:md.bold', 'lang:cell-style:source', 'lang:table:format']))
    expect(commands(mixed[1].items).join(' ')).not.toMatch(/export|template|drawing|evaluate-math/)
    expect(commands(mixed[2].items)).toEqual(['lang:code:lookup', 'lang:code:comment', 'lang:code:copy', 'lang:code:send'])
    expect(commands(menus({ cell: 'markdown', cellStyle: 'source', code: { ...example, canInsert: true } })[2].items)).toContain('lang:code:insert')
    expect(menus({ cell: 'markdown' })).toHaveLength(1)
  })

  it('hides writes, execution and structural changes in all three read-only views', () => {
    for (const mode of ['read', 'read-source', 'read-source-highlight'] as const) {
      const groups = menus({ cell: 'code', mode, code: { ...code, scope: 'cell', readOnly: true } })
      const all = commands(groups.flatMap((menu) => menu.items))
      expect(all.filter((c) => c.startsWith('lang:nb:'))).toEqual(['lang:nb:find', 'lang:nb:interrupt'])
      expect(all.filter((c) => c.startsWith('lang:mode:'))).toHaveLength(7)
      expect(all).not.toContain('lang:code:comment')
      expect(all).not.toContain('lang:code:format')
      expect(all).toContain('lang:code:lookup')
    }
  })

  it('gates tools independently and does not turn unrecognized kernels into Python', () => {
    const unavailable = items(menus({ code: { ...code, scope: 'cell', formatter: 'magic' } })[1].items)
    for (const id of ['definition', 'references', 'format']) {
      expect(unavailable.find((entry) => entry.command === 'lang:code:' + id)?.enabled).toBe(false)
    }
    expect(unavailable.find((entry) => entry.command === 'lang:code:lookup')?.enabled).toBe(true)
    const unknown = commands(menus({ unknownKernel: true })[0].items)
    expect(unknown).not.toContain('docs-lookup')
    expect(unknown.join(' ')).not.toMatch(/python\.org|numpy\.org/)
    expect(parseCodeContext({ ...code, language: 'ruby' })).toBeUndefined()
    const kernel = (language: string) => parseNotebook(JSON.stringify({
      cells: [], metadata: { kernelspec: { language, name: language } }, nbformat: 4, nbformat_minor: 5
    }))
    for (const [name, language] of [['julia', null], ['c++17', 'cpp'], ['C', 'c'], ['Python', 'python'], ['java', 'java']]) {
      expect(notebookMenuLanguage(kernel(name!))).toBe(language)
    }
    for (const [name, language] of [['xcpp17', 'cpp'], ['xc11', 'c'], ['stemma-jshell', 'java']]) {
      const changed = parseNotebook(JSON.stringify({
        cells: [], metadata: { kernelspec: { name }, language_info: { name: 'python' } }, nbformat: 4, nbformat_minor: 5
      }))
      expect(notebookMenuLanguage(changed)).toBe(language)
    }
  })
})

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
