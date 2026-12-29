import type { Text } from '@codemirror/state'
import { syntaxTree } from '@codemirror/language'
import type { EditorView } from '@codemirror/view'
import { isolateHistory } from '@codemirror/commands'
import { embeddedCodeItems, type CodeContext } from '../../../shared/codeMenu'
import type { MenuContext } from '../../../shared/languageMenu'
import { isJShellScript, type RunLanguage } from '../../../shared/run'
import { editingStyle, isReadingMode, type EditingMode } from '../../../shared/settings'
import { parentDir } from '../../../shared/paths'
import { javaSnippet, javaSnippetPath, unwrapJava } from '../../../shared/javaSnippet'
import { getSettings, subscribeSettings } from '../settings'
import { subscribeDetails } from '../statusDetails'
import { sendCode } from '../drafts/send'
import { draftIsInFront } from '../drafts/markdownDraft'
import { notices, toasts } from '../fileOps'
import { t } from '../i18n'
import { docsNameAt, formatBlock, formatWith, lookUpName, menuLanguageOf, openDocs } from '../languageCommands'
import { startRun } from '../run/runs'
import { recordCommand } from '../exercises/facts'
import { selectedBlock, stripper, type CodeBlock } from './codeRun'
import { commentChange } from './editorKeymap'
import { embeddedCode, magicLines } from './embeddedCode'
import { findReferences, goToDefinitionAt } from './codeIntelligence'
import { onServersChange, serverCapabilities } from './languageServer'
import { cellStyle } from './modes'
import { documentInPanel, subscribeStatus, type OpenDocument, type NotebookMenuTarget } from './registry'

const probes = new Map<string, { at: number; result: CodeContext['formatter'] }>()
const changes = new Set<() => void>()
export function menuChanged(): void {
  for (const listener of changes) listener()
}

const magics = new WeakMap<Text, Set<number>>()
function magicsOf(doc: Text): Set<number> {
  let result = magics.get(doc)
  if (!result) {
    result = magicLines(doc.toString().split('\n'))
    magics.set(doc, result)
  }
  return result
}

function formatter(language: RunLanguage): CodeContext['formatter'] {
  if (language === 'java') return serverCapabilities('java')?.documentFormattingProvider ? 'ready' : 'missing'
  const kind = language === 'python' ? 'python' : 'cpp'
  const settings = getSettings()
  const key = kind === 'python' ? JSON.stringify([settings.pythonFormatter, settings.pythonPath]) : kind
  const previous = probes.get(key)
  if (previous && Date.now() - previous.at < 60_000) return previous.result
  const probe = { at: Date.now(), result: 'checking' as CodeContext['formatter'] }
  probes.set(key, probe)
  void window.stemma.code.formatterAvailable(kind).catch(() => false).then((ready) => {
    probe.result = ready ? 'ready' : 'missing'
    menuChanged()
  })
  return probe.result
}

export interface CodeTarget {
  view: EditorView
  path: string
  block: CodeBlock | null
  name: string
  context: CodeContext
  notebook?: NotebookMenuTarget
  current(): boolean
}

/** Capture the editor, immutable document and selection used to generate a command. */
export function codeTarget(view: EditorView, path: string, notebook?: NotebookMenuTarget, valid?: () => boolean): CodeTarget | null {
  const { state } = view
  if (notebook?.cell?.cell_type === 'raw') return null
  const cell = notebook?.cell?.cell_type === 'code'
  const block = cell ? null : selectedBlock(state)
  const language = cell ? notebook.language : block?.language
  if (!language) return null
  const scope = cell ? 'cell' : notebook ? 'example' : 'block'
  const readOnly = state.readOnly || !!notebook?.readOnly
  const { doc, selection } = state
  const magic = cell && language === 'python' ? magicsOf(doc) : null
  const { head, from } = selection.main
  const token = syntaxTree(state).resolveInner(from, 1)
  const literal = /Comment|String|CharLiteral/.test(token.name)
  const raw = literal ? '' : docsNameAt(state, language === 'c' ? 'cpp' : language)
  const name = /^[\p{ID_Start}_$][\p{ID_Continue}$]*(?:(?:\.|::)[\p{ID_Start}_$][\p{ID_Continue}$]*)*$/u.test(raw) &&
    !magic?.has(doc.lineAt(selection.main.head).number - 1) ? raw : ''
  const caps = scope !== 'example' && name ? serverCapabilities(language === 'c' ? 'cpp' : language) : null
  // A running server for a different editor does not imply this position maps into a virtual file.
  const mapped = caps && state.facet(embeddedCode)(state, head)?.toServer(head)
  const context: CodeContext = {
    scope, language, symbol: !!name, readOnly,
    definition: !!mapped && !!caps?.definitionProvider, references: !!mapped && !!caps?.referencesProvider,
    formatter: readOnly || scope === 'example' ? 'missing' : magic?.size ? 'magic' : formatter(language),
    canInsert: scope === 'example' && notebook?.language === language && !!block?.code.trim()
  }
  return {
    view, path, block, context, name, notebook,
    current: () => view.dom.isConnected && view.state.doc === doc && selection.eq(view.state.selection) &&
      view.state.readOnly === state.readOnly && (!valid || valid())
  }
}

