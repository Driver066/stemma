/**
 * Building LaTeX documents into PDFs: what the main process and the page
 * agree on, and the parts that can be worked out without running anything.
 */

import type { Step, ToolInfo } from './run'

/** The program that drives a build: latexmk runs TeX as often as needed; Tectonic does it all itself. */
export const TEX_TOOLS = ['latexmk', 'tectonic'] as const
export type TexTool = (typeof TEX_TOOLS)[number]

/** The TeX engine latexmk runs. Tectonic always uses its own XeTeX. */
export const TEX_ENGINES = ['pdflatex', 'xelatex', 'lualatex'] as const
export type TexEngine = (typeof TEX_ENGINES)[number]

export interface TexToolInfo extends ToolInfo {
  tool: TexTool
  /** Output of a failed version check. The executable is still available to try a build. */
  versionError?: string
}

/** On Windows, latexmk can print console settings before its version and restore them afterwards. */
export function texVersion(tool: TexTool, output: string): string | null {
  const pattern = tool === 'latexmk'
    ? /^[ \t]*latexmk(?:,.*?\bversion|[ \t]+version)?[ \t]+v?(\d[\w.+-]*)/im
    : /^[ \t]*tectonic[ \t]+v?(\d[\w.+-]*)/im
  const version = pattern.exec(output)?.[1]
  return version ? `${tool === 'latexmk' ? 'latexmk' : 'Tectonic'} ${version}` : null
}

/** A mistake or a warning that a build reported. */
export interface TexProblem {
  severity: 'error' | 'warning'
  /** The file as the log names it, or null when the log does not say. */
  file: string | null
  /** The file as a path in the workspace, or null if it is not one of the workspace's files. */
  path: string | null
  /** The line, counted from 1, or null when the log does not say. */
  line: number | null
  message: string
}

export type TexEvent =
  /**
   * A build began. `file` is the file it was asked for; `root` the document
   * that is built. `manual` says that it was asked for by hand rather than
   * by a save, so that the interface shows its outcome.
   */
  | { kind: 'start'; id: number; file: string; root: string; command: string; manual: boolean }
  /**
   * The build is over. `pdf` is the workspace path of the PDF that it wrote
   * or brought up to date, if any. `note` is a message of Stemma's own,
   * already in the interface language, such as that no TeX was found.
   */
  | {
      kind: 'end'
      id: number
      file: string
      root: string
      manual: boolean
      ok: boolean
      stopped: boolean
      pdf: string | null
      problems: TexProblem[]
      output: string
      note: string | null
      ms: number
    }

/** Whether a file is a LaTeX document that can be built. */
export function isTexFile(path: string): boolean {
  return /\.(tex|latex|ltx)$/i.test(path)
}

export interface TexDirectives {
  /** `% !TeX root = main.tex`: the document that this file is part of, relative to it. */
  root: string | null
  /** `% !TeX program = xelatex`: the engine the document wants. */
  program: TexEngine | null
}

/**
 * The magic comments that editors such as TeXShop, TeXstudio and VS Code
 * read at the top of a file: `% !TeX root = ...` and `% !TeX program = ...`.
 */
export function texDirectives(text: string): TexDirectives {
  const found: TexDirectives = { root: null, program: null }
  const lines = text.split(/\r?\n/, 40)
  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed === '') continue
    if (!trimmed.startsWith('%')) break
    const match = /^%\s*!\s*TEX\s+(TS-)?(program|root)\s*=\s*(.+?)\s*$/i.exec(trimmed)
    if (!match) continue
    const value = match[3]
    if (match[2].toLowerCase() === 'root') {
      found.root ??= value
    } else {
      const engine = value.toLowerCase()
      if ((TEX_ENGINES as readonly string[]).includes(engine)) found.program ??= engine as TexEngine
    }
  }
  return found
}

const LATEXMK_ENGINE: Record<TexEngine, string> = {
  pdflatex: '-pdf',
  xelatex: '-pdfxe',
  lualatex: '-pdflua'
}

/**
 * The command that builds `file` (as named from its own folder, where the
 * build runs), with the build's own files kept in `outDir`.
 */
export function texBuildStep(options: {
  tool: TexTool
  engine: TexEngine
  command: string
  file: string
  outDir: string
}): Step {
  const { tool, command, file, outDir } = options
  if (tool === 'tectonic') {
    return {
      command,
      // Tectonic stops at the first error and writes no PDF unless asked to
      // go on, as latexmk does in nonstopmode.
      args: ['-Z', 'continue-on-errors', '--synctex', '--keep-logs', '--keep-intermediates', '--outdir', outDir, file]
    }
  }
  return {
    command,
    args: [
      LATEXMK_ENGINE[options.engine],
      '-interaction=nonstopmode',
      '-file-line-error',
      '-synctex=1',
      `-outdir=${outDir}`,
      file
    ]
  }
}

/**
 * The message of an error, naming the command that TeX does not know from
 * the line it quotes after it (`l.12 \\foo`), as Tectonic's log has it too.
 */
