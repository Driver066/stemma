import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, base, chooseFromNextMenu, editor, installed, launch, modifier, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = () => page.locator('.output-panel')
const screen = () => panel().locator('.xterm-rows')
const terminalTabs = () => panel().locator('.terminal-tab')

async function menu(command: string): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, name) => BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', name),
    command
  )
}

/** The commands each test types, in the shell the terminal starts: PowerShell on Windows. */
const windows = process.platform === 'win32'
const shell = {
  sumAndFolder: windows ? '"sum: $(6*7)"; Split-Path -Leaf $PWD' : 'echo "sum: $((6*7))"; basename "$PWD"',
  python: windows ? 'python' : 'python3',
  savePid: (file: string) => (windows ? `Set-Content -Path "${file}" -Value $PID -Encoding ascii` : `echo $$ > "${file}"`),
  // About 4 MB of output.
  flood: windows
    ? "[Console]::Out.Write(('0123456789abcdef' + [Environment]::NewLine) * 250000); 'flood-done'"
    : 'yes 0123456789abcdef | head -n 250000; echo flood-done'
}

/** Types a command into the shown terminal and presses Return. */
async function command(text: string): Promise<void> {
  await panel().locator('.xterm').click()
  await page.keyboard.type(text)
  await page.keyboard.press('Enter')
}

test('sends Java lines to a dedicated JShell and keeps state between selections', async () => {
  test.skip(!installed('jshell'), 'Requires JShell')
  test.setTimeout(90000)
  const name = 'Steps.java'
  await fs.writeFile(path.join(workspace, name), 'int width = 6;\nSystem.out.println(width * 7 + ":" + "a\tb".length());')
  await treeItem(name).click()
  const area = editor(name).locator('.cm-content')
  await area.click()
  await page.keyboard.press(modifier + '+Home')
  await menu('lang:run-selection')
  await expect(terminalTabs()).toHaveText(['jshell'])
  await expect(screen()).toContainText('width ==> 6', { timeout: 30000 })
  await area.click()
  await page.keyboard.press(modifier + '+End')
  await menu('lang:run-selection')
  await expect(screen()).toContainText('42:3', { timeout: 15000 })
  await expect(terminalTabs()).toHaveCount(1)
  await command('/exit')
})

test('opens a shell in the open folder that runs commands and programs', async () => {
  await menu('toggle-terminal')
  await expect(panel().getByRole('tab', { name: 'Terminal' })).toHaveAttribute('aria-selected', 'true')
  await expect(terminalTabs()).toHaveCount(1)
  await expect(panel().locator('.xterm')).toBeVisible()

  await command(shell.sumAndFolder)
  await expect(screen()).toContainText('sum: 42', { timeout: 10000 })
  await expect(screen()).toContainText(path.basename(workspace))

  // A program that asks for input gets it from the terminal.
  await fs.writeFile(path.join(workspace, 'ask.py'), 'name = input("name? ")\nprint("hi " + name)\n')
  await command(`${shell.python} ask.py`)
  await expect(screen()).toContainText('name?', { timeout: 10000 })
  await page.keyboard.type('Ada')
  await page.keyboard.press('Enter')
  await expect(screen()).toContainText('hi Ada', { timeout: 10000 })
})

test('a new shell uses the selected interpreter and compiler directories without changing an existing shell', async () => {
  test.setTimeout(60_000)
  if (!windows) {
    // A login profile puts a version manager's shims ahead of the inherited tools.
    const home = path.join(base, 'home')
    await fs.mkdir(path.join(home, 'shims'), { recursive: true })
    for (const name of ['python3', 'g++']) await fs.writeFile(path.join(home, 'shims', name), '', { mode: 0o755 })
    const profile = 'export PATH="$HOME/shims:$PATH"\nprofile=loaded\n'
    await fs.writeFile(path.join(home, '.bash_profile'), profile)
    await fs.writeFile(path.join(home, '.zlogin'), profile)
    await app.evaluate((_, home) => {
      process.env.HOME = home
      process.env.SHELL = process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash'
      delete process.env.ZDOTDIR
    }, home)
  }
  const configure = async (name: string) => {
    const root = path.join(await fs.realpath(workspace), name)
    const scripts = path.join(root, windows ? 'Scripts' : 'bin')
    await fs.mkdir(scripts, { recursive: true })
    await fs.writeFile(path.join(root, 'pyvenv.cfg'), 'home = /base')
    const pythonPath = path.join(scripts, windows ? 'python.exe' : 'python3')
    const cppCompiler = path.join(scripts, windows ? 'g++.exe' : 'g++')
    for (const file of [pythonPath, cppCompiler]) await fs.writeFile(file, '', { mode: 0o755 })
    await page.evaluate((tools) => window.stemma.settings.update(tools), { pythonPath, cppCompiler })
  }
  await configure('first env')
  await menu('toggle-terminal')
  await expect(terminalTabs()).toHaveCount(1)
  const report = windows
    ? '$d="$env:VIRTUAL_ENV\\Scripts"; if ((Get-Command python.exe).Path -eq "$d\\python.exe" -and ' +
      '(Get-Command g++.exe).Path -eq $env:CXX -and $env:CXX -eq "$d\\g++.exe") { "tools=$(Split-Path -Leaf $env:VIRTUAL_ENV)" }'
    : '[ "$profile" = loaded ] && [ "$(command -v python3)" = "$VIRTUAL_ENV/bin/python3" ] && ' +
      '[ "$(command -v g++)" = "$CXX" ] && [ "$CXX" = "$VIRTUAL_ENV/bin/g++" ] && echo "tools=${VIRTUAL_ENV##*/}"'
  await configure('second env')
  await command(report)
  await expect(screen()).toContainText('tools=first env', { timeout: 15_000 })
  await panel().getByRole('button', { name: 'New Terminal' }).click()
  await expect(terminalTabs()).toHaveCount(2)
  await command(report)
  await expect(screen()).toContainText('tools=second env', { timeout: 15_000 })

  // Finish both interactive shells before Electron teardown. On Windows,
  // closing the app with both processes still attached can stall the worker.
  // The separate quit test below covers terminating a running shell.
  for (const tab of [terminalTabs().last(), terminalTabs().first()]) {
    await tab.getByRole('tab').click()
    await command('exit')
    await expect(tab).toHaveAttribute('data-exited', 'true', { timeout: 10_000 })
  }
})

