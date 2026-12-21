import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { javascript } from '@codemirror/lang-javascript'
import { bracketMatching, indentOnInput } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search'
import { drawSelection, EditorView, keymap, lineNumbers, placeholder } from '@codemirror/view'
import { useEffect, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import { editorKeymap } from '../editor/editorKeymap'
import type { MessageKey } from '../../../shared/i18n'
import type { ImportedSnippets, SnippetProblem, UserSnippets } from '../../../shared/userSnippets'
import { describeError } from '../errors'
import { saveUserSnippets, useUserSnippets } from '../editor/snippets/active'
import { SNIPPET_VARIABLES } from '../editor/snippets/snippet'
import { toDefinitions } from '../editor/snippets/userDefinitions'
import { findBar, openReplacePanel } from '../editor/findBar'
import { editorTheme } from '../editor/theme'
import { t, useLocale } from '../i18n'
import { updateSettings } from '../settings'

const EXAMPLE = `[
  {trigger: "mk", replacement: "$$0$", options: "tA"},
  {trigger: "sr", replacement: "^{2}", options: "mA"},
  {trigger: /([A-Za-z])(\\d)/, replacement: "[[0]]_{[[1]]}", options: "mA"},
]`

const VARIABLES_EXAMPLE = '{\n  "${GREEK}": "alpha|beta|gamma"\n}'

/**
 * A small code editor for the text of a setting, with the same find and
 * replace bar as the main editor (⌘F).
 */
function CodeField({
  value,
  onChange,
  onSave,
  language,
  hint,
  label,
  viewRef
}: {
  value: string
  onChange(value: string): void
  onSave(): void
  language: Extension
  hint: string
  label: string
  viewRef?: MutableRefObject<EditorView | null>
}) {
  const host = useRef<HTMLDivElement>(null)
  const ownView = useRef<EditorView | null>(null)
  const view = viewRef ?? ownView
  const handlers = useRef({ onChange, onSave })
  handlers.current = { onChange, onSave }

  useEffect(() => {
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          EditorView.lineWrapping,
          history(),
          drawSelection(),
          EditorState.allowMultipleSelections.of(true),
          highlightSelectionMatches(),
          findBar(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          EditorState.tabSize.of(2),
          keymap.of([
            {
              key: 'Mod-s',
              run: () => {
                handlers.current.onSave()
                return true
              }
            },
            ...closeBracketsKeymap,
            ...editorKeymap,
            ...historyKeymap,
            ...searchKeymap,
            indentWithTab
          ]),
          language,
          editorTheme(false),
          placeholder(hint),
          EditorView.contentAttributes.of({ 'aria-label': label }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) handlers.current.onChange(update.state.doc.toString())
          })
        ]
      })
    })
    view.current = editor
    return () => {
      editor.destroy()
      if (view.current === editor) view.current = null
    }
    // The editor is made once; `value` is followed below.
  }, [])

  // Text from outside, such as an import or Discard, replaces what is shown.
  useEffect(() => {
    const editor = view.current
    if (editor && editor.state.doc.toString() !== value) {
      editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } })
    }
  }, [value])

  return <div className="snippet-code" ref={host} />
}

function describeProblem(problem: SnippetProblem): string {
  switch (problem.kind) {
    case 'syntax':
      return problem.line === null
        ? problem.detail
        : t('snippets.problem.line', { line: String(problem.line), detail: problem.detail })
    case 'notArray':
      return t('snippets.problem.notArray')
    case 'timeout':
      return t('snippets.problem.timeout')
    case 'entry':
      return t('snippets.problem.entry', {
        number: String(problem.index + 1),
        detail: t(`snippets.field.${problem.field}` as MessageKey)
      })
    case 'variables':
      return t('snippets.problem.variables', { detail: problem.detail })
  }
}

/** What is wrong with snippets as read, including patterns the page cannot compile. */
function problemsOf(read: UserSnippets): string[] {
  const { broken } = toDefinitions(read.snippets, () => false, [], { ...SNIPPET_VARIABLES, ...read.variableMap })
  return [
    ...read.problems.map(describeProblem),
    ...broken.map((index) => t('snippets.problem.pattern', { number: String(index + 1) }))
  ]
}

/**
 * What was typed here and not saved. It outlives the editor, so that a
 * visit to another page of the settings does not lose it.
 */
let unsaved: { source: string; variables: string; imported: ImportedSnippets | null } | null = null

