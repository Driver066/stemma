import { promises as fs } from 'node:fs'
import path from 'node:path'
import { SUITE_SWITCHES } from '../shared/userSnippets'
import type { ImportedSnippets, SnippetCall, SuiteSwitches, UserSnippets } from '../shared/userSnippets'
import { loadSnippets, parseVariables, snippetExpression } from './snippetRuntime'
import type { SnippetRuntime } from './snippetRuntime'

/**
 * The user's own snippets, kept in two files in the app's data folder:
 * snippets.js, the snippets as written, and snippet-variables.json.
 */

async function readText(file: string): Promise<string> {
  try {
    return await fs.readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return ''
    throw error
  }
}

/** Writes through a file beside the target, so that a crash cannot leave half a file. */
async function writeText(file: string, text: string): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true })
  const temporary = `${file}.${process.pid}.tmp`
  await fs.writeFile(temporary, text, 'utf8')
  await fs.rename(temporary, file)
}

/** Reads snippets and variables into what the page receives, without storing anything. */
export function describeSnippets(source: string, variables: string): { state: UserSnippets; runtime: SnippetRuntime } {
  const runtime = loadSnippets(source)
  const parsed = parseVariables(variables)
  return {
    state: {
      source,
      variables,
      snippets: runtime.snippets,
      variableMap: parsed.variables,
      problems: parsed.problem ? [...runtime.problems, parsed.problem] : runtime.problems
    },
    runtime
  }
}

export interface SnippetStore {
  current(): UserSnippets
  save(source: string, variables: string): Promise<UserSnippets>
  call(index: number, args: SnippetCall): string | false | null
}

export async function openSnippetStore(folder: string): Promise<SnippetStore> {
  const sourceFile = path.join(folder, 'snippets.js')
  const variablesFile = path.join(folder, 'snippet-variables.json')
  let loaded = describeSnippets(await readText(sourceFile), await readText(variablesFile))
  // Saves run one after another, so that the files end up as the last one asked.
  let queue: Promise<unknown> = Promise.resolve()

  return {
    current: () => loaded.state,
    async save(source, variables) {
      const next = describeSnippets(source, variables)
      const write = queue.then(async () => {
        await writeText(sourceFile, source)
        await writeText(variablesFile, variables)
        // Only now, so that a failed save leaves the snippets and their functions as they were.
        loaded = next
      })
      queue = write.catch(() => undefined)
      await write
      return next.state
    },
    call: (index, args) => loaded.runtime.call(index, args)
  }
}

/** Files of a snippets folder, in a stable order, as LaTeX Suite reads them. */
async function filesIn(dir: string): Promise<string[]> {
  const files: string[] = []
  for (const entry of (await fs.readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...(await filesIn(full)))
    else if (entry.isFile()) files.push(full)
  }
  return files
}

/** The snippets of a file or a folder of files, as one array. */
async function readSnippetLocation(location: string): Promise<string> {
  const stat = await fs.stat(location)
  if (!stat.isDirectory()) return fs.readFile(location, 'utf8')
  const parts: string[] = []
  for (const file of await filesIn(location)) {
    const text = await fs.readFile(file, 'utf8')
    if (text.trim() !== '') parts.push(text)
  }
  if (parts.length === 1) return parts[0]
  return `[].concat(\n${parts.map(snippetExpression).join(',\n')}\n)`
}

export class ImportError extends Error {
  constructor(readonly code: 'noSnippets' | 'unreadable') {
    super(code)
  }
}

/**
 * Reads snippets to import: LaTeX Suite's data.json, which holds them as
 * text or names the file or folder in the vault that holds them, or a
 * snippets file itself.
 */
export async function readImport(file: string): Promise<ImportedSnippets> {
  const text = await fs.readFile(file, 'utf8')
  if (path.extname(file).toLowerCase() !== '.json') return { source: text, variables: null, switches: null, file }

  let data: Record<string, unknown>
  try {
    data = JSON.parse(text) as Record<string, unknown>
  } catch {
    throw new ImportError('unreadable')
  }
  // data.json sits in <vault>/.obsidian/plugins/obsidian-latex-suite/.
  const vault = path.resolve(path.dirname(file), '..', '..', '..')
  const fromVault = (location: unknown): Promise<string> | null =>
    typeof location === 'string' && location.trim() !== ''
      ? readSnippetLocation(path.resolve(vault, location.trim()))
      : null

  let source: string | null = null
  if (data.loadSnippetsFromFile === true) source = await (fromVault(data.snippetsFileLocation) ?? Promise.resolve(null))
  if (source === null && typeof data.snippets === 'string') source = data.snippets
  if (source === null) throw new ImportError('noSnippets')

  let variables: string | null = null
  if (data.loadSnippetVariablesFromFile === true) {
    variables = await (fromVault(data.snippetVariablesFileLocation) ?? Promise.resolve(null))
  }
  if (variables === null && typeof data.snippetVariables === 'string') variables = data.snippetVariables

  const switches: SuiteSwitches = {}
  for (const [setting, name] of Object.entries(SUITE_SWITCHES) as [keyof SuiteSwitches, string][]) {
    if (typeof data[name] === 'boolean') switches[setting] = data[name]
  }
  return { source, variables, switches, file }
}