test('backspacing over Chinese input clears both columns before typing the age', async () => {
  test.skip(windows, 'Unix terminal line discipline')
  await fs.copyFile('sandbox/zh-CN/D 编程与 Notebook/08 运行代码/greet.py', path.join(workspace, 'greet.py'))
  await menu('toggle-terminal')
  await command('python3 greet.py')
  await expect(screen()).toContainText('你叫什么名字？', { timeout: 10000 })
  await page.keyboard.insertText('哈哈')
  await page.keyboard.press('Enter')
  await expect(screen()).toContainText('你几岁？')
  await page.keyboard.insertText('嘻嘻')
  await expect(screen()).toContainText('你几岁？嘻嘻')
  await page.keyboard.press('Backspace')
  await expect(screen()).not.toContainText('嘻嘻')
  await expect(screen()).toContainText('你几岁？嘻')
  await page.keyboard.press('Backspace')
  await expect(screen()).not.toContainText('嘻')
  await page.keyboard.type('18')
  await expect(screen()).toContainText('你几岁？18')
  await page.keyboard.press('Enter')
  await expect(screen()).toContainText('再过 10 年你就 28 岁了。')
})

test('keeps several terminals, closes them, and says when a shell ends', async () => {
  await menu('toggle-terminal')
  await command('echo first-terminal')
  await expect(screen()).toContainText('first-terminal', { timeout: 10000 })

  await panel().getByRole('button', { name: 'New Terminal' }).click()
  await expect(terminalTabs()).toHaveCount(2)
  await expect(screen()).not.toContainText('first-terminal')
  await command('echo second-terminal')
  await expect(screen()).toContainText('second-terminal', { timeout: 10000 })

  // Each keeps its screen while the other is shown.
  await terminalTabs().first().getByRole('tab').click()
  await expect(screen()).toContainText('first-terminal')

  await command('exit')
  await expect(screen()).toContainText('The shell ended with code 0.', { timeout: 10000 })
  await expect(terminalTabs().first()).toHaveAttribute('data-exited', 'true')
  await terminalTabs().first().getByRole('button', { name: 'Close Terminal' }).click()
  await expect(terminalTabs()).toHaveCount(1)
  await expect(screen()).toContainText('second-terminal')
})

test('shares the panel with the output of runs', async () => {
  await fs.writeFile(path.join(workspace, 'code', 'hi.py'), 'print("from a run")\n')
  await menu('toggle-terminal')
  await command('echo in-the-terminal')
  await expect(screen()).toContainText('in-the-terminal', { timeout: 10000 })

  // Running code shows its output; the terminal is still there afterwards.
  await treeItem('code').click()
  await treeItem('hi.py').click()
  await page.locator('.run-button').click()
  await expect(panel().locator('.output-body')).toContainText('from a run', { timeout: 10000 })
  await expect(panel().locator('.xterm')).toHaveCount(0)
  await panel().getByRole('tab', { name: 'Terminal' }).click()
  await expect(screen()).toContainText('in-the-terminal')

  // The shortcut hides the panel and brings the same terminal back.
  await menu('toggle-terminal')
  await expect(panel()).toHaveCount(0)
  await menu('toggle-terminal')
  await expect(screen()).toContainText('in-the-terminal')
  await expect(terminalTabs()).toHaveCount(1)
})

