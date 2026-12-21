import { describe, expect, it } from 'vitest'
import { javacArguments, javaEntry, javaRoot, javaSource, javaSteps } from '../../src/shared/java'
import { findLocations, runLanguageOfFile } from '../../src/shared/run'
import { findJdk } from '../../src/main/jdk'

describe('coursework Java', () => {
  it('recognises declarations, packages, overloaded main and real entry points', () => {
    expect(runLanguageOfFile('a/Hello.java')).toBe('java')
    const src = javaSource('package org.lab;\n// public class Wrong {}\npublic class 例<T> { String s = "class Other {}"; void main(int i){} }\nclass App { public static void main(String... args) {} }\nclass Demo { public static void main(String[] args) {} }')
    expect(src).toEqual({ packageName: 'org.lab', types: ['例', 'App', 'Demo'], publicType: '例', entries: ['App', 'Demo'] })
    expect(javaEntry(src, '例.java')).toBe('App')
    expect(javaEntry(javaSource('void main() {}'), 'Demo.java')).toBe('Demo')
    expect(javaEntry(javaSource('void main() {}'), 'C:\\Temp\\StemmaDraft.java')).toBe('StemmaDraft')
    expect(javaRoot('课程 1/src/org/lab/例.java', src.packageName)).toBe('课程 1/src')
    expect(javaRoot('hw2/例.java', src.packageName)).toBe('hw2')
    expect(javaRoot('hw1/Main.java', '')).toBe('hw1')
  })
  it('accepts annotated main parameters and rejects the wrong type or dimensions', () => {
    const source = javaSource([
      'class Main { public static void main(@SuppressWarnings("unused") String[] args) {} }',
      'class Demo { static void main(@A(value={1,2}) final java.lang.String args[]) {} }',
      'class Plain { static void main(String @A [] args) {} }',
      'class Wrong { void main(String[][] args) {} void main(String arg) {} void main(int... names) {} }'
    ].join('\n'))
    expect(source.entries).toEqual(['Main', 'Demo', 'Plain'])
    expect(javaEntry(source, 'Main.java')).toBe('Main')
  })

  it('quotes javac response files without an ANSI round trip', () => {
    expect(javacArguments(['-sourcepath', 'C:\\课程 1\\src', '例.java'])).toBe('"-sourcepath"\n"C:\\\\课程 1\\\\src"\n"例.java"\n')
  })
  it('uses one JDK and class path, even for paths containing spaces', () => {
    const options = { home: 'X:/Java 21', windows: true, file: 'Main.java', sourcePath: 'X:/hw 1', out: 'classes', libraries: 'X:/jar a.jar;X:/b.jar', main: 'lab.Main' }
    const steps = javaSteps({ ...options, action: 'run' })
    expect(steps[0].command).toBe('X:/Java 21\\bin\\javac.exe')
    expect(steps[0].args).toContain('-proc:none')
    for (const step of steps) expect(step.args).toContain('classes;' + options.libraries)
    expect(steps[1].args.at(-1)).toBe('lab.Main')
    expect(javaSteps({ ...options, action: 'check' })).toEqual([steps[0]])
  })
  it('links javac diagnostics and stack frames with their package', () => {
    const text = '课程 1/lab/Main.java:4: 错误: name\n\tat lab.Main$Inner.run(Main.java:9)'
    const links = findLocations(text)
    expect(links.map(({ from, to }) => text.slice(from, to))).toEqual(['课程 1/lab/Main.java:4', 'Main.java:9'])
    expect(links[1].javaPackage).toBe('lab')
  })
  it('does not silently switch away from an invalid course JDK', async () => {
    expect((await findJdk('missing', process.env)).path).toBeNull()
  })
})
