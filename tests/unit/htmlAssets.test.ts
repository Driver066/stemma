import { describe, expect, it } from 'vitest'
import { previewAssetPath, styleText } from '../../src/renderer/src/editor/htmlAssets'

describe('assets for a static HTML preview', () => {
  const page = 'web/pages/index.htm'

  it('resolves relative stylesheets and images in the workspace, including spaces and non-ASCII names', () => {
    expect(previewAssetPath(page, '../css/主题%20A.CSS?v=4', 'style')).toBe('web/css/主题 A.CSS')
    expect(previewAssetPath(page, './images/sky%23blue.png#part', 'image')).toBe('web/pages/images/sky#blue.png')
    expect(previewAssetPath(page, '../../logo.svg', 'image')).toBe('logo.svg')
    expect(previewAssetPath('index.html', 'theme.css', 'style')).toBe('theme.css')
  })

  it.each([
    'https://example.org/a.css', '//example.org/a.css', '/a.css', 'file:///a.css',
    'stemma-file://workspace/a.css', 'data:text/css,a.css', 'C:\\a.css', 'http%3A/a.css',
    '../../../a.css', '%2e%2e/a.css', '%2F/a.css', 'a%5Cb.css', '.private/a.css', 'a%00.css', '%xy.css',
    'readme.md', 'a.css.js', 'a.css/../page.html', '#a.css', '?a.css'
  ])('ignores unsafe or unrelated stylesheet references such as %s', (reference) => {
    expect(previewAssetPath(page, reference, 'style')).toBeNull()
  })

  it('does not treat stylesheets as pictures or load external pictures', () => {
    expect(previewAssetPath(page, 'theme.css', 'image')).toBeNull()
    expect(previewAssetPath(page, 'https://example.org/image.png', 'image')).toBeNull()
  })

  it('keeps apparent end tags from a linked stylesheet inside the style element', () => {
    const css = '/* </StYlE ><meta http-equiv="refresh"> */ p { color: navy }'
    expect(styleText(css)).not.toMatch(/<\/style/i)
    expect(styleText(css)).toContain('p { color: navy }')
  })
})
