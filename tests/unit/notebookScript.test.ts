import { describe, expect, it } from 'vitest'
import { attachmentsFor, mergedAttachments } from '../../src/shared/notebook'
import { isExportedScript, notebookToScript } from '../../src/shared/notebookScript'

describe('a notebook as a script', () => {
  it('writes each cell after # %%, with Markdown and raw cells as comments', () => {
    const script = notebookToScript(
      [
        { cell_type: 'markdown', source: '# Title\n\nSome $x$.' },
        { cell_type: 'code', source: 'import numpy as np\nx = np.pi\n' },
        { cell_type: 'raw', source: 'raw text' },
        { cell_type: 'code', source: '' }
      ],
      'demo.ipynb'
    )
    expect(script).toBe(
      [
        '# Exported from a Jupyter notebook by Stemma (demo.ipynb).',
        '',
        '# %% [markdown]',
        '# # Title',
        '#',
        '# Some $x$.',
        '',
        '# %%',
        'import numpy as np',
        'x = np.pi',
        '',
        '# %% [raw]',
        '# raw text',
        '',
        '# %%',
        ''
      ].join('\n')
    )
    expect(isExportedScript(script)).toBe(true)
    expect(isExportedScript('print(1)\n')).toBe(false)
  })

  it('comments out what only IPython runs', () => {
    const script = notebookToScript([{ cell_type: 'code', source: '%matplotlib inline\n!pip install sympy\nnp.linspace?\n??len\nx = 1 % 2' }], 'a.ipynb')
    expect(script).toContain('# %matplotlib inline\n# !pip install sympy\n# np.linspace?\n# ??len\nx = 1 % 2')
    expect(notebookToScript([{ cell_type: 'code', source: 'files = !ls\nhere = %pwd\nok = a != b' }], 'a.ipynb')).toContain(
      '# files = !ls\n# here = %pwd\nok = a != b'
    )
  })

  it('leaves an operator that begins a line inside brackets or after a backslash', () => {
    const source = 'value = (\n    10\n    % 3\n)\ntext = "%d" \\\n% 4\n%pwd'
    expect(notebookToScript([{ cell_type: 'code', source }], 'a.ipynb')).toContain('value = (\n    10\n    % 3\n)\ntext = "%d" \\\n% 4\n# %pwd')
  })

  it('leaves a pass where a command was all of an indented body', () => {
    const script = notebookToScript([{ cell_type: 'code', source: 'if True:\n    %matplotlib inline\nprint("done")' }], 'a.ipynb')
    expect(script).toContain('if True:\n    pass  # %matplotlib inline\nprint("done")')
  })

  it('comments out a whole cell that a cell magic hands to another language', () => {
    expect(notebookToScript([{ cell_type: 'code', source: '%%bash\necho hello' }], 'a.ipynb')).toContain('# %%bash\n# echo hello')
    // A body that is Python stays Python.
    expect(notebookToScript([{ cell_type: 'code', source: '%%time\nx = sum(range(10))' }], 'a.ipynb')).toContain('# %%time\nx = sum(range(10))')
  })

  it('leaves the lines of a string alone, even when they look like magics', () => {
    const source = 'css = """\n!important\n%d items\n"""\nprint(\'%s\' % css)\n!ls'
    expect(notebookToScript([{ cell_type: 'code', source }], 'a.ipynb')).toContain(
      'css = """\n!important\n%d items\n"""\nprint(\'%s\' % css)\n# !ls'
    )
  })
})

describe('merging cells with pictures', () => {
  const png = (data: string) => ({ 'image/png': data })
  it('keeps the pictures of both, renaming the lower one where the names meet', () => {
    const merged = mergedAttachments(
      { rest: { attachments: { 'plot.png': png('A') } } },
      { rest: { attachments: { 'plot.png': png('B'), 'other.png': png('C') } }, source: '![p](attachment:plot.png) ![o](attachment:other.png)' }
    )
    expect(merged.attachments).toEqual({ 'plot.png': png('A'), 'plot-2.png': png('B'), 'other.png': png('C') })
    expect(merged.source).toBe('![p](attachment:plot-2.png) ![o](attachment:other.png)')
  })

  it('changes nothing when the lower cell has none', () => {
    expect(mergedAttachments({ rest: {} }, { rest: {}, source: 'x' })).toEqual({ source: 'x', attachments: null })
  })

  it('renames only whole references, not names that merely start the same', () => {
    const merged = mergedAttachments(
      { rest: { attachments: { 'plot.png': png('A') } } },
      { rest: { attachments: { 'plot.png': png('B'), 'plot.png.extra': png('C') } }, source: '![a](attachment:plot.png) ![b](attachment:plot.png.extra)' }
    )
    expect(merged.source).toBe('![a](attachment:plot-2.png) ![b](attachment:plot.png.extra)')
  })

  it('gives each part of a split cell the pictures it shows', () => {
    const cell = { rest: { attachments: { 'a.png': png('A'), 'b.png': png('B') } } }
    expect(attachmentsFor('![x](attachment:b.png)', cell)).toEqual({ 'b.png': png('B') })
    expect(attachmentsFor('no pictures', cell)).toBeNull()
  })

  it('finds references that URL-encode the name, and keeps them encoded', () => {
    const merged = mergedAttachments(
      { rest: { attachments: { 'plot one.png': png('A') } } },
      { rest: { attachments: { 'plot one.png': png('B') } }, source: '![p](attachment:plot%20one.png)' }
    )
    expect(merged.source).toBe('![p](attachment:plot%20one-2.png)')
    expect(attachmentsFor('![p](attachment:plot%20one.png)', { rest: { attachments: { 'plot one.png': png('A') } } })).toEqual({ 'plot one.png': png('A') })
  })
})
