import { describe, expect, it } from 'vitest'
import { javaHelpers, javaSnippet, unwrapJava } from '../../src/shared/javaSnippet'
import { codeDraftFile, parseCodeDraft } from '../../src/shared/codeDraft'

describe('Java snippets', () => {
  it('only a real compact main disables wrapping', () => {
    expect(javaSnippet('/*\nvoid main() {}\n*/\nSystem.out.println(42);').wrapped).toBe(true)
    expect(javaSnippet('String s = """\nvoid main() {}\n""";\nSystem.out.println(s);').wrapped).toBe(true)
    expect(javaSnippet('import java.util.*;\nvoid main() { System.out.println(42); }').wrapped).toBe(false)
  })
  it('maps the header, statements and same-line imports', () => {
    const unit = javaSnippet('import java.util.*;\nint x = 42;\nSystem.out.println(x);', 10)
    expect(unit.origins.map((p) => p?.line ?? null)).toEqual([10, null, null, 11, 12, null, null])
    expect(unit.text).toMatch(/^import java.util.\*;\npublic class StemmaBlock/)
    expect(javaSnippet('import java.util.*; System.out.println(42);').origins[3]).toEqual({ line: 1, column: 19 })
    expect(unwrapJava(unit.text)).toBe('import java.util.*;\nint x = 42;\nSystem.out.println(x);')
  })
  it('includes used helper types without re-running earlier statements or other mains', () => {
    const code = 'System.out.println(Stats.value());'
    const previous = [
      { line: 3, code: 'System.exit(1);' },
      { line: 7, code: 'public class Stats { static int value() { return 42; } }' },
      { line: 12, code: 'public class Main { public static void main(String[] args) {} }' }
    ]
    const helpers = javaHelpers(code, previous)
    expect(helpers).toEqual([previous[1]])
    const src = javaSnippet(code, 21, helpers)
    expect(src.origins.at(-1)?.line).toBe(7)
    expect(src.text).not.toContain('public class Stats')
    expect(javaHelpers(code, [...previous, previous[1]])).toEqual([])
  })
  it('preserves a Java draft and exports a runnable file with a matching class', () => {
    const names = { notebook: 'Notebook', code: 'Code draft' }
    const draft = parseCodeDraft(JSON.stringify({ language: 'java', mode: 'code', code: 'System.out.println(42);' }))
    expect(codeDraftFile(draft, names)).toMatchObject({ name: 'StemmaDraft.java', content: expect.stringContaining('        System.out.println(42);') })
    draft.code = 'public class Example {}'
    expect(codeDraftFile(draft, names)).toEqual({ name: 'Example.java', content: draft.code + '\n' })
  })
})
