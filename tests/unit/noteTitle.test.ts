import { describe, expect, it } from 'vitest'
import { Text } from '@codemirror/state'
import { hasMatchingTitle } from '../../src/shared/noteTitle'

describe('the title above a note', () => {
  it('matches the first # after properties, with the same rule in print and in the editor', () => {
    for (const note of ['# 力学', '\ufeff---\r\ntags: []\r\n---\r\n\r\n # 力学 ##\r\n', '\n# 力学\n## 正文']) {
      expect(hasMatchingTitle(note, '力学')).toBe(true)
      expect(hasMatchingTitle(Text.of(note.split('\n')).iterLines(), '力学')).toBe(true)
    }
    expect(hasMatchingTitle('# Cafe\u0301', 'Café')).toBe(true)
  })

  it('keeps different titles, later headings, fenced code and incomplete properties', () => {
    for (const note of ['# A', '## B', 'body\n# B', '    # B', '```\n# B\n```', '---\n# B', '# b', '# B2']) {
      expect(hasMatchingTitle(note, 'B')).toBe(false)
    }
  })
})
