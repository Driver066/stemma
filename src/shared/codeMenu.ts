import type { Translate } from './i18n'
import type { MenuSpec } from './languageMenu'
import type { RunLanguage } from './run'
import { accelerator } from './shortcuts'

/** No source text, document path or selection crosses IPC when the menu changes. */
export interface CodeContext {
  scope: 'block' | 'cell' | 'example'
  language: RunLanguage
  symbol: boolean
  definition: boolean
  references: boolean
  formatter: 'ready' | 'missing' | 'magic' | 'checking'
  canInsert: boolean
  readOnly: boolean
}

export function parseCodeContext(value: unknown): CodeContext | undefined {
  const item = value as Partial<CodeContext> | null
  if (!item || !['block', 'cell', 'example'].includes(item.scope ?? '') ||
    !['python', 'java', 'c', 'cpp'].includes(item.language ?? '')) return
  return {
    scope: item.scope!, language: item.language!, symbol: item.symbol === true,
    definition: item.definition === true, references: item.references === true,
    formatter: item.formatter === 'ready' || item.formatter === 'magic' || item.formatter === 'checking' ? item.formatter : 'missing',
    canInsert: item.canInsert === true, readOnly: item.readOnly === true
  }
}

/** Only actions that can target this particular editor. Shared by the title and pointer menus. */
export function embeddedCodeItems(code: CodeContext, t: Translate, platform: string, name?: string): MenuSpec[] {
  const items: MenuSpec[] = []
  const add = (action: string, label: string, shortcut?: string, reason?: string): void => {
    items.push({
      kind: 'item', command: 'lang:code:' + action, label: reason ? label + ' (' + reason + ')' : label,
      accelerator: shortcut, shownOnly: true, enabled: !reason
    })
  }
  const { scope, language, readOnly } = code
  if (scope === 'block' && !readOnly) {
    add('run', t('editorMenu.runBlock'), accelerator('run', platform))
    add('check', t('run.checkBlock'), accelerator('check', platform))
  }
  if (code.symbol) {
    add('lookup', name ? t('editorMenu.lookUp', { name }) : t('codeMenu.lookup'))
    if (scope !== 'example') {
      add('definition', t('codeMenu.definition'), 'F12', code.definition ? undefined : t('codeMenu.service'))
      add('references', t('code.references'), 'Shift+F12', code.references ? undefined : t('codeMenu.service'))
    }
  }
  if (!readOnly) {
    add('comment', t('langMenu.toggleComment'), accelerator('toggle-comment', platform))
    if (scope !== 'example') {
      const reason = code.formatter === 'ready' ? undefined : code.formatter === 'magic' ? t('codeMenu.magic')
        : code.formatter === 'checking' ? t('codeMenu.checking') : t('codeMenu.formatter', {
          tool: language === 'python' ? 'ruff / black' : language === 'java' ? 'JDT LS' : 'clang-format'
        })
      add('format', t(scope === 'cell' ? 'codeMenu.formatCell' : 'codeMenu.formatBlock'), accelerator('format-code', platform), reason)
    }
  }
  if (scope !== 'cell') {
    add('copy', t('codeMenu.copyBlock'))
    if (!readOnly) add('send', t('ctx.code'))
    if (!readOnly && scope === 'example' && code.canInsert) add('insert', t('codeMenu.insert'))
  }
  if (name === undefined && scope === 'cell') {
    add('docs', t(language === 'python' ? 'langMenu.python.docsOpen' : language === 'java' ? 'docs.java'
      : language === 'c' ? 'langMenu.c.docsOpen' : 'langMenu.cpp.docsOpen'))
  }
  return items
}
