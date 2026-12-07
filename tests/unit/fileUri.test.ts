import { describe, expect, it } from 'vitest'
import { fileUri, sameFile } from '../../src/renderer/src/editor/fileUris'

describe('file URIs', () => {
  it('writes a Windows path with its drive letter as editors do', () => {
    expect(fileUri('D:\\work\\.notes.stemma.py')).toBe('file:///D:/work/.notes.stemma.py')
    expect(fileUri('/home/me/a b.py')).toBe('file:///home/me/a%20b.py')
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
