import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

test('colors whole terminal sequences and TeX commands in Python files and notebook cells', async () => {
  const source = String.raw`def rectangle_area(w, h):
    """矩形的面积 $A = w \cdot h$"""
    print("\033[1;32m✓ 通过\033[0m")
    code = 32
    print(f"\033[{code}m██\033[0m")
    return w * h`
  const notebook = {
    nbformat: 4, nbformat_minor: 5, metadata: {},
    cells: [{ cell_type: 'code', id: 'area', source, execution_count: null, metadata: {}, outputs: [] }]
  }
  await fs.writeFile(path.join(workspace, 'area.py'), source)
  await fs.writeFile(path.join(workspace, 'area.ipynb'), JSON.stringify(notebook))
  const expected = ['\\cdot', '\\033[1;32m', '\\033[0m', '\\033[', 'm', '\\033[0m']
  for (const file of ['area.py', 'area.ipynb']) {
    await treeItem(file).click()
    const panel = file.endsWith('.py') ? editor(file) : page.locator('.nb-cell[data-cell="area"]')
    const marks = panel.locator('.cm-python-escape')
    await expect(marks).toHaveText(expected)
    const body = panel.getByText('✓ 通过', { exact: true })
    await expect(body).toBeVisible()
    const colors = await marks.nth(1).evaluate((mark) => {
      const color = (node: Element) => getComputedStyle(node).color
      return [color(mark), ...Array.from(mark.querySelectorAll('span'), color)]
    })
    expect(new Set(colors).size).toBe(1)
    await expect(body).not.toHaveCSS('color', colors[0])
  }

  // The same highlighting in a note is scoped to its Python blocks.
  const note = ['```python', source, '```', '', '```cpp', 'puts("\\033[32m");', '```'].join('\n')
  await fs.writeFile(path.join(workspace, 'area.md'), note)
  await treeItem('area.md').click()
  await expect(editor('area.md').locator('.cm-python-escape')).toHaveText(expected)
})
