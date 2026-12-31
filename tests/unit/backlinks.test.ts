import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BacklinkIndex } from '../../src/main/backlinks'
import { cutLine, filterGroups, HIT_CLOSE, HIT_OPEN, markHits, outgoingLinks, placesOf, previewMarkup, previewOf, unlinkedMentions } from '../../src/shared/backlinks'
import { headingParts } from '../../src/shared/outline'
import { renderNote } from '../../src/renderer/src/print/renderNote'

/** A place without its context, as most tests look at it. */
const brief = ({ line, preview, hits }: { line: number; preview: string; hits: [number, number][] }) => ({ line, preview, hits })

const files = ['notes/Kepler.md', 'notes/hw1.md', 'notes/hw2.md', 'pics/orbit.png', 'README.md']

describe('the links of a note', () => {
  it('finds wiki and Markdown links by the files they lead to, one place per line', () => {
    const text = 'See [[Kepler]] and [[Kepler#Laws|laws]].\n\n![[orbit.png]]\n\n[readme](../README.md) [[missing]] [[#Top]]\n`[[Kepler]]`'
    const links = outgoingLinks(text, 'notes/hw1.md', files)
    expect([...links.keys()].sort()).toEqual(['README.md', 'notes/Kepler.md', 'pics/orbit.png'])
    // Both links of the line are one place, each highlighted.
    expect(links.get('notes/Kepler.md')!.map(brief)).toEqual([
      { line: 1, preview: 'See [[Kepler]] and [[Kepler#Laws|laws]].', hits: [[4, 14], [19, 39]] }
    ])
    expect(links.get('notes/Kepler.md')![0]).toMatchObject({ column: 4, length: 10 })
    expect(links.get('README.md')![0].line).toBe(5)
  })

  it('finds the name written without a link, as a word', () => {
    const text = '---\ntitle: Kepler\n---\nKepler said so.\nKeplerian orbits.\nUse [[Kepler]] here.\n开普勒定律'
    expect(unlinkedMentions(text, 'Kepler').map((place) => place.line)).toEqual([4])
    expect(unlinkedMentions('这是开普勒定律的证明', '开普勒定律').map(brief)).toEqual([{ line: 1, preview: '这是开普勒定律的证明', hits: [[2, 7]] }])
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

describe('showing a place', () => {
  it('leaves out mentions inside math, so that \\sin is no mention of a note called sin', () => {
    expect(unlinkedMentions('Take $\\sin x$ here.\n$$\n\\sin\n$$\nThe sin rule.', 'sin').map((place) => place.line)).toEqual([5])
  })

  it('moves the highlights with a line cut short', () => {
    const line = 'x'.repeat(300) + ' [[Kepler]] ' + 'y'.repeat(300)
    const { text, spans } = cutLine(line, 301, [[301, 311]])
    expect(text.slice(spans[0][0], spans[0][1])).toBe('[[Kepler]]')
    // A span past the cut is left out.
    expect(cutLine(line, 301, [[301, 311], [600, 610]]).spans).toHaveLength(1)
  })

  it('takes the paragraph around a place as its context, closing a formula left open', () => {
    const text = 'Before.\n\nFirst line\nSee [[Kepler]] here\nlast line\n\n$$\na = b\n$$\nfrom [[Kepler]]\n\nAfter.'
    const [first, second] = placesOf(text, [
      [text.indexOf('[[Kepler]]'), text.indexOf('[[Kepler]]') + 10],
      [text.lastIndexOf('[[Kepler]]'), text.lastIndexOf('[[Kepler]]') + 10]
    ])
    expect(first.context).toBe('First line\nSee [[Kepler]] here\nlast line\n\n$$\na = b\n$$')
    expect(first.context.slice(...first.contextHits[0])).toBe('[[Kepler]]')
    expect(second.context).toBe('$$\na = b\n$$\nfrom [[Kepler]]')
    expect(second.context.slice(...second.contextHits[0])).toBe('[[Kepler]]')
  })

  it('takes a formula set apart just after the paragraph with it, not one before', () => {
    const text = 'Intro.\n\nBy [[Newton]],\n\n$$\nF = ma\n$$\n\nNext.\n\n$$E = mc^2$$\n\nwhere [[Newton]] said\n\nEnd.'
    const offsets = [...text.matchAll(/\[\[Newton\]\]/g)].map((match): [number, number] => [match.index, match.index + 10])
    const [after, before] = placesOf(text, offsets)
    expect(after.context).toBe('By [[Newton]],\n\n$$\nF = ma\n$$')
    expect(before.context).toBe('where [[Newton]] said')
    expect(before.context.slice(...before.contextHits[0])).toBe('[[Newton]]')
  })

  it('highlights a whole Markdown link, not its address', () => {
    const [place] = outgoingLinks('See [the laws](Kepler.md) and ![orbit](../pics/orbit.png).', 'notes/hw1.md', files).get('notes/Kepler.md')!
    expect(place.preview.slice(...place.hits[0])).toBe('[the laws](Kepler.md)')
    expect(place.context.slice(...place.contextHits[0])).toBe('[the laws](Kepler.md)')
  })

  it('keeps context highlights in place with Windows line breaks', () => {
    const text = 'First line\r\nSee [[Kepler]] here\r\nlast\r\n'
    const at = text.indexOf('[[Kepler]]')
    const [place] = placesOf(text, [[at, at + 10]])
    expect(place.context).toBe('First line\nSee [[Kepler]] here\nlast')
    expect(place.context.slice(...place.contextHits[0])).toBe('[[Kepler]]')
  })

  it('takes only the line in front matter, and stops at a quote\'s empty line', () => {
    const text = '---\nrelated: "[[Kepler]]"\ntags: x\n---\n> [!note]\n> one\n>\n> two [[Kepler]]\n> three'
    const offsets = [...text.matchAll(/\[\[Kepler\]\]/g)].map((match): [number, number] => [match.index, match.index + 10])
    const [inHead, inQuote] = placesOf(text, offsets)
    expect(inHead.context).toBe('related: "[[Kepler]]"')
    expect(inQuote.context).toBe('> two [[Kepler]]\n> three')
  })

  it('shows a line without its list, quote or heading marks, links highlighted, math kept', () => {
    const markup = previewMarkup('> - [ ] by $F=ma$ in [[Newton]]', [[21, 31]])
    expect(markup).toBe('by $F=ma$ in \uE010[[Newton]]\uE011')
    expect(headingParts(markup)).toEqual([
      { kind: 'text', text: 'by ' },
      { kind: 'math', tex: 'F=ma' },
      { kind: 'text', text: ' in \uE010Newton\uE011' }
    ])
    expect(previewMarkup('…cut [[x]]', [[5, 10]])).toBe('…cut \uE010[[x]]\uE011')
    expect(markHits('a b c', [[2, 3], [0, 1]])).toBe('\uE010a\uE011 \uE010b\uE011 c')
  })

  it('keeps the highlight marks through rendering a context, in tables too', () => {
    const context = { notePath: 'a.md', files: ['a.md', 'hw1.md'], calloutLook: () => ({ color: 'blue', icon: '' }), calloutTitle: () => 'Note' }
    for (const text of ['Also [[hw1]] here\n$$\nF = ma\n$$', '| a | [[hw1]] |\n| - | - |\n| $|x|$ | [[hw1|b]] |']) {
      const at = text.indexOf('[[hw1]]')
      const html = renderNote(markHits(text, [[at, at + 7]]), context)
      expect(html).toMatch(new RegExp(`${HIT_OPEN}<span class="internal-link">hw1</span>${HIT_CLOSE}`))
    }
  })

  it('keeps the notes whose name, or the places whose text, has the search words', () => {
    const place = (context: string) => ({ line: 1, preview: context, hits: [], column: 0, length: 0, context, contextHits: [] })
    const groups = [
      { path: 'mech/Energy.md', places: [place('kinetic'), place('potential')] },
      { path: 'mech/hw1.md', places: [place('uses KINETIC energy'), place('other')] },
      { path: 'mech/hw2.md', places: [place('nothing')] }
    ]
    expect(filterGroups(groups, '  ')).toEqual(groups)
    expect(filterGroups(groups, 'energy').map((group) => [group.path, group.places.length])).toEqual([
      ['mech/Energy.md', 2],
      ['mech/hw1.md', 1]
    ])
    expect(filterGroups(groups, 'Kinetic').map((group) => group.path)).toEqual(['mech/Energy.md', 'mech/hw1.md'])
    // The folder is not part of the name.
    expect(filterGroups(groups, 'mech')).toEqual([])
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

  it('resolves unchanged notes again after a cancelled file-list update', async () => {
    const index = new BacklinkIndex()
    const from = 'notes/hw1.md'
    const near = 'notes/Kepler.md'
    const far = 'Kepler.md'
    await fs.writeFile(path.join(root, far), '# Another Kepler')
    const listed = [from, far]
    expect((await index.find(root, far, listed)).linked).toHaveLength(1)
    const updated = [from, near, far]
    await index.find(root, near, updated, () => true)
    expect((await index.find(root, far, [...updated])).linked).toEqual([])
    expect((await index.find(root, near, updated)).linked).toHaveLength(1)
    expect((await index.find(root, far, listed)).linked).toHaveLength(1)
  })

  it('lists linked and unlinked mentions and follows changes on disk', async () => {
    const index = new BacklinkIndex()
    const notes = ['notes/Kepler.md', 'notes/hw1.md', 'notes/hw2.md']
    let result = await index.find(root, 'notes/Kepler.md', notes)
    expect(result.linked).toMatchObject([{ path: 'notes/hw1.md', line: 1, preview: 'Uses [[Kepler]].', hits: [[5, 15]] }])
    expect(result.unlinked).toMatchObject([{ path: 'notes/hw2.md', line: 1, preview: 'Kepler again, no link.', hits: [[0, 6]] }])

    await fs.writeFile(path.join(root, 'notes', 'hw2.md'), 'Now [[Kepler]] is linked, and longer.\n')
    result = await index.find(root, 'notes/Kepler.md', notes)
    expect(result.linked.map((link) => link.path)).toEqual(['notes/hw1.md', 'notes/hw2.md'])
    expect(result.unlinked).toEqual([])

    // A note that links may still name it elsewhere without a link.
    await fs.writeFile(path.join(root, 'notes', 'hw2.md'), 'Now [[Kepler]] is linked.\nKepler also here.\n')
    result = await index.find(root, 'notes/Kepler.md', notes)
    expect(result.unlinked).toMatchObject([{ path: 'notes/hw2.md', line: 2 }])
  })
})