/** Comment the code itself, after stripping any quote/list markers. */
function commentBlock(view: EditorView, block: CodeBlock): void {
  const { doc, selection } = view.state
  const { from, to } = selection.main
  const strip = stripper(block.prefix)
  const marker = block.language === 'python' ? '#' : '//'
  const lines: { pos: number; remove: number }[] = []
  for (let n = doc.lineAt(from).number; n <= doc.lineAt(to).number; n++) {
    const line = doc.line(n)
    if (line.from === to && to > from) break
    const text = strip(line.text).trimStart()
    if (!text && !selection.main.empty) continue
    const rest = text.slice(marker.length)
    const remove = text.startsWith(marker) ? marker.length + Number(rest.startsWith(' ')) : 0
    lines.push({ pos: line.to - text.length, remove })
  }
  const remove = lines.every((line) => line.remove > 0)
  view.dispatch({
    changes: lines.map((line) => ({ from: line.pos, to: line.pos + (remove ? line.remove : 0), insert: remove ? '' : marker + ' ' })),
    userEvent: 'input.comment'
  })
}

async function formatCell(target: CodeTarget): Promise<void> {
  const { view, path, context } = target
  const { language } = context
  const original = view.state.doc.toString()
  if (!original.trim()) return
  const unit = language === 'java' ? javaSnippet(original.trimEnd()) : null
  const dir = parentDir(path)
  const extension = language === 'python' ? 'py' : language
  const file = unit ? javaSnippetPath(path + '.format', target.notebook!.index + 1, unit.file)
    : (dir ? dir + '/' : '') + 'stemma-cell.' + extension
  const result = await formatWith(language === 'c' ? 'cpp' : language, unit?.text ?? original, file, false)
  if (!result || !target.current()) return
  const formatted = unit?.wrapped ? unwrapJava(result.text) : result.text
  if (!formatted?.trim()) return
  const insert = formatted.replace(/\r\n?/g, '\n').replace(/\n+$/, '') + (original.endsWith('\n') ? '\n' : '')
  if (insert !== original) {
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert },
      annotations: isolateHistory.of('full'), userEvent: 'input.format'
    })
  }
  toasts.publish(t('langMenu.format.done', { tool: result.tool }))
}

export function runCodeCommand(target: CodeTarget, command: string): void {
  const { view, context, name, block, notebook, path } = target
  const { language } = context
  if (!target.current()) return
  const action = embeddedCodeItems(context, t, window.stemma.platform).find((item) => item.kind === 'item' && item.command === command)
  if (action?.kind !== 'item' || action.enabled === false) return
  view.focus()
  switch (command) {
    case 'lang:code:lookup': {
      const code = block?.code ?? (notebook?.precedingCode() ?? '') + '\n' + view.state.sliceDoc(0, view.state.selection.main.to)
      return lookUpName(name, language, code)
    }
    case 'lang:code:docs': return openDocs(language)
    case 'lang:code:definition':
      void goToDefinitionAt(view, view.state.selection.main.head, target.current).then((found) => {
        if (!found && target.current()) notices.publish(t('codeMenu.noDefinition'))
      })
      return
    case 'lang:code:references': void findReferences(view, target.current); return
    case 'lang:code:format':
      if (block) void formatBlock(path, { view, block, current: target.current })
      else void formatCell(target)
      return
    case 'lang:code:comment': {
      if (block) return commentBlock(view, block)
      const spec = commentChange(view.state)
      if (spec) view.dispatch(spec)
      return
    }
    case 'lang:code:send': if (block) sendCode(block.code, language); return
    case 'lang:code:copy': if (block) void navigator.clipboard.writeText(block.code); return
    case 'lang:code:insert': if (block) notebook?.insert(block.code.replace(/\n$/, '')); return
    case 'lang:code:run':
    case 'lang:code:check': {
      if (!block || notebook) return
      const action = command === 'lang:code:run' ? 'run' : 'check'
      recordCommand(action, path)
      void startRun({ language, action, source: { kind: 'block', note: path, line: block.codeLine, code: block.code } })
    }
  }
}

