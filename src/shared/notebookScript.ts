import type { NotebookCell } from './notebook'

/**
 * A notebook as a Python script in the "percent" form that VS Code, PyCharm,
 * Spyder and jupytext read as cells: each cell starts with `# %%`, Markdown
 * and raw cells are comments, and IPython's magics and shell commands, which
 * plain Python cannot run, are commented out.
 */

/** The first line of a script that the Jupyter menu wrote, so that exporting again may replace it. */
export const SCRIPT_MARK = '# Exported from a Jupyter notebook by Stemma'

export function isExportedScript(text: string): boolean {
  return text.startsWith(SCRIPT_MARK)
}

/** A line that only IPython understands: `%magic`, `%%cell magic`, `!shell` and `name?` help. */
function ipythonOnly(line: string): boolean {
  return /^\s*(?:%|!)/.test(line) || /^\s*[\w.]+\?{1,2}\s*$/.test(line)
}

function commented(text: string): string {
  return text
    .split('\n')
    .map((line) => (line ? `# ${line}` : '#'))
    .join('\n')
}

export function notebookToScript(cells: readonly Pick<NotebookCell, 'cell_type' | 'source'>[], name: string): string {
  const parts = [`${SCRIPT_MARK} (${name}).`]
  for (const cell of cells) {
    const source = cell.source.replace(/\r\n?/g, '\n').replace(/\n+$/, '')
    if (cell.cell_type === 'code') {
      const code = source
        .split('\n')
        .map((line) => (ipythonOnly(line) ? `# ${line}` : line))
        .join('\n')
      parts.push(code ? `# %%\n${code}` : '# %%')
    } else {
      const marker = cell.cell_type === 'markdown' ? '# %% [markdown]' : '# %% [raw]'
      parts.push(source ? `${marker}\n${commented(source)}` : marker)
    }
  }
  return `${parts.join('\n\n')}\n`
}
