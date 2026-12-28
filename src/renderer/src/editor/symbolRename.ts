import { LSPPlugin } from '@codemirror/lsp-client'
import type { EditorView } from '@codemirror/view'
import { planRename, renameEdits, renamePath } from '../../../shared/symbolRename'
import type { RenameFile, RenameResult } from '../../../shared/symbolRename'
import { t } from '../i18n'
import { notices } from '../notifications'
import { applySymbolRename, readText } from '../search/replaceInFiles'
import { isHidden } from './embeddedCode'
import { sameFile, serverRoot } from './languageServer'
import './symbolRename.css'

async function preview(plugin: LSPPlugin, root: string, pos: number, oldName: string, newName: string): Promise<RenameFile[] | null> {
  const { client, uri } = plugin
  client.sync()
  const open = client.workspace.files.map((f) => ({ uri: f.uri, doc: f.doc, version: f.version }))
  const answer = await client.request<object, RenameResult | null>('textDocument/rename', {
    textDocument: { uri }, position: plugin.toPosition(pos), newName
  })
  const groups = answer && renameEdits(answer)
  if (!groups) return null
  const files: RenameFile[] = []
  for (const { textDocument: target, edits } of groups) {
    if (isHidden(target.uri) || serverRoot() !== root) return null
    const path = renamePath(target.uri, root)
    if (!path || files.some((file) => file.path === path)) return null
    const source = open.find((f) => sameFile(f.uri, target.uri))
    if (target.version != null && target.version >= 0 && source?.version !== target.version) return null
    const read = await readText(path)
    if (!read || (source && source.doc.toString() !== read.text)) return null
    const file = planRename(path, read.text, edits, oldName, newName)
    if (!file) return null
    files.push(file)
  }
  return files
}

/** F2 is limited to actual files. Embedded virtual documents have no writable path. */
export function renameAtCursor(view: EditorView): boolean {
  if (view.state.readOnly) return false
  const plugin = LSPPlugin.get(view)
  const root = serverRoot()
  const { doc } = view.state
  const pos = view.state.selection.main.head
  const word = view.state.wordAt(pos)
  if (!word || !plugin?.client.connected || root === null || !renamePath(plugin.uri, root)) {
    notices.publish(t('code.renameUnavailable'))
    return true
  }
  const oldName = doc.sliceString(word.from, word.to)
  const current = () => serverRoot() === root && plugin.client.connected &&
    view.dom.isConnected && LSPPlugin.get(view) === plugin && !view.state.readOnly
  const dialog = document.createElement('dialog')
  dialog.className = 'word-dialog symbol-rename'
  dialog.setAttribute('aria-label', t('code.renameSymbol'))
  const heading = document.createElement('strong')
  heading.textContent = t('code.renameSymbol') + ' · ' + oldName
  const input = document.createElement('input')
  input.setAttribute('aria-label', t('code.renameNew'))
  input.value = oldName
  input.spellcheck = false
  const message = document.createElement('p')
  message.setAttribute('role', 'status')
  const list = document.createElement('div')
  const footer = document.createElement('footer')
  const cancel = document.createElement('button')
  cancel.textContent = t('output.close')
  const submit = document.createElement('button')
  submit.type = 'submit'
  footer.append(cancel, submit)
  dialog.append(heading, input, message, list, footer)
  let plan: RenameFile[] | null = null
  let working = false
  function refresh(): void {
    plan = null
    message.textContent = t('code.renameHint')
    list.replaceChildren()
    submit.textContent = t('code.renamePreview')
    submit.disabled = input.value === oldName || !/^[$_\p{ID_Start}][$\p{ID_Continue}]*$/u.test(input.value)
  }
  function display(files: RenameFile[]): void {
    let count = 0
    for (const file of files) {
      const label = document.createElement('b')
      label.textContent = file.path
      list.append(label)
      for (const change of file.changes) {
        const row = document.createElement('code')
        const column = change.from - Math.max(file.before.lastIndexOf('\n', change.from - 1), file.before.lastIndexOf('\r', change.from - 1)) - 1
        const before = document.createElement('del')
        const after = document.createElement('ins')
        before.textContent = oldName
        after.textContent = input.value
        row.append(String(change.line) + '  ' + change.text.slice(0, column), before, ' → ', after, change.text.slice(column + oldName.length))
        list.append(row)
        count++
      }
    }
    message.textContent = t('code.renameCount', { files: String(files.length), count: String(count) })
    submit.textContent = t('code.renameApply')
  }
  input.oninput = refresh
  cancel.onclick = () => dialog.close()
  dialog.oncancel = (event) => { if (working && plan) event.preventDefault() }
  dialog.onclose = () => dialog.remove()
  input.onkeydown = (event) => {
    if (event.key === 'Enter' && !event.isComposing && !plan) {
      event.preventDefault()
      submit.click()
    }
  }
  submit.onclick = async () => {
    if (working || submit.disabled) return
    if (!current() || view.state.doc !== doc) {
      refresh()
      message.textContent = t('code.renameStale')
      submit.disabled = true
      return
    }
    working = true
    input.disabled = submit.disabled = true
    cancel.disabled = !!plan
    try {
      if (!plan) {
        message.textContent = t('code.renameWaiting')
        plan = await preview(plugin, root, word.from, oldName, input.value)
        if (!dialog.open) return
        if (plan && current() && view.state.doc === doc) display(plan)
        else {
          plan = null
          message.textContent = t('code.renameUnavailable')
        }
      } else {
        const failed = await applySymbolRename(plan, current)
        if (!failed.length) {
          dialog.close()
          view.focus()
          return
        }
        refresh()
        message.textContent = t('code.renameStale') + ' ' + failed.join(', ')
      }
    } catch {
      const applying = !!plan
      refresh()
      message.textContent = t(applying ? 'code.renameStale' : 'code.renameUnavailable')
    } finally {
      working = false
      cancel.disabled = input.disabled = submit.disabled = false
    }
  }
  refresh()
  document.body.append(dialog)
  dialog.showModal()
  input.select()
  return true
}
