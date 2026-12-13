import { describe, expect, it } from 'vitest'
import { addCjkSpaces, cjkSpacePositions } from '../../src/shared/cjkSpacing'

describe('addCjkSpaces', () => {
  it('puts spaces between Chinese and Latin letters or digits', () => {
    expect(addCjkSpaces('用Python算3次')).toBe('用 Python 算 3 次')
    expect(addCjkSpaces('第1章Newton定律')).toBe('第 1 章 Newton 定律')
    expect(addCjkSpaces('θ角和α粒子')).toBe('θ 角和 α 粒子')
  })

  it('leaves text that has its spaces, and punctuation, alone', () => {
    expect(addCjkSpaces('用 Python 算 3 次')).toBe('用 Python 算 3 次')
    expect(addCjkSpaces('好，OK。')).toBe('好，OK。')
    expect(addCjkSpaces('English only, 1 + 2')).toBe('English only, 1 + 2')
  })

  it('keeps tails such as %, ++ and # with their word', () => {
    expect(addCjkSpaces('涨了100%的价')).toBe('涨了 100% 的价')
    expect(addCjkSpaces('学C++语言')).toBe('学 C++ 语言')
    expect(addCjkSpaces('用C#写')).toBe('用 C# 写')
  })

  it('does not touch code, math, links, tags or front matter', () => {
    expect(addCjkSpaces('写`print(1)`就行')).toBe('写`print(1)`就行')
    expect(addCjkSpaces('设$x$为a值')).toBe('设$x$为 a 值')
    expect(addCjkSpaces('见[[笔记A]]和[链接](https://a.com/中文b)')).toBe('见[[笔记A]]和[链接](https://a.com/中文b)')
    expect(addCjkSpaces('标签 #物理a 不动')).toBe('标签 #物理a 不动')
    expect(addCjkSpaces('---\ntitle: 中文abc\n---\n正文abc')).toBe('---\ntitle: 中文abc\n---\n正文 abc')
    expect(addCjkSpaces('前文\n```python\nx = "中文abc"\n```\n后文abc')).toBe('前文\n```python\nx = "中文abc"\n```\n后文 abc')
    expect(addCjkSpaces('$$\n\\text{速度v}\n$$\n速度v')).toBe('$$\n\\text{速度v}\n$$\n速度 v')
    expect(addCjkSpaces('%%注释abc%%正文abc')).toBe('%%注释abc%%正文 abc')
    expect(addCjkSpaces('打开https://example.com/a看')).toBe('打开https://example.com/a看')
    expect(addCjkSpaces('<span style="color:red">红色red</span>')).toBe('<span style="color:red">红色 red</span>')
  })

  it('puts spaces outside emphasis marks', () => {
    expect(addCjkSpaces('这是**bold**文字')).toBe('这是 **bold** 文字')
    expect(addCjkSpaces('**中文**English')).toBe('**中文** English')
    expect(addCjkSpaces('English**中文**')).toBe('English **中文**')
    expect(addCjkSpaces('高亮==ab==和~~cd~~删除')).toBe('高亮 ==ab== 和 ~~cd~~ 删除')
  })

  it('works inside quotes, lists and callouts', () => {
    expect(addCjkSpaces('> [!note] 标题abc\n> 内容abc')).toBe('> [!note] 标题 abc\n> 内容 abc')
    expect(addCjkSpaces('- 第1项\n- 第2项')).toBe('- 第 1 项\n- 第 2 项')
    // A code block that starts on a list item's line is code too.
    expect(addCjkSpaces('- ```python\n  name = "中文abc"\n  ```\n正文abc')).toBe('- ```python\n  name = "中文abc"\n  ```\n正文 abc')
    expect(addCjkSpaces('1. ```\n   中文abc\n   ```\n正文abc')).toBe('1. ```\n   中文abc\n   ```\n正文 abc')
    expect(addCjkSpaces('- > ```python\n  > name = "中文abc"\n  > ```\n正文abc')).toBe('- > ```python\n  > name = "中文abc"\n  > ```\n正文 abc')
    expect(addCjkSpaces('- - ```\n    中文abc\n    ```\n正文abc')).toBe('- - ```\n    中文abc\n    ```\n正文 abc')
    // A list marker before backticks inside a block is code, not the end of the block.
    expect(addCjkSpaces('```\n- ```\nname = "中文abc"\n```\n正文abc')).toBe('```\n- ```\nname = "中文abc"\n```\n正文 abc')
  })

  it('leaves indented code and reference link destinations alone', () => {
    expect(addCjkSpaces('<pre><code>print("中文abc")</code></pre>看abc')).toBe('<pre><code>print("中文abc")</code></pre>看 abc')
    expect(addCjkSpaces('<pre>print("中文abc $$")</pre>正文abc')).toBe('<pre>print("中文abc $$")</pre>正文 abc')
    expect(addCjkSpaces('<pre>\nx = "中文abc $$"\n</pre>\n正文abc')).toBe('<pre>\nx = "中文abc $$"\n</pre>\n正文 abc')
    expect(addCjkSpaces('按<KBD>Ctrl键a</KBD>和<span>文字abc</span>')).toBe('按<KBD>Ctrl键a</KBD>和<span>文字 abc</span>')
    expect(addCjkSpaces('[文档](notes/(draft)中文abc.md)看abc')).toBe('[文档](notes/(draft)中文abc.md)看 abc')
    expect(addCjkSpaces('运行`print("中文abc $$")`再看abc')).toBe('运行`print("中文abc $$")`再看 abc')
    expect(addCjkSpaces('段落abc\n\n    name = "中文abc"\n\n正文abc')).toBe('段落 abc\n\n    name = "中文abc"\n\n正文 abc')
    expect(addCjkSpaces('段落\n\n\tx = "中文abc"')).toBe('段落\n\n\tx = "中文abc"')
    // Indented under a list item, it is the item's own text.
    expect(addCjkSpaces('- 项目\n\n    续写abc')).toBe('- 项目\n\n    续写 abc')
    expect(addCjkSpaces('[doc]: notes/中文abc.md\n\n看[doc]了解abc')).toBe('[doc]: notes/中文abc.md\n\n看[doc]了解 abc')
  })
})

describe('cjkSpacePositions', () => {
  it('gives only the positions in the stretch asked for', () => {
    const text = '甲a乙b丙'
    expect(cjkSpacePositions(text)).toEqual([1, 2, 3, 4])
    expect(cjkSpacePositions(text, 2, 3)).toEqual([2, 3])
  })
})

