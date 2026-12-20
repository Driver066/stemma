import { describe, expect, it } from 'vitest'
import { domainPixels } from '../../src/shared/plot/domain'
import { readPlot } from '../../src/shared/plot/read'
import { buildScene } from '../../src/shared/plot/scene'
import { sceneSvg, valueTex } from '../../src/shared/plot/svg'

describe('domain coloring', () => {
  it('keeps previews small and draws high-resolution, high-contrast maps in the final SVG', () => {
    const spec = readPlot('w = \\frac{z - 1}{z + 1}')
    const width = (scene: ReturnType<typeof buildScene>): number => {
      const image = scene.shapes[0]
      if (image.kind !== 'image') throw new Error('no image')
      return Buffer.from(image.href.split(',')[1], 'base64').readUInt32BE(16)
    }
    const preview = buildScene(spec, { domainPreview: true })
    const final = buildScene(spec)
    expect(width(preview)).toBeLessThan(preview.width)
    expect(width(final)).toBeGreaterThanOrEqual(final.width * 1.5)
    expect(preview.view).toEqual(final.view)
    const svg = sceneSvg(final)
    expect(svg).toContain('paint-order="stroke fill"')
    expect(svg).toContain('stroke="#172331"')
    expect(svg).toContain('>Re z</text>')
    expect(svg).toContain('>Im z</text>')
    expect(sceneSvg(buildScene(readPlot('y = x')))).not.toContain('stroke="#172331"')
  })

  it('smooths color boundaries while keeping solid patches and transparency', () => {
    const view = { x0: 0, x1: 3, y0: 0, y1: 1 }
    const edge = ({ re }: { re: number }) => ({ re: re < 1.4 ? 0 : Infinity, im: 0 })
    const raw = domainPixels(edge, view, 3, 1, false)
    expect([...raw.slice(4, 8)]).toEqual([255, 255, 255, 255])
    const sharp = domainPixels(edge, view, 3, 1)
    expect([...sharp]).toEqual([0, 0, 0, 255, 128, 128, 128, 255, 255, 255, 255, 255])
    expect([...domainPixels(() => ({ re: NaN, im: 0 }), view, 1, 1)]).toEqual([0, 0, 0, 0])
  })
})

describe('plot readouts', () => {
  it('uses the selected precision in coordinates, statistics and integrals without rounding twice', () => {
    const options = { digits: 9 }
    const points = buildScene(readPlot('A = (1/3, 0), \\text{coordinates}'), options)
    expect(sceneSvg(points)).toContain('(0.333333333, 0)')
    const area = buildScene(readPlot('\\int_0^1 x^2 \\, dx'), options)
    expect(area.legend[0].latex).toContain('0.333333333')
    const stats = buildScene(readPlot('Z \\sim N(0, 1)\nP(Z < 1)'), options)
    expect(stats.legend[1].latex).toContain('0.841344746')
    expect(valueTex(1.23456789e-8, 9)).toBe('1.23456789 \\times 10^{-8}')
  })

  it('keeps item identities and line styles, and gives point coordinates a contrasting outline', () => {
    const scene = buildScene(readPlot('y=x^2, \\text{dashed}\ny=x, \\text{dotted}\nT=(1,1), \\text{coordinates}'))
    expect(scene.legend.map((item) => item.dash)).toEqual(['dashed', 'dotted', undefined])
    const svg = sceneSvg(scene)
    expect(svg).toContain('data-plot-item="0"')
    expect(svg).toMatch(/<circle [^>]*data-plot-item="2"/)
    expect(svg).toMatch(/<text [^>]*fill="currentColor"[^>]*paint-order="stroke fill"/)
  })
})
