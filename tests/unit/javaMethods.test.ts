import { expect, test } from 'vitest'
import { functionsOf, javaDocStub } from '../../src/shared/functions'
import { codeRange } from '../../src/shared/filePreview'
import { parseDoc } from '../../src/shared/docstrings'
import { commentMasks } from '../../src/shared/spell/prose'

const code = [
  'public class Stats {',
  '    /** Multiply by two. */',
  '    static int twice(int n) { return n * 2; }',
  '    /** Double {@code x}. See {@link #twice(int)}.',
  '     * @param x length',
  '     * @return $2x$',
  '     * @throws ArithmeticException on overflow',
  '     */',
  '    @Deprecated',
  '    static double twice(final double x) { return 2 * x; }',
  '    record Pair(int n) { Pair { } Pair(String s) { this(1); } }',
  '    interface Nested { <T> T pick(T[] args, int... ids); }',
  '}'
].join('\n')

test('shows Javadoc examples as literal Java without Markdown fences', () => {
  const [entry] = functionsOf('Demo.java', 'class Demo {\n/** Example.\n * <pre>{@code twice(21);}</pre>\n */\nint twice(int x) { return x*2; }\n}')
  expect(parseDoc(entry.doc).examples).toEqual(['twice(21);'])
})

test('links Java overloads by type and keeps nested classes and compact constructors', () => {
  const entries = functionsOf('Stats.java', code)
  expect(entries.map((entry) => entry.qualifiedName)).toEqual(['Stats.twice', 'Stats.twice', 'Stats.Pair.Pair', 'Stats.Pair.Pair', 'Stats.Nested.pick'])
  expect(entries[1]).toMatchObject({ line: 10, span: { first: 9, last: 10 } })
  const doc = parseDoc(entries[1].doc)
  expect(doc.summary).toContain('`x`')
  expect(doc.params[0]).toEqual({ name: 'x', text: 'length' })
  expect(doc.returns[0].text).toBe('$2x$')
  expect(doc.raises[0].name).toBe('ArithmeticException')
  expect(entries[2].parameterTypes).toEqual(['int'])
  expect(entries[4].parameterTypes).toEqual(['T[]', 'int...'])
  const match = codeRange('Stats.java', code, 'Stats.twice(double)')!
  expect(code.slice(match.from, match.to)).toContain('static double twice')
  expect(codeRange('Stats.java', code, 'Stats.twice(String)')).toBeNull()
})

test('generates Javadoc from generic signatures and ignores code tags for spelling', () => {
  const src = 'class Util {\n    public <T> T read(T[] values) throws IOException { return values[0]; }\n}'
  const stub = javaDocStub(src, src.indexOf('read'))!
  expect(stub.insert).toContain('@param <T>')
  expect(stub.insert).toContain('@param values')
  expect(stub.insert).toContain('@return')
  expect(stub.insert).toContain('@throws IOException')
  expect(parseDoc('@param <T> element type').params[0].name).toBe('<T>')
  expect(javaDocStub(code, code.indexOf('twice'))).toBeNull()
  const comment = '/** @param items Read {@code myBuffer} */'
  const masked = commentMasks(comment, 'java').map((m) => comment.slice(m.from, m.to))
  expect(masked).toContain('@param items')
  expect(masked).toContain('{@code myBuffer}')
})
