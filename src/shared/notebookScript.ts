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

/**
 * A line that only IPython understands: `%magic`, `!shell`, `name?` help, and
 * the output of either taken into names, as `files = !ls`.
 */
function ipythonOnly(line: string): boolean {
  return (
    /^\s*(?:%|!)/.test(line) ||
    /^\s*[\w.]+\?{1,2}\s*$/.test(line) ||
    /^\s*[\w.]+(?:\s*,\s*[\w.]+)*\s*=\s*[%!]/.test(line)
  )
}

/** Cell magics whose body is still Python: only their first line needs to go. */
const PYTHON_CELL_MAGICS = new Set(['time', 'timeit', 'capture', 'prun'])

type Quote = '"""' | "'''" | null

/**
 * Whether a line ends inside a triple-quoted string, given whether it starts
 * in one: the lines of such a string are data, and stay as they are.
 */
function quoteAfter(line: string, open: Quote): Quote {
  let quote = open
  for (let at = 0; at < line.length; at++) {
    const char = line[at]
    if (quote) {
      if (char === '\\') at++
      else if (line.startsWith(quote, at)) {
        at += 2
        quote = null
      }
      continue
    }
    if (char === '#') break
    if (char !== '"' && char !== "'") continue
    const triple = char.repeat(3) as Exclude<Quote, null>
    if (line.startsWith(triple, at)) {
      quote = triple
      at += 2
      continue
    }
    // A string on one line: skip to its end.
    for (at++; at < line.length && line[at] !== char; at++) if (line[at] === '\\') at++
  }
  return quote
}

/**
 * An IPython line commented out. An indented one may be all of an `if` or
 * `for` body, so it leaves a `pass` behind to keep that body a statement.
 */
function withoutCommand(line: string): string {
  const indent = /^\s*/.exec(line)![0]
  return indent ? `${indent}pass  # ${line.slice(indent.length)}` : `# ${line}`
}

/** A code cell's source as plain Python. */
function pythonOf(source: string): string {
  const lines = source.split('\n')
  const magic = /^\s*%%(\w+)/.exec(lines.find((line) => line.trim()) ?? '')
  // A cell magic hands its whole body to something else, such as bash or HTML, unless the body is Python.
  if (magic && !PYTHON_CELL_MAGICS.has(magic[1])) return lines.map((line) => (line ? `# ${line}` : '#')).join('\n')
  let quote: Quote = null
  return lines
    .map((line) => {
      const inString = quote !== null
      quote = quoteAfter(line, quote)
      return !inString && ipythonOnly(line) ? withoutCommand(line) : line
    })
    .join('\n')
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
      const code = pythonOf(source)
      parts.push(code ? `# %%\n${code}` : '# %%')
    } else {
      const marker = cell.cell_type === 'markdown' ? '# %% [markdown]' : '# %% [raw]'
      parts.push(source ? `${marker}\n${commented(source)}` : marker)
    }
  }
  return `${parts.join('\n\n')}\n`
}
