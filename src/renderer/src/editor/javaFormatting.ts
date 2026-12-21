import { Text } from '@codemirror/state'
import { fileUri, javaClient, serverRoot } from './languageServer'

type Position = { line: number; character: number }
type Edit = { range: { start: Position; end: Position }; newText: string }

/** LSP edits all refer to the same UTF-16 document, including edits spanning multiple lines. */
export function applyJavaEdits(text: string, edits: Edit[]): string {
  const doc = Text.of(text.split('\n'))
  const offset = (pos: Position) => {
    const line = doc.line(pos.line + 1)
    if (pos.character < 0 || pos.character > line.length) throw new RangeError('Invalid Java edit')
    return line.from + pos.character
  }
  let end = text.length
  for (const { range, newText } of edits.sort((a, b) => offset(b.range.start) - offset(a.range.start))) {
    const from = offset(range.start), to = offset(range.end)
    if (to > end || to < from) throw new RangeError('Overlapping Java edits')
    text = text.slice(0, from) + newText.replace(/\r\n/g, '\n') + text.slice(to)
    end = from
  }
  return text
}

export async function formatJava(path: string, text: string): Promise<string | null> {
  const root = serverRoot()
  const client = await javaClient(path, text)
  if (!client || !root || root !== serverRoot()) return null
  const uri = fileUri(root.replace(/[\\/]+$/, '') + '/' + path)
  const temporary = !client.workspace.getFile(uri)
  if (temporary) client.notification('textDocument/didOpen', { textDocument: { uri, languageId: 'java', version: 1, text } })
  else client.sync()
  try {
    const params = { textDocument: { uri }, options: { tabSize: 4, insertSpaces: true } }
    const edits = await client.request<typeof params, Edit[] | null>('textDocument/formatting', params)
    return applyJavaEdits(text, edits ?? [])
  } finally {
    if (temporary && client.connected && !client.workspace.getFile(uri)) client.didClose(uri)
  }
}
