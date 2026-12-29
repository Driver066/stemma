import type { SyntaxNode, Tree } from '@lezer/common'
import { javaTypeNodes } from './java'
import { parser as javaParser } from '@lezer/java'
import { parser as cppParser } from '@lezer/cpp'
import { parser as pythonParser } from '@lezer/python'
import { notebookLanguage, parseNotebook } from './notebook'

/**
 * Finds the functions defined in Python, C and C++ code, and in the code
 * cells of Jupyter notebooks, with their signature and the documentation
 * written for them: the docstring in Python, the comment just above the
 * definition in C and C++.
 */

export type FunctionLanguage = 'python' | 'c' | 'cpp' | 'java'

export interface FunctionEntry {
  /** The name alone, such as `area`. */
  name: string
  /** The name with the classes or namespaces around it, such as `Circle.area` or `geo::area`. */
  qualifiedName: string
  /** The definition up to its body, on one line: `def area(r: float) -> float`. */
  signature: string
  /** The docstring or comment, without its quote or comment marks and indentation; empty if there is none. */
  doc: string
  /** The line of the definition, counted from 1; in a notebook, within its cell. */
  line: number
  /**
   * The lines the whole definition takes, its decorators or template line
   * and its body included, counted from 1 as `line` is.
   */
  span: { first: number; last: number }
  /** In a notebook, the index of the cell, counted from 0. */
  cell?: number
  language: FunctionLanguage
  parameterTypes?: string[]
  isConstructor?: boolean
}

/** Files bigger than this are not read for functions: they are rarely written by hand. */
export const MAX_FUNCTION_FILE_BYTES = 1_000_000

const LANGUAGE_BY_EXTENSION: Record<string, FunctionLanguage | 'notebook'> = {
  java: 'java',
  py: 'python',
  pyi: 'python',
  ipynb: 'notebook',
  c: 'c',
  h: 'cpp',
  cc: 'cpp',
  cpp: 'cpp',
  cxx: 'cpp',
  hh: 'cpp',
  hpp: 'cpp',
  hxx: 'cpp'
}

/** What kind of file `path` is for the function index, or null if it holds no functions to find. */
export function functionSourceOf(path: string): FunctionLanguage | 'notebook' | null {
  const name = path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1)
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return null
  return LANGUAGE_BY_EXTENSION[name.slice(dot + 1).toLowerCase()] ?? null
}

/** Kinds of file that hold no code, and are seldom the names of folders. */
const PLAIN_FILES = /\.(?:md|markdown|txt|pdf|png|jpe?g|gif|svg|webp|bmp|tiff?|tex|bib|sty|cls|aux|log|toc|out|synctex|gz|zip|json|canvas|csv|tsv|docx?|pptx?|xlsx?|html?|tmp)$/i

/**
 * Whether a change to `paths` can change the functions of the folder, whose
 * indexed files are `indexed`. A folder is told apart from a file only by
 * its name, so a name that could be a folder counts, as does one that held
 * indexed files, such as `pkg.v1` moved away.
 */
export function changesFunctions(paths: readonly string[], indexed: readonly { path: string }[]): boolean {
  return paths.some((path) => {
    if (path === '' || functionSourceOf(path) !== null) return true
    if (indexed.some((file) => file.path.startsWith(`${path}/`))) return true
    const name = path.slice(path.lastIndexOf('/') + 1)
    return !/\.[^.]+$/.test(name) || !PLAIN_FILES.test(name)
  })
}

/** The functions of the file at `path`, whose text is `text`. A notebook that cannot be read has none. */
export function functionsOf(path: string, text: string): FunctionEntry[] {
  const source = functionSourceOf(path)
  if (source === null) return []
  if (source === 'notebook') return notebookFunctions(text)
  if (source === 'java') return javaFunctions(text)
  return source === 'python' ? pythonFunctions(text) : cFunctions(text, source)
}