/** The user's own snippets: edited here, checked as they are typed, applied when saved. */
export function SnippetEditor() {
  useLocale()
  const stored = useUserSnippets()
  const [source, setSource] = useState(unsaved?.source ?? stored.source)
  const [variables, setVariables] = useState(unsaved?.variables ?? stored.variables)
  const [checked, setChecked] = useState<UserSnippets>(stored)
  const [imported, setImported] = useState<ImportedSnippets | null>(unsaved?.imported ?? null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const code = useRef<EditorView | null>(null)
  // A pending import counts even if its snippets equal the stored ones, for its switches.
  const dirty = source !== stored.source || variables !== stored.variables || imported !== null
  unsaved = dirty ? { source, variables, imported } : null

  // Snippets saved elsewhere replace what is shown, unless it was changed here.
  const previous = useRef(stored)
  useEffect(() => {
    if (source === previous.current.source) setSource(stored.source)
    if (variables === previous.current.variables) setVariables(stored.variables)
    previous.current = stored
    // Only a change of the stored snippets matters here.
  }, [stored])

  // Checks what is typed once typing pauses.
  useEffect(() => {
    if (!dirty) {
      setChecked(stored)
      return
    }
    let current = true
    const timer = setTimeout(() => {
      void window.stemma.snippets.check(source, variables).then((result) => {
        if (current) setChecked(result)
      })
    }, 300)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [source, variables, stored, dirty])

  const save = async (): Promise<void> => {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      const saved = await saveUserSnippets(source, variables)
      setChecked(saved)
      // An import from LaTeX Suite brings its whole set, the defaults
      // included, and its switches for the other typing aids.
      if (imported && imported.switches) {
        await updateSettings({ ...imported.switches, builtInSnippets: false })
      }
      setImported(null)
    } catch (failure) {
      setError(describeError(failure))
    } finally {
      setSaving(false)
    }
  }

  const discard = (): void => {
    setSource(stored.source)
    setVariables(stored.variables)
    setImported(null)
    setError(null)
  }

  const pickImport = async (): Promise<void> => {
    setError(null)
    try {
      const found = await window.stemma.snippets.pickImport()
      if (!found) return
      setSource(found.source)
      if (found.variables !== null) setVariables(found.variables)
      setImported(found)
    } catch (failure) {
      setError(describeError(failure))
    }
  }

  const problems = problemsOf(checked)
  const count = checked.snippets.length
  const name = imported?.file.split(/[\\/]/).pop() ?? ''

  return (
    <div className="snippet-editor">
      <div className="snippet-toolbar">
        <button type="button" className="settings-button" onClick={() => void pickImport()}>
          {t('snippets.import')}
        </button>
        <button
          type="button"
          className="settings-button"
          title={t('snippets.findReplace.hint')}
          onClick={() => {
            if (code.current) openReplacePanel(code.current)
          }}
        >
          {t('snippets.findReplace')}
        </button>
        <span className="snippet-spacer" />
        {dirty && (
          <button type="button" className="settings-button" onClick={discard}>
            {t('snippets.discard')}
          </button>
        )}
        <button
          type="button"
          className="settings-button settings-button-primary"
          disabled={!dirty || saving}
          onClick={() => void save()}
        >
          {t('snippets.save')}
        </button>
      </div>
      {imported && (
        <p className="snippet-note" role="status">
          {t(imported.switches ? 'snippets.imported.suite' : 'snippets.imported', {
            name
          })}
        </p>
      )}
      <CodeField
        value={source}
        onChange={setSource}
        onSave={() => void save()}
        language={javascript()}
        hint={EXAMPLE}
        label={t('settings.userSnippets')}
        viewRef={code}
      />
      <div className="snippet-status" role="status" data-ok={problems.length === 0 && !error}>
        {error ??
          (problems.length > 0
            ? t('snippets.problems', { count: String(problems.length) })
            : source.trim() === ''
              ? t('snippets.none')
              : t(dirty ? 'snippets.readyToSave' : 'snippets.inUse', { count: String(count) }))}
      </div>
      {problems.length > 0 && (
        <ul className="snippet-problems">
          {problems.map((problem, index) => (
            <li key={index}>{problem}</li>
          ))}
        </ul>
      )}
      <details className="snippet-variables" open={variables.trim() !== '' || undefined}>
        <summary>{t('snippets.variables')}</summary>
        <p className="settings-hint">{t('snippets.variables.hint')}</p>
        <CodeField
          value={variables}
          onChange={setVariables}
          onSave={() => void save()}
          language={javascript({ typescript: false })}
          hint={VARIABLES_EXAMPLE}
          label={t('snippets.variables')}
        />
      </details>
    </div>
  )
}