function namingCommand(text: string, lines: string[], index: number): string {
  const message = cleanMessage(text)
  if (!/^Undefined control sequence/.test(message)) return message
  const quoted = lines.slice(index + 1, index + 8).find((next) => /^l\.\d+ /.test(next))
  const command = quoted ? /(\\[A-Za-z@]+|\\.)\s*$/.exec(quoted)?.[1] : undefined
  return command ? `${message.replace(/\.$/, '')}: ${command}` : message
}

/** Files that TeX reads and that a problem can point at. */
const SOURCE = String.raw`[^\s:()][^:\n()]*?\.(?:tex|ltx|latex|sty|cls|bib|bbl|def|cfg|clo|dtx|ins|aux|toc)`

/**
 * The errors and warnings in the log of a build, or in what Tectonic
 * printed: `./main.tex:12: Undefined control sequence.` as TeX writes with
 * -file-line-error, `! Missing $ inserted.` with its `l.12` line, warnings
 * that end in `on input line 12.`, and Tectonic's `error: main.tex:12: ...`.
 * Each problem is listed once, in the order found.
 */
export function parseTexLog(log: string): Omit<TexProblem, 'path'>[] {
  const problems: Omit<TexProblem, 'path'>[] = []
  const seen = new Set<string>()
  const add = (problem: Omit<TexProblem, 'path'>): void => {
    const key = `${problem.severity}|${problem.file}|${problem.line}|${problem.message}`
    if (seen.has(key)) return
    seen.add(key)
    problems.push(problem)
  }
  const lines = log.split(/\r?\n/)
  const fileLine = new RegExp(`^(${SOURCE}):(\\d+): (.+)$`)
  const tectonic = new RegExp(`^(error|warning): (?:(${SOURCE}):(\\d+): )?(.+)$`)
  for (let index = 0; index < lines.length; index++) {
    const text = lines[index]
    let match = tectonic.exec(text)
    if (match) {
      const message = match[4].trim()
      // Tectonic ends with a summary that repeats that the build failed, or
      // that errors were passed over, pointing at its own options for more.
      if (/^halted on potentially-recoverable error|--keep-logs for details/i.test(message)) continue
      add({
        severity: match[1] === 'error' ? 'error' : 'warning',
        file: match[2] ?? null,
        line: match[3] ? Number(match[3]) : null,
        message
      })
      continue
    }
    match = fileLine.exec(text)
    if (match) {
      add({ severity: 'error', file: match[1], line: Number(match[2]), message: namingCommand(match[3], lines, index) })
      continue
    }
    if (text.startsWith('! ')) {
      // Without -file-line-error: the line of the input follows as `l.12 ...`.
      let line: number | null = null
      for (let next = index + 1; next < Math.min(lines.length, index + 12); next++) {
        const at = /^l\.(\d+)/.exec(lines[next])
        if (at) {
          line = Number(at[1])
          break
        }
      }
      add({ severity: 'error', file: null, line, message: namingCommand(text.slice(2), lines, index) })
      continue
    }
    const warning = /^((?:LaTeX|Package|Class) (?:[\w.-]+ )?Warning:.*)$/.exec(text)
    if (warning) {
      // A warning can go on over the next lines, each starting with `(package)`.
      let message = warning[1]
      let next = index + 1
      while (next < lines.length && /^\([\w.-]+\)\s/.test(lines[next])) {
        message += ' ' + lines[next].replace(/^\([\w.-]+\)\s+/, '')
        next++
      }
      // TeX breaks lines of its log at 79 characters, even inside a message.
      while (next < lines.length && !/\.\s*$/.test(message) && lines[next].trim() !== '' && next < index + 4) {
        message += lines[next]
        next++
      }
      const at = /on input line (\d+)\.?\s*$/.exec(message)
      add({
        severity: 'warning',
        file: null,
        line: at ? Number(at[1]) : null,
        message: message.replace(/\s+/g, ' ').trim()
      })
    }
  }
  return problems
}

function cleanMessage(message: string): string {
  return message.replace(/\s+/g, ' ').trim()
}

/**
 * Lists each problem once. Tectonic prints a problem that its log has too,
 * in other words: `Undefined control sequence.` beside the log's
 * `Undefined control sequence: \\foo`, or without the file that the log
 * names. Two problems on the same line, where one says less than the other,
 * are one problem, told the fuller way.
 */
export function dedupeProblems(problems: TexProblem[]): TexProblem[] {
  const kept: TexProblem[] = []
  const core = (message: string): string => message.replace(/[.:]\s*$/, '').trim().toLowerCase()
  for (const problem of problems) {
    const same = kept.findIndex((other) => {
      if (other.severity !== problem.severity || other.line !== problem.line) return false
      if (other.path !== null && problem.path !== null && other.path !== problem.path) return false
      const [a, b] = [core(other.message), core(problem.message)]
      return a.startsWith(b) || b.startsWith(a)
    })
    if (same === -1) {
      kept.push(problem)
      continue
    }
    const other = kept[same]
    const fuller = problem.message.length > other.message.length ? problem : other
    kept[same] = {
      ...fuller,
      file: other.file ?? problem.file,
      path: other.path ?? problem.path
    }
  }
  return kept
}