/** The functions of the code cells of a notebook, each with its cell. */
export function notebookFunctions(text: string): FunctionEntry[] {
  let notebook
  try {
    notebook = parseNotebook(text)
  } catch {
    return []
  }
  const found: FunctionEntry[] = []
  const language = notebookLanguage(notebook)
  notebook.cells.forEach((cell, index) => {
    if (cell.cell_type !== 'code') return
    if (language === 'c' || language === 'cpp') {
      for (const entry of cFunctions(cell.source, language)) found.push({ ...entry, cell: index })
      return
    }
    if (language === 'java') {
      for (const entry of javaFunctions('class StemmaNotebook {\n' + cell.source + '\n}')) {
        found.push({ ...entry, cell: index, qualifiedName: entry.qualifiedName.replace(/^StemmaNotebook\./, ''),
          line: entry.line - 1, span: { first: entry.span.first - 1, last: entry.span.last - 1 } })
      }
      return
    }
    for (const entry of pythonFunctions(cell.source)) found.push({ ...entry, cell: index })
  })
  return found
}

// ---------------------------------------------------------------- Python

export function pythonFunctions(code: string): FunctionEntry[] {
  const tree = pythonParser.parse(code)
  const found: FunctionEntry[] = []
  const lines = lineStarts(code)
  const visit = (node: SyntaxNode, scope: string[]): void => {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      const definition = child.name === 'DecoratedStatement' ? child.getChild('FunctionDefinition') ?? child.getChild('ClassDefinition') : child
      if (!definition) continue
      if (definition.name === 'FunctionDefinition') {
        const nameNode = definition.getChild('VariableName')
        if (!nameNode) continue
        const name = code.slice(nameNode.from, nameNode.to)
        const body = definition.getChild('Body')
        found.push({
          name,
          qualifiedName: [...scope, name].join('.'),
          signature: oneLine(code.slice(definition.from, body ? body.from : definition.to)),
          doc: body ? pythonDocstring(body, code) : '',
          line: lineOf(lines, nameNode.from),
          span: spanOf(code, lines, child.from, definition.to),
          language: 'python'
        })
        if (body) visit(body, [...scope, name])
      } else if (definition.name === 'ClassDefinition') {
        const nameNode = definition.getChild('VariableName')
        const body = definition.getChild('Body')
        if (nameNode && body) visit(body, [...scope, code.slice(nameNode.from, nameNode.to)])
      } else if (isBlock(definition.name)) {
        // Functions defined under `if`, `try`, loops and the like are still the file's own.
        visit(definition, scope)
      }
    }
  }
  visit(tree.topNode, [])
  return found
}

const BLOCKS = new Set(['IfStatement', 'TryStatement', 'WithStatement', 'ForStatement', 'WhileStatement', 'Body'])

function isBlock(name: string): boolean {
  return BLOCKS.has(name)
}

/** The docstring of a body: its first statement, if that is a string alone. */
function pythonDocstring(body: SyntaxNode, code: string): string {
  let first = body.firstChild
  while (first && (first.name === ':' || first.name === 'Comment')) first = first.nextSibling
  if (!first || first.name !== 'ExpressionStatement') return ''
  const string = first.firstChild
  if (!string || string.name !== 'String' || string.nextSibling) return ''
  return cleanDoc(unquote(code.slice(string.from, string.to)))
}

