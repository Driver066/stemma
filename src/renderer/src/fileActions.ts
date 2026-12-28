import { workspaceFileUrl } from '../../shared/api'
import type { MenuCommand } from '../../shared/api'
import { isDrawing, isTextNote } from '../../shared/drawing'
import type { MessageKey } from '../../shared/i18n'
import { isTexFile } from '../../shared/latex'
import { isBinaryStructure, isImage, isStructureFile, wikiTargetFor } from '../../shared/links'
import { isJShellScript, runLanguageOfFile } from '../../shared/run'
import { actions } from './actions'
import type { Action } from './actions'
import { documentAt, type RevealTarget } from './editor/registry'
import { diskChanges, openPath, openPathInView, revealInTree, tabsHandle } from './fileOps'
import { recognizeFormula } from './formulaOcr/request'
import { t } from './i18n'
import { fileVersion, workspaceFiles } from './links/fileIndex'
import { fileCommands } from './pageCommands'
import { isToolFile } from './pdfTools/images'
import { openSavedPages } from './pdfTools/open'

export function canKeepHistory(path: string): boolean {
  return !isImage(path) && !isBinaryStructure(path) && !/\.(pdf|heic|heif|zip|docx?|xlsx?|pptx?|mp[34]|wav|mov|exe|bin|woff2?|ttf|pyc|o|gz)$/i.test(path)
}

export function copyWiki(path: string, embed = false): Promise<void> {
  return navigator.clipboard.writeText((embed ? '!' : '') + '[[' + wikiTargetFor(path, workspaceFiles()) + ']]')
}

async function duplicate(path: string): Promise<void> {
  const copy = await window.stemma.fs.duplicate(path)
  diskChanges.publish([copy])
  revealInTree(copy, 'file', true)
}

export async function recognizeImage(url: string): Promise<void> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(response.statusText)
  const image = await response.blob()
  recognizeFormula({ kind: 'picture', data: new Uint8Array(await image.arrayBuffer()), type: image.type })
}

export function openBeside(path: string, target?: RevealTarget): void {
  const tabs = tabsHandle()
  const active = tabs?.activeTab()?.path
  if (tabs?.tabOf(path)) openPathInView(path, { target, reuse: true, from: tabs.activeTab()?.id })
  else {
    if (active) tabs?.openBeside(path, active)
    openPath(path, target)
  }
}

export function linkActions(path: string, target?: RevealTarget): Action[] {
  return [
    { label: t('tree.openInNewTab'), run: () => openPath(path, target) },
    { label: t('outline.openBeside'), run: () => openBeside(path, target) },
    { label: t('tabMenu.showInTree'), run: () => revealInTree(path, 'file') },
    { label: t('ctx.wiki'), run: () => copyWiki(path) }
  ]
}

export function fileActions(path: string, tab: boolean) {
  const entries: Action[] = []
  const cmd = (label: MessageKey, command: MenuCommand): Action => ({
    label: t(label), run: () => fileCommands.publish({ path, command })
  })
  const code = runLanguageOfFile(path)
  const image = isImage(path)
  const note = isTextNote(path)
  if (documentAt(path)) entries.push(cmd('menu.save', 'save'))
  if (canKeepHistory(path)) entries.push(cmd('menu.fileHistory', 'file-history'))
  if (note) {
    entries.push({ label: t('ctx.export'), children: [
      cmd('menu.exportPdf', 'export-pdf'), cmd('menu.exportWord', 'export-word'), cmd('menu.exportTex', 'export-tex'),
      cmd('menu.exportTexBuild', 'export-tex-build'), cmd('menu.exportNotebook', 'export-notebook')
    ] })
  } else if (code) {
    entries.push({ label: t('menu.run'), children: [
      cmd(isJShellScript(path) ? 'java.script' : code === 'python' ? 'langMenu.run' : 'langMenu.cpp.run', 'run'),
      ...isJShellScript(path) ? [] : [cmd(code === 'java' ? 'java.check' : code === 'python' ? 'langMenu.python.check' : 'langMenu.cpp.check', 'check')],
      cmd('langMenu.runInTerminal', 'lang:run-terminal'), cmd('langMenu.runWithCommand', 'lang:run-command')
    ] })
  } else if (isTexFile(path)) {
    entries.push(cmd('langMenu.tex.build', 'run'), cmd('langMenu.tex.log', 'lang:tex-log'))
  } else if (/\.ipynb$/i.test(path)) {
    entries.push(cmd('langMenu.nb.export-python', 'lang:nb:export-python'))
  }
  if (image) entries.push({ label: t('menu.ocr'), run: () => recognizeImage(workspaceFileUrl(path, fileVersion(path))) })
  if (tab && isToolFile(path)) entries.push({ label: t('tree.openInPdfTools'), run: () => openSavedPages([path]) })
  const embed = image || isDrawing(path) || isStructureFile(path) || /\.pdf$/i.test(path)
  entries.push({ label: t('ctx.duplicate'), run: () => duplicate(path) })
  entries.push({ label: t(embed ? 'ctx.embed' : 'ctx.wiki'), run: () => copyWiki(path, embed) })
  return actions(entries)
}
