import { describe, expect, it } from 'vitest'
import { fileUri, sameFile } from '../../src/renderer/src/editor/fileUris'

describe('file URIs', () => {
  it('writes a Windows path with its drive letter as editors do', () => {
    expect(fileUri('D:\\work\\.notes.stemma.py')).toBe('file:///D:/work/.notes.stemma.py')
    expect(fileUri('/home/me/a b.py')).toBe('file:///home/me/a%20b.py')
  })

  it('matches the same workspace path for diagnostics and renames through a verified alias', () => {
    const root = '/var/tmp/my work'
    const actual = '/private/var/tmp/my work'
    const open = fileUri(root + '/Box.java')
    const uri = fileUri(actual + '/Box.java')
    expect(sameFile(open, uri)).toBe(false)
    expect(sameFile(open, uri, root, actual)).toBe(true)
    expect(sameFile(uri, open, root, actual)).toBe(true)
    expect(sameFile(open, fileUri(actual + '/sub/Box.java'), root, actual)).toBe(false)
    expect(sameFile(fileUri(root + '2/Box.java'), fileUri(actual + '2/Box.java'), root, actual)).toBe(false)
  })

  it('knows a file however a server writes its URI back', () => {
    // As pyright does on Windows.
    expect(sameFile('file:///D:/work/.notes.stemma.py', 'file:///d%3A/work/.notes.stemma.py')).toBe(true)
    expect(sameFile('file:///D:/Work/a.py', 'file:///d:/work/A.py')).toBe(true)
    expect(sameFile('file:///home/me/a%20b.py', 'file:///home/me/a b.py')).toBe(true)
    // Elsewhere, case tells files apart.
    expect(sameFile('file:///home/me/A.py', 'file:///home/me/a.py')).toBe(false)
    expect(sameFile('file:///D:/work/a.py', 'file:///D:/work/b.py')).toBe(false)
  })
})
