import { promises as fs, constants } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ToolChoice, ToolInfo } from '../shared/run'

const windows = process.platform === 'win32'
const javac = windows ? 'javac.exe' : 'javac'

/** Select a whole installation, never javac from one PATH entry and java from another. */
async function installation(candidate: string): Promise<ToolChoice | null> {
  if (!path.isAbsolute(candidate)) return null
  try {
    const real = await fs.realpath(candidate)
    const home = path.basename(real).toLowerCase() === javac ? path.dirname(path.dirname(real)) : real
    const [release] = await Promise.all([
      fs.readFile(path.join(home, 'release'), 'utf8'),
      ...[javac, windows ? 'java.exe' : 'java'].map(async (name) => {
        const file = path.join(home, 'bin', name)
        if (!(await fs.stat(file)).isFile()) throw new Error(name)
        await fs.access(file, windows ? constants.F_OK : constants.X_OK)
      })
    ])
    const version = /^JAVA_VERSION="([^"]+)"/m.exec(release)?.[1]
    return version ? { path: home, version: 'JDK ' + version, aliases: [candidate] } : null
  } catch {
    return null
  }
}

async function candidates(env: NodeJS.ProcessEnv): Promise<string[]> {
  const home = os.homedir()
  const roots = [
    path.join(home, '.sdkman/candidates/java'), path.join(home, '.jdks'),
    ...(windows ? ['Eclipse Adoptium', 'Java', 'Microsoft', 'Amazon Corretto', 'Zulu'].map((vendor) => path.join(env.ProgramFiles || 'C:\\Program Files', vendor))
      : ['/usr/lib/jvm', '/Library/Java/JavaVirtualMachines', path.join(home, 'Library/Java/JavaVirtualMachines'), '/opt/homebrew/opt', '/usr/local/opt'])
  ]
  const folders = await Promise.all(roots.map(async (root) => {
    const names = await fs.readdir(root).catch(() => [] as string[])
    return names.sort((a, b) => b.localeCompare(a, 'en', { numeric: true })).flatMap((n) => {
      if (root.endsWith('/opt')) return n.startsWith('openjdk') ? [path.join(root, n, 'libexec/openjdk.jdk/Contents/Home')] : []
      return [path.join(root, n, n.endsWith('.jdk') ? 'Contents/Home' : '')]
    })
  }))
  return [env.JAVA_HOME ?? '', ...(env.PATH ?? '').split(path.delimiter).map((dir) => path.join(dir, javac)), ...folders.flat()]
}

export async function jdks(env: NodeJS.ProcessEnv): Promise<ToolChoice[]> {
  const found = await Promise.all((await candidates(env)).map(installation))
  const choices = new Map<string, ToolChoice>()
  for (const item of found) {
    if (!item) continue
    const existing = choices.get(item.path)
    if (existing) existing.aliases.push(...item.aliases)
    else choices.set(item.path, item)
  }
  return [...choices.values()]
}

export async function findJdk(configured: string, env: NodeJS.ProcessEnv): Promise<ToolInfo> {
  const wanted = configured.trim().replace(/^~(?=[\\/])/, os.homedir())
  const choice = wanted ? await installation(wanted) : (await jdks(env))[0]
  return { command: wanted || 'JDK (java + javac)', path: choice?.path ?? null, version: choice?.version ?? null }
}
