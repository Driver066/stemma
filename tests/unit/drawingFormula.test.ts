import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { formulaPicture } from '../../src/renderer/src/drawing/formulaPicture'
import { embeddedFormula, parseDrawing } from '../../src/shared/drawing'

describe('MathJax pictures on the board', () => {
  it.each([
    'sandbox/zh-CN/E 阅读与写作/22 画板/落体公式（Obsidian）.excalidraw.md',
    'sandbox/en/E Reading and writing/22 Drawing/Falling body (Obsidian).excalidraw.md'
  ])('keeps both formulas in proportion on first opening %s', async (file) => {
    const { scene, obsidian } = parseDrawing(file, readFileSync(file, 'utf8'))
    const images = scene.elements.filter((element) => element.type === 'image')
    expect(images).toHaveLength(2)
    for (const image of images) {
      const entry = obsidian!.embedded.find(({ id }) => id === image.fileId)!
      const picture = await formulaPicture(embeddedFormula(entry.written)!)
      expect(picture.error).toBeUndefined()
      expect(Number(image.width)).toBeCloseTo(Number(image.height) * picture.width / picture.height, 2)
    }
  })

  it('distinguishes a syntax error or unknown command from deliberately red text', async () => {
    expect((await formulaPicture('\\dfrac{1}{')).error).toBeTruthy()
    expect((await formulaPicture('\\notARealCommand')).error).toBeTruthy()
    const red = await formulaPicture('\\textcolor{red}{x}')
    expect(red.error).toBeUndefined()
    expect(red.dataURL).toMatch(/^data:image\/svg\+xml;base64,/)
  })

  it('sets a definite width even when a tag makes the SVG request 100%', async () => {
    const picture = await formulaPicture('x = 1 \\tag{1}')
    expect(picture.width).toBeGreaterThan(0)
    const svg = atob(picture.dataURL.split(',')[1])
    expect(svg).toContain('width="' + picture.width + '"')
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"')
  })

  it('does not keep definitions from a discarded preview', async () => {
    expect((await formulaPicture('\\newcommand{\\temporary}{x}\\temporary')).error).toBeUndefined()
    expect((await formulaPicture('\\temporary')).error).toBeTruthy()
  })
})
