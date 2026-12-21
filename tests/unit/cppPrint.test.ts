import { ChangeSet, Text } from '@codemirror/state'
import { expect, it } from 'vitest'
import { cppPrintEdit } from '../../src/shared/nativeNotebook'

function apply(code: string): string {
  return ChangeSet.of(cppPrintEdit(code)!, code.length).apply(Text.of(code.split('\n'))).toString()
}

it('prints just the final C++ expression once and keeps comments and previous statements intact', () => {
  expect(apply('int n = 0; ++n // count')).toBe("#include <iostream>\nint n = 0; std::cout << (++n) << '\\n'; // count")
  expect(apply('a.size()')).toBe("#include <iostream>\nstd::cout << (a.size()) << '\\n';")
  expect(apply('# include <iostream>\nfoo < 2; // ok')).toBe("# include <iostream>\nstd::cout << (foo < 2) << '\\n'; // ok")
  expect(apply('a.push_back(11);\na.size();')).toBe("#include <iostream>\na.push_back(11);\nstd::cout << (a.size()) << '\\n';")
})

it.each(['', '// foo', 'int n;', 'f(', 'n++; int y;', 'int f() { return 1; }', 'std::cout << n;'])('leaves %s alone', (source) => {
  expect(cppPrintEdit(source)).toBeNull()
})
