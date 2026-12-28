import type { NotebookCell } from './notebook'

/**
 * A notebook as a Python script in the "percent" form that VS Code, PyCharm,
 * Spyder and jupytext read as cells: each cell starts with `# %%`, Markdown
 * and raw cells are comments, and IPython's magics and shell commands, which
 * plain Python cannot run, are commented out.
 */

/** The first line of a script that the Jupyter menu wrote, so that exporting again may replace it. */
export const SCRIPT_MARK = '# Exported from a Jupyter notebook by Stemma'

const JSHELL_MARK = '// Exported from a Jupyter notebook by Stemma'

export function notebookToJShell(cells: readonly NotebookCell[], file: string): string {
  const sections = cells.map((cell) => {
    const code = cell.source.trimEnd()
    return cell.cell_type === 'code' ? '// %%\n' + code : '// %% [' + cell.cell_type + ']\n' + code.replace(/^/gm, '// ')
  })
  return JSHELL_MARK + ' ' + file.replace(/[\r\n]/g, ' ') + '\n\n' + sections.join('\n\n') + '\n'
}

export function isExportedScript(text: string): boolean {
  return text.startsWith(SCRIPT_MARK) || text.startsWith(JSHELL_MARK)
}

/**
 * A line that only IPython understands: `%magic`, `!shell`, `name?` or `?name` help, and
 * the output of either taken into names, as `files = !ls`.
 */
function ipythonOnly(line: string): boolean {
  return (
    /^\s*(?:%|!|\?)/.test(line) ||
    /^\s*[\w.]+\?{1,2}\s*$/.test(line) ||
    /^\s*[\w.]+(?:\s*,\s*[\w.]+)*\s*=\s*[%!]/.test(line)
  )
}

/** Cell magics whose body is still Python: only their first line needs to go. */
const PYTHON_CELL_MAGICS = new Set(['time', 'timeit', 'capture', 'prun'])

type Quote = '"""' | "'''" | null

/** Where the code stands at the end of a line: inside a triple-quoted string, brackets, or a backslash continuation. */
interface Scan {
  quote: Quote
  depth: number
  joined: boolean
}

const OPENERS = '([{'
const CLOSERS = ')]}'

/**
 * How a line leaves the code, given how it found it. A line that starts
 * inside a string, brackets or a continuation goes on a statement: an
 * operator that begins it, as `% 3`, is Python, not a magic.
 */
function scan(line: string, before: Scan): Scan {
  let { quote, depth } = before
  let joined = false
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
    if (OPENERS.includes(char)) depth++
    else if (CLOSERS.includes(char)) depth = Math.max(0, depth - 1)
    else if (char === '\\' && at === line.length - 1) joined = true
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
  return { quote, depth, joined }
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
  let state: Scan = { quote: null, depth: 0, joined: false }
  return lines
    .map((line) => {
      // A command is not Python, so its brackets and quotes open nothing.
      if (state.quote === null && state.depth === 0 && !state.joined && ipythonOnly(line)) return withoutCommand(line)
      state = scan(line, state)
      return line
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

// Keep the original order. A notebook may mix declarations and statements,
// so never infer a main function or automatically run the resulting source.
export function notebookToNative(cells: readonly Pick<NotebookCell, 'cell_type' | 'source'>[], file: string): string {
  const header = '// Source cells from ' + file.replace(/[\r\n]/g, ' ')
  const sections = cells.map((cell) => {
    if (cell.cell_type === 'code') return '// %%\n' + cell.source
    // Prevent trailing backslashes in prose from splicing the following line.
    const comments = cell.source.split(/\r?\n/).map((line) => '// ' + line.replace(/\\\s*$/, '\\ .')).join('\n')
    return '// %% [' + cell.cell_type + ']\n' + comments
  })
  return [header, ...sections].join('\n\n') + '\n'
}
