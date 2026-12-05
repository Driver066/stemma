import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BacklinkIndex } from '../../src/main/backlinks'
import { outgoingLinks, previewOf, unlinkedMentions } from '../../src/shared/backlinks'

const files = ['notes/Kepler.md', 'notes/hw1.md', 'notes/hw2.md', 'pics/orbit.png', 'README.md']

describe('the links of a note', () => {
  it('finds wiki and Markdown links by the files they lead to, one place per line', () => {
    const text = 'See [[Kepler]] and [[Kepler#Laws|laws]].\n\n![[orbit.png]]\n\n[readme](../README.md) [[missing]] [[#Top]]\n`[[Kepler]]`'
    const links = outgoingLinks(text, 'notes/hw1.md', files)
    expect([...links.keys()].sort()).toEqual(['README.md', 'notes/Kepler.md', 'pics/orbit.png'])
    expect(links.get('notes/Kepler.md')).toEqual([{ line: 1, preview: 'See [[Kepler]] and [[Kepler#Laws|laws]].' }])
    expect(links.get('README.md')![0].line).toBe(5)
  })

  it('finds the name written without a link, as a word', () => {
    const text = '---\ntitle: Kepler\n---\nKepler said so.\nKeplerian orbits.\nUse [[Kepler]] here.\n开普勒定律'
    expect(unlinkedMentions(text, 'Kepler').map((place) => place.line)).toEqual([4])
    expect(unlinkedMentions('这是开普勒定律的证明', '开普勒定律')).toEqual([{ line: 1, preview: '这是开普勒定律的证明' }])
    expect(unlinkedMentions('a', 'a')).toEqual([])
  })

  it('cuts a long line around the place', () => {
    const line = 'x'.repeat(300) + ' [[Kepler]] ' + 'y'.repeat(300)
    const preview = previewOf(line, 301)
    expect(preview.length).toBeLessThanOrEqual(142)
    expect(preview).toContain('[[Kepler]]')
    expect(preview.startsWith('…') && preview.endsWith('…')).toBe(true)
  })
})

describe('the backlink index', () => {
  let root: string
  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-backlinks-'))
    await fs.mkdir(path.join(root, 'notes'))
    await fs.writeFile(path.join(root, 'notes', 'Kepler.md'), '# Kepler\n')
    await fs.writeFile(path.join(root, 'notes', 'hw1.md'), 'Uses [[Kepler]].\n')
    await fs.writeFile(path.join(root, 'notes', 'hw2.md'), 'Kepler again, no link.\n')
  })
  afterEach(() => fs.rm(root, { recursive: true, force: true }))

  it('lists linked and unlinked mentions and follows changes on disk', async () => {
    const index = new BacklinkIndex()
    const notes = ['notes/Kepler.md', 'notes/hw1.md', 'notes/hw2.md']
    let result = await index.find(root, 'notes/Kepler.md', notes)
    expect(result.linked).toEqual([{ path: 'notes/hw1.md', line: 1, preview: 'Uses [[Kepler]].' }])
    expect(result.unlinked).toEqual([{ path: 'notes/hw2.md', line: 1, preview: 'Kepler again, no link.' }])

    await fs.writeFile(path.join(root, 'notes', 'hw2.md'), 'Now [[Kepler]] is linked, and longer.\n')
    result = await index.find(root, 'notes/Kepler.md', notes)
    expect(result.linked.map((link) => link.path)).toEqual(['notes/hw1.md', 'notes/hw2.md'])
    expect(result.unlinked).toEqual([])
  })
})
