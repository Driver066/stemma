import type { EditorState, TransactionSpec } from '@codemirror/state'
import { baseName, parentDir, splitExtension } from '../../shared/paths'
import { BUILT_IN_TEMPLATES, fillTemplate, insertTemplate, templateSettings } from '../../shared/templates'
import type { TemplateSettings } from '../../shared/templates'
import { editDocument } from './editor/registry'
import { MARKDOWN_DRAFT_PATH } from '../../shared/drafts'
import { getLocale, t } from './i18n'
import { getSettings } from './settings'

/**
 * Inserting a template into a note, as Obsidian's Templates plugin does:
 * see `shared/templates.ts` for the filling in.
 */

/** Where Obsidian's Templates plugin keeps its settings in a vault. */
export const TEMPLATES_CONFIG = '.obsidian/templates.json'

export interface TemplateChoice {
  name: string
  /** The template note's path, or null for one that comes with the app. */
  path: string | null
  /** The text of one that comes with the app. */
  text?: string
}

/** The vault's Templates settings, with Stemma's own folder over them when it names one. */
export async function currentTemplateSettings(): Promise<TemplateSettings> {
  let raw: unknown = null
  try {
    raw = JSON.parse((await window.stemma.fs.read(TEMPLATES_CONFIG)).content)
  } catch {
    raw = null
  }
  const vault = templateSettings(raw)
  const own = getSettings().templatesFolder.trim().replace(/^\/+|\/+$/g, '')
  return own ? { ...vault, folder: own } : vault
}

/** The notes in the templates folder, then the templates that come with the app. */
export function templateChoices(files: readonly string[], folder: string): TemplateChoice[] {
  const prefix = folder ? `${folder}/` : null
  const own = prefix
    ? files
        .filter((path) => path.startsWith(prefix) && /\.md$/i.test(path))
        .sort((a, b) => a.localeCompare(b))
        .map((path) => ({ name: splitExtension(path.slice(prefix.length)).stem, path }))
    : []
  const locale = getLocale().startsWith('zh') ? 'zh-CN' : 'en'
  return [...own, ...BUILT_IN_TEMPLATES[locale].map(({ name, text }) => ({ name, path: null, text }))]
}

/**
 * The edit that puts a filled template into a note: its properties into the
 * note's front matter, the rest at the cursor (after the front matter, if
 * the cursor is in it), with the cursor after what was inserted.
 */
export function templateEdit(state: EditorState, filled: string): TransactionSpec {
  const insertion = insertTemplate(state.doc.toString(), filled)
  const { from, to } = state.selection.main
  const front = insertion.frontMatter
  // The text at the cursor must not overlap the front matter it replaces.
  const start = front && from < front.to ? front.to : from
  const end = front && to < front.to ? front.to : to
  const changes = state.changes([
    ...(front ? [{ from: front.from, to: front.to, insert: front.text }] : []),
    { from: start, to: end, insert: insertion.body }
  ])
  return { changes, selection: { anchor: changes.mapPos(end, 1) }, scrollIntoView: true, userEvent: 'input' }
}

/** Fills in a template for the note at `path` and inserts it. False if the note is not open. */
export async function applyTemplate(path: string, choice: TemplateChoice): Promise<boolean> {
  const settings = await currentTemplateSettings()
  const text = choice.path === null ? (choice.text ?? '') : (await window.stemma.fs.read(choice.path)).content
  const filled = fillTemplate(text, {
    // The Markdown draft is no file: its name is the one it is saved under.
    title: path === MARKDOWN_DRAFT_PATH ? t('drafts.markdown.fileName') : splitExtension(baseName(path)).stem,
    folder: baseName(parentDir(path)),
    now: new Date(),
    settings
  })
  return editDocument(path, (state) => templateEdit(state, filled))
}
