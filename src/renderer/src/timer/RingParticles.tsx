import { useEffect, useRef } from 'react'

/**
 * A few specks of light that drift off the end of a timer's ring while it
 * runs, and fade: something alive in the panel without anything to read.
 * Drawn on a canvas over the ring, only while the timer runs, the panel is
 * in front and the motion setting is full. `fraction` is how far round the
 * ring's end is, from 0 to 1, clockwise from the top.
 */

interface Speck {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
}

/** The ring's radius and the box it is drawn in, as in the ring's own SVG. */
const BOX = 120
const RADIUS = 54
/** Specks a second. */
const RATE = 7
const MOST = 40

export function RingParticles({ fraction, colorFrom }: { fraction: number; colorFrom: () => Element | null }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const where = useRef(fraction)
  where.current = fraction

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return
    const specks: Speck[] = []
    let frame = 0
    let last = performance.now()
    let owed = 0
    let color = 'currentColor'
    let size = 0
    const measure = (): void => {
      const box = element.getBoundingClientRect()
      const ratio = window.devicePixelRatio || 1
      size = box.width
      element.width = Math.round(box.width * ratio)
      element.height = Math.round(box.height * ratio)
      context.setTransform((box.width * ratio) / BOX, 0, 0, (box.height * ratio) / BOX, 0, 0)
      const source = colorFrom()
      if (source) color = getComputedStyle(source).stroke || getComputedStyle(source).color
    }
    measure()
    const resized = new ResizeObserver(measure)
    resized.observe(element)
    let sinceColor = 0
    const draw = (time: number): void => {
      const dt = Math.min(0.1, (time - last) / 1000)
      last = time
      // The ring's colour follows the look and the phase: looked at again now and then.
      sinceColor += dt
      if (sinceColor > 0.5) {
        sinceColor = 0
        const source = colorFrom()
        if (source) color = getComputedStyle(source).stroke || color
      }
      if (size > 0) {
        owed += dt * RATE
        const angle = where.current * 2 * Math.PI - Math.PI / 2
        while (owed >= 1 && specks.length < MOST) {
          owed -= 1
          const out = 6 + Math.random() * 10
          const along = (Math.random() - 0.5) * 8
          specks.push({
            x: BOX / 2 + Math.cos(angle) * (RADIUS + (Math.random() - 0.5) * 3),
            y: BOX / 2 + Math.sin(angle) * (RADIUS + (Math.random() - 0.5) * 3),
            vx: Math.cos(angle) * out - Math.sin(angle) * along,
            vy: Math.sin(angle) * out + Math.cos(angle) * along - 2,
            age: 0,
            life: 1.2 + Math.random() * 1.2,
            size: 0.5 + Math.random() * 0.9
          })
        }
        owed = Math.min(owed, 1)
      }
      context.clearRect(0, 0, BOX, BOX)
      context.fillStyle = color
      for (let index = specks.length - 1; index >= 0; index--) {
        const speck = specks[index]
        speck.age += dt
        if (speck.age >= speck.life) {
          specks.splice(index, 1)
          continue
        }
        speck.x += speck.vx * dt
        speck.y += speck.vy * dt
        const left = 1 - speck.age / speck.life
        context.globalAlpha = 0.65 * left * Math.min(1, speck.age * 6)
        context.beginPath()
        context.arc(speck.x, speck.y, speck.size * (0.6 + 0.4 * left), 0, 2 * Math.PI)
        context.fill()
      }
      context.globalAlpha = 1
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      resized.disconnect()
    }
  }, [colorFrom])

  return <canvas ref={canvas} className="timer-particles" aria-hidden="true" />
}