function inDraft(): boolean {
  return draftIsInFront() || !!document.activeElement?.closest('.draft-code-editor')
}

/** The same guard works when a native popup has temporarily taken keyboard focus. */
function targetFor(document: OpenDocument): CodeTarget | null {
  const view = document.view?.()
  const cell = document.notebookMenu?.()
  if (!view || (cell && !cell.editing) || inDraft()) return null
  const path = document.path
  return codeTarget(view, path, cell, () => {
    if (inDraft() || document.path !== path || document.view?.() !== view || document.closing || document.active?.() === false) return false
    if (!cell) return true
    const now = document.notebookMenu?.()
    return now?.cell?.id === cell.cell?.id && now?.editing === true && now.language === cell.language && now.readOnly === cell.readOnly
  })
}

export function runEmbeddedCommand(tab: string | null, path: string | null, command: string): void {
  const document = tab && documentInPanel(tab)
  if (!document || document.path !== path) return
  const target = targetFor(document)
  if (target) runCodeCommand(target, command)
}

/** Recompute on editor changes, but rebuild the native menus only on changes of target or available actions. */
export function followMenu(path: string | null, tab: string | null, mode: EditingMode): () => void {
  const language = menuLanguageOf(path)
  let previous = ''
  let previousView: EditorView | undefined
  let previousBlock: number | undefined
  let previousCell: string | undefined
  let pending = false
  let disposed = false
  function refresh(): void {
    pending = false
    if (disposed) return
    const context: MenuContext = { language, mode: language === 'markdown' || language === 'notebook' ? mode : null }
    if (language === 'java' && path) context.jshellScript = isJShellScript(path)
    if (tab && (language === 'markdown' || language === 'notebook')) {
      const doc = documentInPanel(tab)
      const view = doc?.view?.()
      const nb = doc?.notebookMenu?.()
      if (nb) {
        context.javaNotebook = nb.language === 'java'
        context.nativeNotebook = nb.language === 'c' || nb.language === 'cpp' ? nb.language : undefined
        context.unknownKernel = !nb.language
        context.cell = nb.cell?.cell_type
        if (nb.cell?.cell_type === 'markdown' && nb.editing && !isReadingMode(mode) && view && !view.state.readOnly) {
          context.cellStyle = view.state.facet(cellStyle)[0]?.style ?? editingStyle(mode)
        }
      }
      const target = doc && targetFor(doc)
      if (target && (!isReadingMode(mode) || target.context.readOnly)) context.code = target.context
      else if (language === 'markdown' && view && !isReadingMode(mode) && !inDraft() && view.state.selection.main.empty) {
        context.onRunnableFence = !!selectedBlock(view.state, true)?.language
      }
      if (view !== previousView || previousBlock !== target?.block?.from || previousCell !== nb?.cell?.id) {
        previousView = view
        previousBlock = target?.block?.from
        previousCell = nb?.cell?.id
        serial++
      }
      context.target = serial
    }
    const signature = JSON.stringify(context)
    if (previous !== signature) {
      previous = signature
      window.stemma.menu.setContext(context)
    }
  }
  function changed(): void {
    if (!pending) {
      pending = true
      queueMicrotask(refresh)
    }
  }
  serial++
  refresh()
  changes.add(changed)
  // A scratchpad can take the focus without a change of document or selection.
  document.addEventListener('focusin', changed)
  const stop = [subscribeDetails(changed), subscribeStatus(changed), subscribeSettings(changed), onServersChange(changed)]
  return () => {
    disposed = true
    changes.delete(changed)
    document.removeEventListener('focusin', changed)
    stop.forEach((off) => off())
  }
}
let serial = 0