test('ends its shells when the app quits', async () => {
  await menu('toggle-terminal')
  const marker = path.join(workspace, 'pid.txt')
  await command(shell.savePid(marker))
  await expect.poll(() => fs.readFile(marker, 'utf8').catch(() => ''), { timeout: 10000 }).toMatch(/\d+/)
  const pid = Number((await fs.readFile(marker, 'utf8')).trim())
  await app.close()
  await expect
    .poll(() => {
      try {
        process.kill(pid, 0)
        return 'alive'
      } catch {
        return 'gone'
      }
    })
    .toBe('gone')
  await launch()
})

test('keeps up with a program that prints without end, and ends its shells on a reload', async () => {
  await menu('toggle-terminal')
  // The shell is paused while the screen catches up, and goes on.
  await command(shell.flood)
  await expect(screen()).toContainText('flood-done', { timeout: 30000 })
  await command('echo still-here')
  await expect(screen()).toContainText('still-here', { timeout: 10000 })

  const marker = path.join(workspace, 'pid.txt')
  await command(shell.savePid(marker))
  await expect.poll(() => fs.readFile(marker, 'utf8').catch(() => ''), { timeout: 10000 }).toMatch(/\d+/)
  const pid = Number((await fs.readFile(marker, 'utf8')).trim())
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.reload())
  await expect
    .poll(() => {
      try {
        process.kill(pid, 0)
        return 'alive'
      } catch {
        return 'gone'
      }
    })
    .toBe('gone')
})

for (const [extension, specName] of [['cpp', 'xcpp20'], ['c', 'xc11']]) {
  test('sends a multiline definition and a line to the ' + specName + ' console', async () => {
    test.skip(!process.env.STEMMA_XEUS_PYTHON, 'Requires xeus-cpp and jupyter_console')
    test.setTimeout(60000)
    await page.evaluate((nativeKernelPython) => window.stemma.settings.update({ nativeKernelPython }), process.env.STEMMA_XEUS_PYTHON!)
    const specs = await page.evaluate(() => window.stemma.kernel.specs())
    const spec = specs.find((item) => item.name === specName)!
    const file = 'Console.' + extension
    await fs.writeFile(path.join(workspace, file), '#include <stdio.h>\nint twice(int x) {\n\treturn x * 2;\n}\nprintf("answer=%d\\n", twice(21));')
    await treeItem(file).click()
    const area = editor(file).locator('.cm-content')
    await area.click()
    await page.keyboard.press(modifier + '+Home')
    for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowDown')
    await chooseFromNextMenu([spec.display, spec.provider].filter(Boolean).join(' — '))
    await menu('lang:run-selection')
    await expect(terminalTabs()).toHaveText([spec.display], { timeout: 15000 })
    await expect(screen()).toContainText('In [2]', { timeout: 20000 })
    await area.click()
    await page.keyboard.press(modifier + '+End')
    await menu('lang:run-selection')
    await expect(screen()).toContainText('answer=42', { timeout: 10000 })
    await expect(terminalTabs()).toHaveCount(1)
    const other = specs.find((item) => item.name === (extension === 'cpp' ? 'xcpp17' : 'xc17'))!
    await chooseFromNextMenu([other.display, other.provider].filter(Boolean).join(' — '))
    await menu('lang:native-choose')
    await expect(terminalTabs()).toHaveCount(2)
    await chooseFromNextMenu([spec.display, spec.provider].filter(Boolean).join(' — '))
    await menu('lang:native-choose')
    await expect(screen()).toContainText('answer=42')
    // The Jupyter kernel can outlive its PTY because it runs in a separate session.
    const kernelPid = async (): Promise<number> => {
      const include = windows ? '#include <process.h>' : '#include <unistd.h>'
      const pid = windows ? '_getpid' : 'getpid'
      await area.click()
      await page.keyboard.press(modifier + '+a')
      await page.keyboard.insertText(include + '\n#include <stdio.h>\nprintf("kernel=%d\\n", (int)' + pid + '());')
      await page.keyboard.press(modifier + '+a')
      await menu('lang:run-selection')
      await expect(screen()).toContainText(/kernel=\d+/, { timeout: 10000 })
      return Number((await screen().textContent())!.match(/kernel=(\d+)/)![1])
    }
    const stopped = async (pid: number) => {
      await expect.poll(() => {
        try { process.kill(pid, 0); return false } catch { return true }
      }, { timeout: 10000 }).toBe(true)
    }
    const first = await kernelPid()
    await menu('lang:native-restart')
    await expect(terminalTabs()).toContainText([other.display, spec.display], { timeout: 15000 })
    await expect(screen()).toContainText('In [1]', { timeout: 15000 })
    await expect(screen()).not.toContainText('answer=42')
    await stopped(first)
    const second = await kernelPid()
    await app.close()
    await stopped(second)
    await launch()
  })
}
