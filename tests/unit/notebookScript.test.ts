import { describe, expect, it } from 'vitest'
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
    const script = notebookToScript([{ cell_type: 'code', source: '%matplotlib inline\n!pip install sympy\nnp.linspace?\nx = 1 % 2' }], 'a.ipynb')
    expect(script).toContain('# %matplotlib inline\n# !pip install sympy\n# np.linspace?\nx = 1 % 2')
  })
})
