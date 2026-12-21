import { expect, test } from 'vitest'
import { javaDocEntries, javaLookup } from '../../src/shared/javaDocs'
import { searchDocs } from '../../src/shared/docs'

test('resolves simple Java receivers, or keeps an unknown member searchable', () => {
  expect(javaLookup('list.add', 'class Example { void f(List<Integer> list) { list.add(1); } }')).toBe('List.add')
  expect(javaLookup('data.stream', 'ArrayList<String> data = new ArrayList<>();')).toBe('ArrayList.stream')
  expect(javaLookup('unknown.get', '')).toBe('get')
  expect(javaLookup('System.out.println', '')).toBe('PrintStream.println')
})

test('Javadoc data describes module pages, package pages, nested types and method anchors', () => {
  const files = {
    module: 'moduleSearchIndex = [{"l":"java.base"}];',
    package: 'packageSearchIndex = [{"l":"java.util","m":"java.base"},{"l":"../unsafe"}];',
    type: 'typeSearchIndex = [{"p":"java.util","l":"Map.Entry"},{"p":"../unsafe","l":"A"}];updateSearchResults();',
    member: 'memberSearchIndex = [{"p":"java.util","c":"Map.Entry","l":"setValue(V)","u":"setValue(V)"}];'
  }
  const items = javaDocEntries(files)
  expect(items.map((i) => i.kind)).toEqual(['module', 'package', 'type', 'method'])
  expect(searchDocs(items, 'Entry.setValue')[0].path).toBe('java.base/java/util/Map.Entry.html#setValue(V)')
  expect(javaDocEntries({ ...files, type: files.type + 'alert(1)' })).toHaveLength(2)
})
