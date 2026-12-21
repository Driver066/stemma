import { parser } from '@lezer/java'
import type { SyntaxNode } from '@lezer/common'
import type { RunAction, Step } from './run'

export interface JavaSource {
  packageName: string
  types: string[]
  publicType?: string
  entries: string[]
}

export const javaTypeNodes = new Set(['ClassDeclaration', 'InterfaceDeclaration', 'RecordDeclaration', 'EnumDeclaration', 'AnnotationTypeDeclaration'])

/** Only declarations count. Words in comments, strings and nested methods do not name the file. */
export function javaSource(text: string): JavaSource {
  const result: JavaSource = { packageName: '', types: [], entries: [] }
  const read = (node: SyntaxNode | null): string => node ? text.slice(node.from, node.to) : ''
  for (let node = parser.parse(text).topNode.firstChild; node; node = node.nextSibling) {
    if (node.name === 'PackageDeclaration') {
      const name = read(node.getChild('ScopedIdentifier') ?? node.getChild('Identifier')).replace(/\s/g, '')
      if (/^[\p{ID_Start}_$][\p{ID_Continue}$.]*$/u.test(name) && !name.includes('..')) result.packageName = name
    }
    if (!javaTypeNodes.has(node.name)) continue
    const name = read(node.getChild('Definition'))
    if (!name || !/^[\p{ID_Start}_$][\p{ID_Continue}$]*$/u.test(name)) continue
    result.types.push(name)
    if (node.getChild('Modifiers')?.getChild('public')) result.publicType = name
    for (let body = node.firstChild; body; body = body.nextSibling) {
      if (!body.name.endsWith('Body')) continue
      const members = body.getChild('EnumBodyDeclarations') ?? body
      for (const method of members.getChildren('MethodDeclaration')) {
        if (read(method.getChild('Definition')) !== 'main' || !method.getChild('void') || method.getChild('Modifiers')?.getChild('private')) continue
        const args = read(method.getChild('FormalParameters')).replace(/\s+/g, '')
        if (/^\((?:(?:final)?(?:java\.lang\.)?String(?:(?:\[\]|\.\.\.)[\p{ID_Continue}$]+|[\p{ID_Continue}$]+\[\]))?\)$/u.test(args)) {
          result.entries.push(name)
          break
        }
      }
    }
  }
  return result
}

/** Paths here are relative to the open folder and use forward slashes. */
export function javaRoot(file: string, packageName: string): string {
  const dir = file.split('/').slice(0, -1)
  const parts = packageName ? packageName.split('.') : []
  if (parts.length > dir.length || parts.some((p, i) => dir[dir.length - parts.length + i] !== p)) return dir.join('/')
  return dir.slice(0, dir.length - parts.length).join('/')
}

export function javaEntry(source: JavaSource, file: string): string {
  return source.entries[0] ?? source.publicType ?? source.types[0] ?? file.split('/').pop()!.replace(/\.java$/i, '')
}

/** javac expands @files in its VM. A UTF-8 @file avoids the Windows launcher's ANSI conversion. */
export function javacArguments(args: readonly string[]): string {
  return args.map((arg) => '"' + arg.replace(/["\\]/g, '\\$&') + '"').join('\n') + '\n'
}

/** Build into a fresh directory even for Check. Never load annotation processors implicitly. */
export function javaSteps(options: {
  home: string
  file: string
  out: string
  sourcePath: string
  libraries: string
  main: string
  windows: boolean
  action: RunAction
}): Step[] {
  const { home, file, out, libraries, sourcePath, windows, action, main } = options
  const executable = (name: string): string => home + (windows ? '\\bin\\' + name + '.exe' : '/bin/' + name)
  const cp = libraries ? out + (windows ? ';' : ':') + libraries : out
  const steps: Step[] = [{
    command: executable('javac'),
    args: ['-encoding', 'UTF-8', '-proc:none', '-d', out, '-classpath', cp, '-sourcepath', sourcePath, file]
  }]
  if (action === 'run') steps.push({ command: executable('java'), args: ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-Dstderr.encoding=UTF-8', '-cp', cp, main] })
  return steps
}
