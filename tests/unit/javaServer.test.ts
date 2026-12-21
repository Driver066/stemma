import { describe, expect, it } from 'vitest'
import path from 'node:path'
import os from 'node:os'
import { promises as fs } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { javaCompletions, JavaDocuments, javaEnvironment, javaFolder } from '../../src/main/javaServer'

describe('JDT LS', () => {
  it('uses the Eclipse execution environment of the course compiler', () => {
    expect(javaEnvironment('JDK 1.8.0_442')).toBe('JavaSE-1.8')
    expect(javaEnvironment('JDK 8')).toBe('JavaSE-1.8')
    expect(javaEnvironment('JDK 21.0.9')).toBe('JavaSE-21')
    expect(javaEnvironment(null)).toBeNull()
  })
  it('separates assignments, recognizes packages and rejects external folders', () => {
    const root = path.resolve('course')
    const uri = (file: string) => pathToFileURL(path.join(root, file)).href
    expect(javaFolder(root, uri('学期 1/src/lab/Main.java'), 'package lab; class Main {}')).toBe(uri('学期 1/src'))
    expect(javaFolder(root, uri('hw1/Main.java'), '')).toBe(uri('hw1'))
    expect(javaFolder(root, uri('hw2/Main.java'), '')).toBe(uri('hw2'))
    expect(javaFolder(root, uri('../other/Main.java'), '')).toBeNull()
    expect(javaFolder(root, 'https://example.com/File.java', '')).toBeNull()
  })
  it('retires moved synthetic folders without reusing paths or closing a real assignment', async () => {
    const work = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-java-test-'))
    try {
      const docs = new JavaDocuments(work)
      const root = pathToFileURL(work).href
      const folder = root + '/.Note.md.stemma-java-3'
      const first = docs.folder(folder)
      const second = docs.folder(root + '/.Note.md.stemma-java-9')
      const file = folder + '/Example.java'
      docs.open(folder, file, 'package lab; class Example {}')
      const real = docs.translate(file)
      expect(real).toBe(first + '/lab/Example.java')
      expect(docs.close(root + '/Main.java')).toBeNull()
      expect(docs.close(file)).toBe(first)
      expect(docs.translate(file)).toBe(file)
      expect(docs.restore(JSON.stringify({ uri: real }))).toBe(JSON.stringify({ uri: real }))
      expect([first, second]).not.toContain(docs.folder(folder))
      await expect.poll(() => fs.stat(new URL(first)).then(() => true, () => false)).toBe(false)
    } finally {
      await fs.rm(work, { recursive: true, force: true })
    }
  })
  it('takes imports with a plain completion even if the server defaults to snippets', () => {
    const item = { textEditText: 'ArrayList', additionalTextEdits: [{ newText: 'import java.util.ArrayList;\n' }] }
    const raw = JSON.stringify({ result: { itemDefaults: { insertTextFormat: 2 }, items: [item] } })
    expect(JSON.parse(javaCompletions(raw, true)).result.items[0]).toEqual({ ...item, insertTextFormat: 1 })
    expect(JSON.parse(javaCompletions(raw, false)).result.items[0]).toEqual({ textEditText: 'ArrayList' })
  })
})