/** The text of a Python string literal, without its prefix and quotes, with the common escapes read. */
export function unquote(literal: string): string {
  const match = /^([rRuUbBfF]*)("""|'''|"|')([\s\S]*?)\2$/.exec(literal)
  if (!match) return literal
  const raw = /r/i.test(match[1])
  const text = match[3]
  if (raw) return text
  return text.replace(/\\(\\|n|t|"|'|\n)/g, (_, escaped: string) =>
    escaped === 'n' ? '\n' : escaped === 't' ? '\t' : escaped === '\n' ? '' : escaped
  )
}

/**
 * A docstring as `inspect.cleandoc` gives it: the indentation the lines
 * after the first share is taken away, and blank lines at the ends.
 */
export function cleanDoc(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n')
  const indents = lines
    .slice(1)
    .filter((line) => line.trim() !== '')
    .map((line) => line.length - line.trimStart().length)
  const common = indents.length > 0 ? Math.min(...indents) : 0
  const cleaned = [lines[0].trim(), ...lines.slice(1).map((line) => line.slice(common).trimEnd())]
  while (cleaned.length > 0 && cleaned[0] === '') cleaned.shift()
  while (cleaned.length > 0 && cleaned[cleaned.length - 1] === '') cleaned.pop()
  return cleaned.join('\n')
}

// ---------------------------------------------------------------- C and C++

const JAVA_MEMBERS = new Set(['MethodDeclaration', 'ConstructorDeclaration', 'CompactConstructorDeclaration'])

function javaParameters(node: SyntaxNode, code: string): { type: string; name: string }[] {
  const params = node.getChild('FormalParameters') ?? (node.name === 'CompactConstructorDeclaration' ? node.parent?.parent?.getChild('RecordHeader') : null)
  const found: { type: string; name: string }[] = []
  for (let param = params?.firstChild; param; param = param.nextSibling) {
    const name = param.getChild('Definition') ?? param.getChild('VariableDeclarator')?.getChild('Definition')
    if (!name) continue
    const start = param.getChild('Modifiers')?.to ?? param.from
    const type = (code.slice(start, name.from) + code.slice(name.to, param.to)).replace(/\s+/g, '')
    found.push({ type, name: code.slice(name.from, name.to) })
  }
  return found
}

function javadoc(text: string): string {
  const tick = String.fromCharCode(96)
  // DocBody displays Examples as literal text. Keep inline Markdown out of that section.
  return text.split(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi).map((part, index) => {
    if (index % 2) {
      const example = part.trim().replace(/^\{@(?:code|literal)\s+([\s\S]*)\}$/, '$1').trim()
      return '\n\nExamples:\n' + example + '\n'
    }
    return part.replace(/\{@(?:code|literal)\s+([^}]+)\}/g, (_, body: string) => tick + body + tick)
    .replace(/\{@link(?:plain)?\s+([^\s}]+)(?:\s+([^}]+))?\}/g,
      (_, ref: string, label: string) => (label ? label + ' ' : '') + tick + ref.replace(/^#/, '') + tick)
    .replace(/<p\s*\/?>/gi, '\n\n')
  }).join('')
}

export function javaFunctions(code: string): FunctionEntry[] {
  const lines = lineStarts(code)
  const entries: FunctionEntry[] = []
  const scope: string[] = []
  javaParser.parse(code).iterate({
    enter(ref) {
      const node = ref.node
      if (javaTypeNodes.has(node.name)) {
        const name = node.getChild('Definition')
        scope.push(name ? code.slice(name.from, name.to) : '')
      }
      if (!JAVA_MEMBERS.has(node.name)) return
      const name = node.getChild('Definition')
      if (!name) return
      const written = code.slice(name.from, name.to)
      const body = node.getChild('Block') ?? node.getChild('ConstructorBody')
      const params = javaParameters(node, code)
      let signature = oneLine(code.slice(node.from, body?.from ?? node.to)).replace(/;$/, '')
      if (node.name === 'CompactConstructorDeclaration') signature += '(' + params.map((p) => p.type + ' ' + p.name).join(', ') + ')'
      entries.push({
        language: 'java', name: written, qualifiedName: [...scope, written].filter(Boolean).join('.'),
        signature, parameterTypes: params.map((p) => p.type), isConstructor: node.name !== 'MethodDeclaration',
        doc: javadoc(commentAbove(node, code)), line: lineOf(lines, name.from), span: spanOf(code, lines, node.from, node.to)
      })
      return false
    },
    leave(ref) {
      if (javaTypeNodes.has(ref.name)) scope.pop()
    }
  })
  return entries
}

/** Offer the missing comment above a member, preserving its indentation and annotations. */
export function javaDocStub(code: string, pos: number): { from: number; insert: string; cursor: number } | null {
  let node: SyntaxNode | null = javaParser.parse(code).resolveInner(pos, 1)
  while (node && !JAVA_MEMBERS.has(node.name)) node = node.parent
  if (!node || commentAbove(node, code)) return null
  const from = code.lastIndexOf('\n', node.from - 1) + 1
  const indent = code.slice(from, node.from)
  if (indent.trim()) return null
  const tags: string[] = []
  for (const param of node.getChild('TypeParameters')?.getChildren('TypeParameter') ?? []) {
    const name = param.getChild('Definition')
    if (name) tags.push('@param <' + code.slice(name.from, name.to) + '>')
  }
  for (const param of javaParameters(node, code)) tags.push('@param ' + param.name)
  if (node.name === 'MethodDeclaration' && !node.getChild('void')) tags.push('@return')
  const errors = node.getChild('Throws')
  if (errors) for (const name of code.slice(errors.from + 6, errors.to).split(',')) tags.push('@throws ' + name.trim())
  const head = indent + '/**\n' + indent + ' * '
  const insert = head + '\n' + tags.map((tag) => indent + ' * ' + tag + '\n').join('') + indent + ' */\n'
  return { from, insert, cursor: from + head.length }
}

// Strip just the declarator's name. Identifiers in template arguments,
// array bounds and defaults are not parameter names. Recurse into callbacks.
function cppTypes(declarator: SyntaxNode, code: string): string[] {
  const types: string[] = []
  const params = declarator.getChild('ParameterList')
  function identifier(node: SyntaxNode): SyntaxNode | null {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.name === 'Identifier') return child
      if (child.name.endsWith('Declarator')) return identifier(child)
    }
    return null
  }
  function typeOf(param: SyntaxNode): string {
    const name = identifier(param)
    const end = param.name === 'OptionalParameterDeclaration' && param.lastChild ? param.lastChild.from : param.to
    const edits: { from: number; to: number; text: string }[] = []
    if (name) edits.push({ from: name.from, to: name.to, text: '' })
    function callbacks(node: SyntaxNode): void {
      for (let child = node.firstChild; child && child.from < end; child = child.nextSibling) {
        if (child.name.endsWith('Declarator')) callbacks(child)
        if (child.name !== 'ParameterList') continue
        for (let arg = child.firstChild; arg; arg = arg.nextSibling) {
          if (arg.name.endsWith('ParameterDeclaration')) {
            edits.push({ from: arg.from, to: arg.to, text: typeOf(arg) })
          }
        }
      }
    }
    callbacks(param)
    let value = code.slice(param.from, end)
    for (const edit of edits.sort((a, b) => b.from - a.from)) {
      value = value.slice(0, edit.from - param.from) + edit.text + value.slice(edit.to - param.from)
    }
    return value.replace(/\s*=\s*$/, '').trim()
  }
  for (let param = params?.firstChild; param; param = param.nextSibling) {
    if (param.name.endsWith('ParameterDeclaration')) types.push(typeOf(param))
  }
  if (params && /(?:\(|,)\s*\.\.\.\s*\)$/.test(code.slice(params.from, params.to))) types.push('...')
  return types.length === 1 && types[0] === 'void' ? [] : types
}

export function cFunctions(code: string, language: 'c' | 'cpp'): FunctionEntry[] {
  const tree: Tree = cppParser.parse(code)
  const found: FunctionEntry[] = []
  const lines = lineStarts(code)
  const visit = (node: SyntaxNode, scope: string[]): void => {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      // A template's comment sits above the `template` line.
      const outer = child
      const definition = child.name === 'TemplateDeclaration' ? (child.getChild('FunctionDefinition') ?? child) : child
      if (definition.name === 'FunctionDefinition') {
        const declarator = functionDeclarator(definition)
        const nameNode = declarator && nameOf(declarator)
        if (!declarator || !nameNode) continue
        const written = code.slice(nameNode.from, nameNode.to).replace(/\s+/g, '')
        const parts = written.split('::')
        const body = definition.getChild('CompoundStatement') ?? definition.getChild('FunctionTryBlock')
        found.push({
          name: parts[parts.length - 1],
          qualifiedName: [...scope, written].join('::'),
          ...(language === 'cpp' && { parameterTypes: cppTypes(declarator, code) }),
          signature: oneLine(code.slice(outer.from, body ? body.from : definition.to)),
          doc: commentAbove(outer, code),
          line: lineOf(lines, nameNode.from),
          span: spanOf(code, lines, outer.from, definition.to),
          language
        })
      } else if (definition.name === 'NamespaceDefinition') {
        const name = definition.getChild('NamespaceIdentifier') ?? definition.getChild('Identifier')
        const body = definition.getChild('CompoundStatement') ?? definition.getChild('DeclarationList')
        if (body) visit(body, name ? [...scope, code.slice(name.from, name.to)] : scope)
      } else if (definition.name === 'ClassSpecifier' || definition.name === 'StructSpecifier') {
        visitClass(definition, scope)
      } else if (definition.name === 'Declaration' || definition.name === 'TemplateDeclaration' || definition.name === 'LinkageSpecification') {
        // `struct A { ... };` is a declaration, and `extern "C" { ... }` holds definitions.
        for (let inner = definition.firstChild; inner; inner = inner.nextSibling) {
          if (inner.name === 'ClassSpecifier' || inner.name === 'StructSpecifier') visitClass(inner, scope)
          else if (inner.name === 'DeclarationList') visit(inner, scope)
        }
      }
    }
  }
  const visitClass = (node: SyntaxNode, scope: string[]): void => {
    const name = node.getChild('TypeIdentifier')
    const fields = node.getChild('FieldDeclarationList')
    if (fields) visit(fields, name ? [...scope, code.slice(name.from, name.to)] : scope)
  }
  visit(tree.topNode, [])
  return found
}

/** The declarator that holds a function's name and parameters, through pointers and parentheses. */
function functionDeclarator(node: SyntaxNode): SyntaxNode | null {
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.name === 'CompoundStatement' || child.name === 'FunctionTryBlock') return null
    if (child.name === 'FunctionDeclarator') return innermost(child)
    if (/Declarator$/.test(child.name)) {
      const inner = functionDeclarator(child)
      if (inner) return inner
    }
  }
  return null
}

/** In `(*f(void))(int)` the function is `f`: the declarator inside the outer one. */
function innermost(declarator: SyntaxNode): SyntaxNode {
  const first = declarator.firstChild
  if (first && /Declarator$/.test(first.name)) {
    const inner = first.name === 'FunctionDeclarator' ? first : functionDeclarator(first)
    if (inner) return innermost(inner)
  }
  return declarator
}

const NAME_NODES = new Set(['Identifier', 'FieldIdentifier', 'ScopedIdentifier', 'DestructorName', 'OperatorName', 'ScopedFieldIdentifier', 'TemplateFunction'])

function nameOf(declarator: SyntaxNode): SyntaxNode | null {
  for (let child = declarator.firstChild; child; child = child.nextSibling) {
    if (NAME_NODES.has(child.name)) return child
    if (child.name === 'ParameterList') return null
  }
  return null
}

/**
 * The comment written just above a definition, with nothing but space
 * between: a block comment, or a run of line comments.
 */
function commentAbove(node: SyntaxNode, code: string): string {
  const comments: SyntaxNode[] = []
  let end = node.from
  for (let previous = node.prevSibling; previous; previous = previous.prevSibling) {
    if (previous.name !== 'LineComment' && previous.name !== 'BlockComment') break
    const between = code.slice(previous.to, end)
    // A blank line, or anything but space, ends the comment that belongs to the definition.
    if (/\S/.test(between) || (between.match(/\n/g)?.length ?? 0) > 1) break
    comments.unshift(previous)
    end = previous.from
    if (previous.name === 'BlockComment') break
  }
  if (comments.length === 0) return ''
  return cleanDoc(comments.map((comment) => uncomment(code.slice(comment.from, comment.to))).join('\n'))
}

/** A comment's text without its marks: line comment slashes, or the block comment marks and the stars down its side. */
function uncomment(comment: string): string {
  if (comment.startsWith('//')) return comment.replace(/^\/\/[/!]?\s?/, '')
  const inner = comment.replace(/^\/\*[*!]?/, '').replace(/\*+\/$/, '')
  const lines = inner.split('\n')
  const starred = lines.slice(1).every((line) => line.trim() === '' || /^\s*\*/.test(line))
  return (starred ? lines.map((line, index) => (index === 0 ? line : line.replace(/^\s*\*\s?/, ''))) : lines).join('\n')
}

// ---------------------------------------------------------------- Text

function lineStarts(text: string): number[] {
  const starts = [0]
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1)
  return starts
}

/** The lines from `from` to `to` in `code`, counted from 1, without the blank lines at the end. */
function spanOf(code: string, starts: number[], from: number, to: number): { first: number; last: number } {
  while (to > from && /\s/.test(code[to - 1])) to--
  const first = lineOf(starts, from)
  return { first, last: Math.max(first, lineOf(starts, Math.max(from, to - 1))) }
}

function lineOf(starts: number[], position: number): number {
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (starts[middle] <= position) low = middle
    else high = middle - 1
  }
  return low + 1
}

/** Code over several lines as one line, with runs of space made one. */
function oneLine(text: string): string {
  return text
    .replace(/\s*(?:\/\/[^\n]*|#[^\n]*)?\n\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/,\s*\)/g, ')')
    .trim()
    .replace(/:$/, '')
    .trim()
}

/** A skeleton for a C/C++ definition, directly above any template line. */
export function doxygenStub(code: string, pos: number): { from: number; insert: string; cursor: number } | null {
  let node: SyntaxNode | null = cppParser.parse(code).resolveInner(pos, 1)
  while (node && node.name !== 'FunctionDefinition') node = node.parent
  if (!node) return null
  const outer = node.parent?.name === 'TemplateDeclaration' ? node.parent : node
  const declarator = functionDeclarator(node)
  if (!declarator || !nameOf(declarator) || commentAbove(outer, code)) return null
  const from = code.lastIndexOf('\n', outer.from - 1) + 1
  const indent = code.slice(from, outer.from)
  if (indent.trim()) return null
  const tags: string[] = []
  function parameterName(param: SyntaxNode): SyntaxNode | null {
    for (let child = param.firstChild; child; child = child.nextSibling) {
      if (child.name === 'Identifier') return child
      if (child.name.endsWith('Declarator')) return parameterName(child)
    }
    return null
  }
  const templates = outer.getChild('TemplateParameterList')
  for (let param = templates?.firstChild; param; param = param.nextSibling) {
    if (!param.name.endsWith('ParameterDeclaration')) continue
    const name = param.name.endsWith('TypeParameterDeclaration') ? param.getChild('TypeIdentifier') : parameterName(param)
    if (name) tags.push('@tparam ' + code.slice(name.from, name.to))
  }
  const params = declarator.getChild('ParameterList')
  for (let param = params?.firstChild; param; param = param.nextSibling) {
    if (!param.name.endsWith('ParameterDeclaration')) continue
    const name = parameterName(param)
    if (name) tags.push('@param ' + code.slice(name.from, name.to))
  }
  const result = code.slice(node.from, declarator.from).replace(/\b(?:static|inline|constexpr|virtual|explicit|friend|consteval)\b/g, '').trim()
  const trailing = code.slice(params?.to ?? declarator.to, declarator.to)
  if (result && result !== 'void' && !/->\s*void\s*$/.test(trailing)) tags.push('@return')
  const head = indent + '/**\n' + indent + ' * @brief '
  const insert = head + '\n' + tags.map((tag) => indent + ' * ' + tag + '\n').join('') + indent + ' */\n'
  return { from, insert, cursor: from + head.length }
}
