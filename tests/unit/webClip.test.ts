import { describe, expect, it } from 'vitest'
import { clipToMarkdown } from '../../src/renderer/src/browser/clipMarkdown'
import { clipFileName, clipFrontMatter, clippedTex, mathMark, pictureName, restoreMath, tidyMarkdown } from '../../src/shared/webClip'

describe('tidyMarkdown', () => {
  it('leaves fenced code as it is, and keeps hard line breaks', () => {
    const markdown = 'Intro   \n\n\n\n```python\ns = \"\"\"a\n\n\nb  \"\"\"\n```\n\nRoses  \nare red  \n\nEnd  '
    expect(tidyMarkdown(markdown)).toBe('Intro\n\n```python\ns = \"\"\"a\n\n\nb  \"\"\"\n```\n\nRoses  \nare red\n\nEnd')
  })

  it('keeps the hard breaks that clipping a <br> makes', () => {
    expect(tidyMarkdown(clipToMarkdown('<p>one<br>two</p>', new Map()))).toBe('one  \ntwo')
  })
})

describe('clipToMarkdown code blocks', () => {
  it('fences code with more backticks than any run in it', () => {
    const markdown = clipToMarkdown('<pre><code>```\n~~~~\nx</code></pre>', new Map())
    expect(markdown).toBe('````\n```\n~~~~\nx\n````')
  })

  it('escapes brackets and spaces in the address of a picture left on the web', () => {
    expect(clipToMarkdown('<p><img src="https://example.org/figure (1).png" alt="Fig"></p>', new Map())).toBe('![Fig](https://example.org/figure%20%281%29.png)')
  })
})

describe('restoreMath', () => {
  const maths = [
    { tex: 'E = mc^2', display: false },
    { tex: '\\int_0^1 x\\,dx', display: true },
    { tex: '{\\displaystyle a\n+ b}', display: false }
  ]

  it('writes math in a line between dollars, and display math between $$ lines', () => {
    expect(restoreMath(`Mass: ${mathMark(0)}.`, maths)).toBe('Mass: $E = mc^2$.')
    expect(restoreMath(mathMark(1), maths)).toBe('$$\n\\int_0^1 x\\,dx\n$$')
    expect(restoreMath(`Inline ${mathMark(1)} here`, maths)).toBe('Inline $$\\int_0^1 x\\,dx$$ here')
  })

  it('keeps quote marks and list indentation round display math', () => {
    expect(restoreMath(`> ${mathMark(1)}`, maths)).toBe('> $$\n> \\int_0^1 x\\,dx\n> $$')
    expect(restoreMath(`- ${mathMark(1)}`, maths)).toBe('- $$\n  \\int_0^1 x\\,dx\n  $$')
  })

  it('takes off Wikipedia’s \\displaystyle and keeps math in a line on one line', () => {
    expect(restoreMath(mathMark(2), maths)).toBe('$a + b$')
    expect(clippedTex('{\\displaystyle x^2}', true)).toBe('x^2')
    expect(clippedTex('{\\displaystyle x}+{y}', false)).toBe('{\\displaystyle x}+{y}')
    expect(clippedTex('{\\displaystyle \\{a\\}}', false)).toBe('\\{a\\}')
  })
})

describe('clipFileName', () => {
  it('makes a file name of the title', () => {
    expect(clipFileName('Chapter 3: Energy | Physics', 'https://a.org/')).toBe('Chapter 3 - Energy - Physics.md')
    expect(clipFileName('What is 1/2 * [x]?', 'https://a.org/')).toBe('What is 1 2 x.md')
    expect(clipFileName('  ', 'https://example.org/page')).toBe('example.org.md')
    expect(clipFileName('x'.repeat(150), 'https://a.org/')).toBe(`${'x'.repeat(100)}.md`)
  })
})

describe('clipFrontMatter', () => {
  it('says where and when the page came from', () => {
    const text = clipFrontMatter({
      title: 'A: B',
      url: 'https://a.org/x',
      author: 'Ada',
      published: '2024-03-05T10:00:00Z',
      description: 'About\n things',
      created: new Date(2026, 11, 14, 9)
    })
    expect(text).toBe(
      '---\ntitle: "A: B"\nsource: https://a.org/x\nauthor: Ada\npublished: 2024-03-05\ncreated: 2026-12-14\ndescription: About things\ntags:\n  - clippings\n---\n'
    )
  })

  it('leaves out what the page does not say', () => {
    expect(clipFrontMatter({ title: 'T', url: 'https://a.org/', created: new Date(2026, 0, 2) })).toBe(
      '---\ntitle: T\nsource: https://a.org/\ncreated: 2026-01-02\ntags:\n  - clippings\n---\n'
    )
  })
})

describe('pictureName', () => {
  it('names a picture by its address and type', () => {
    expect(pictureName('https://a.org/img/Euler%20formula.svg?x=1', 'image/svg+xml', 0)).toBe('Euler-formula.svg')
    expect(pictureName('https://a.org/render', 'image/png', 2)).toBe('render.png')
    expect(pictureName('https://a.org/', 'image/jpeg', 2)).toBe('image-3.jpg')
    expect(pictureName('data:image/png;base64,AAAA', 'image/png', 0)).toBe('image-1.png')
  })
})

describe('clipToMarkdown', () => {
  it('writes notes as Stemma writes them', () => {
    const markdown = clipToMarkdown(
      '<h2>Title</h2><p>Cost $5, <mark>key</mark> and <s>old</s>.</p>' +
        '<ul><li>one<ul><li>inner</li></ul></li><li><input type="checkbox" checked> done</li></ul>' +
        '<ol start="3"><li>three</li><li>four</li></ol>' +
        '<table><tr><td>a</td><td>b|c</td></tr><tr><td>1</td><td>2</td></tr></table>' +
        '<pre class="highlight"><code class="language-cpp">int main() {}\n</code></pre>'
    )
    expect(tidyMarkdown(markdown)).toBe(
      [
        '## Title',
        '',
        'Cost \\$5, ==key== and ~~old~~.',
        '',
        '- one',
        '  - inner',
        '- [x] done',
        '',
        '3. three',
        '4. four',
        '',
        '| a | b\\|c |',
        '| --- | --- |',
        '| 1 | 2 |',
        '',
        '```cpp',
        'int main() {}',
        '```'
      ].join('\n')
    )
  })

  it('links pictures saved with the note, and others on the web', () => {
    const pictures = new Map([['https://a.org/a.png', '![[a.png]]']])
    expect(clipToMarkdown('<p><img src="https://a.org/a.png"> <img src="https://a.org/b c.png" alt="B"> <img src="blob:x"></p>', pictures)).toBe(
      '![[a.png]] ![B](https://a.org/b%20c.png)'
    )
  })
})
