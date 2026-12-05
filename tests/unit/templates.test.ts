import { describe, expect, it } from 'vitest'
import {
  DEFAULT_TEMPLATE_SETTINGS,
  fillTemplate,
  formatDate,
  insertTemplate,
  splitFrontMatter,
  templateSettings
} from '../../src/shared/templates'

const now = new Date(2026, 11, 5, 9, 7, 3)

describe('templates', () => {
  it('formats dates with Moment tokens and literal text', () => {
    expect(formatDate(now, 'YYYY-MM-DD HH:mm:ss')).toBe('2026-12-05 09:07:03')
    expect(formatDate(now, 'dddd, MMMM D, YY [week] W h:mm A')).toBe('Saturday, December 5, 26 week 49 9:07 AM')
  })

  it('fills in the title, the folder, the date and the time', () => {
    const context = { title: 'HW13', folder: 'PHYSICS 2300', now, settings: DEFAULT_TEMPLATE_SETTINGS }
    expect(fillTemplate('# {{title}} ({{folder}}) {{date}} {{time}} {{date:M/D}} {{ Title }} {{other}}', context)).toBe(
      '# HW13 (PHYSICS 2300) 2026-12-05 09:07 12/5 HW13 {{other}}'
    )
  })

  it("reads Obsidian's template settings", () => {
    expect(templateSettings({ folder: '/工具/模板/', dateFormat: 'YYYY年M月D日' })).toEqual({
      folder: '工具/模板',
      dateFormat: 'YYYY年M月D日',
      timeFormat: 'HH:mm'
    })
    expect(templateSettings(null)).toEqual(DEFAULT_TEMPLATE_SETTINGS)
  })

  it('puts the body at the cursor and the properties into the front matter', () => {
    const template = '---\ncourse: Mechanics\ndate: 2026-12-05\n---\n## Problem 1\n'
    expect(insertTemplate('just text', template)).toEqual({
      frontMatter: { from: 0, to: 0, text: '---\ncourse: Mechanics\ndate: 2026-12-05\n---\n' },
      body: '## Problem 1\n'
    })
    const note = '---\ncourse: Old\ntags: [hw]\n---\nbody'
    expect(insertTemplate(note, template).frontMatter).toEqual({
      from: 0,
      to: 31,
      text: '---\ncourse: Old\ndate: 2026-12-05\ntags:\n  - hw\n---\n'
    })
    expect(insertTemplate('x', 'no front matter')).toEqual({ frontMatter: null, body: 'no front matter' })
  })
})

describe('front matter with a block scalar', () => {
  it('ends only at a --- line of its own', () => {
    const note = '---\ndescription: |\n  before\n  ---\n  after\ncourse: Physics\n---\nBody\n'
    const split = splitFrontMatter(note)
    expect(split.data).toEqual({ description: 'before\n---\nafter\n', course: 'Physics' })
    expect(split.body).toBe('Body\n')
    expect(splitFrontMatter('---\n---\ntext').body).toBe('text')
  })
})
