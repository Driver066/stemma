import type { Locator, Page } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'

/**
 * Records a scene of the product video one frame at a time.
 *
 * Nothing is recorded in real time: every frame is a screenshot of the window,
 * taken when the script asks for one, so a scene lasts exactly as long as the
 * script says however slow the machine is. The pointer, the camera (the part
 * of the window that fills the picture), the caption and the keys shown are
 * not in the screenshots: they are written beside each frame in the scene's
 * manifest, and scripts/video/compose.py draws them.
 */

/** The size of the window, in CSS pixels. */
export const WIDTH = 1280
export const HEIGHT = 720
export const FPS = 30
/** Device pixels per CSS pixel in the screenshots: enough for the camera to come 1.6 times closer. */
export const SCALE = Number(process.env.STEMMA_VIDEO_SCALE ?? 2)

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

interface Frame {
  /** The screenshot, relative to the scene's folder. */
  file: string
  /** The part of the window shown: x, y, width, height in CSS pixels. */
  cam: [number, number, number, number]
  /** Where the pointer is, or null when it is hidden. */
  mouse: [number, number] | null
  caption: string
  /** A click starts on this frame. */
  click?: true
  /** Keys shown as pressed, such as ⇧⌘E. */
  keys?: string
}

const FULL: Box = { x: 0, y: 0, width: WIDTH, height: HEIGHT }

const ease = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

export class Film {
  private readonly frames: Frame[] = []
  private cam: Box = FULL
  private mouse: [number, number] = [WIDTH * 0.62, HEIGHT * 0.78]
  private pointer = true
  private text = ''
  private shown = ''
  private last: string | null = null
  private shots = 0
  private clicked = false

  private constructor(
    private readonly page: Page,
    private readonly dir: string
  ) {}

  /** A film of `page`, written into `dir`, which is emptied first. */
  static async start(page: Page, dir: string): Promise<Film> {
    await fs.rm(dir, { recursive: true, force: true })
    await fs.mkdir(dir, { recursive: true })
    // A cursor that blinks in real time would flicker at random in frames taken one by one.
    await page.addStyleTag({ content: '.cm-cursorLayer { animation: none !important; }' })
    return new Film(page, dir)
  }

  /** The caption under the window from the next frame on. */
  caption(text: string): void {
    this.text = text
  }

  /** The keys shown as pressed from the next frame on; '' takes them away. */
  keys(text: string): void {
    this.shown = text
  }

  showPointer(shown: boolean): void {
    this.pointer = shown
  }

  private push(): void {
    this.frames.push({
      file: this.last!,
      cam: [this.cam.x, this.cam.y, this.cam.width, this.cam.height],
      mouse: this.pointer ? [this.mouse[0], this.mouse[1]] : null,
      caption: this.text,
      ...(this.clicked ? { click: true as const } : {}),
      ...(this.shown ? { keys: this.shown } : {})
    })
    this.clicked = false
  }

  /** One frame, of the window as it is after `wait` milliseconds. */
  async snap(wait = 90): Promise<void> {
    if (wait > 0) await this.page.waitForTimeout(wait)
    const file = `${String(this.shots++).padStart(5, '0')}.jpg`
    // The whole window: a screenshot of part of it takes hover tooltips away.
    await this.page.screenshot({ path: path.join(this.dir, file), type: 'jpeg', quality: 94 })
    this.last = file
    this.push()
  }

  /** `count` more frames of the last screenshot. */
  private still(count: number): void {
    for (let i = 0; i < count; i++) this.push()
  }

  /** The window as it is, for `seconds`. */
  async hold(seconds: number, wait = 200): Promise<void> {
    const count = Math.max(1, Math.round(seconds * FPS))
    await this.snap(wait)
    this.still(count - 1)
  }

  /** As many frames of the last screenshot as `seconds` take, without looking at the window again. */
  rest(seconds: number): void {
    if (!this.last) throw new Error('rest() before the first frame')
    this.still(Math.max(1, Math.round(seconds * FPS)))
  }

  /** The 16:9 part of the window around `box`, `zoom` times closer at most, kept inside the window. */
  private frameOf(box: Box, zoom: number, pad: number): Box {
    const widest = WIDTH / Math.max(1, Math.min(zoom, 1.6))
    const width = Math.min(WIDTH, Math.max(widest, box.width + 2 * pad, ((box.height + 2 * pad) * WIDTH) / HEIGHT))
    const height = (width * HEIGHT) / WIDTH
    const x = Math.min(WIDTH - width, Math.max(0, box.x + box.width / 2 - width / 2))
    const y = Math.min(HEIGHT - height, Math.max(0, box.y + box.height / 2 - height / 2))
    return { x, y, width, height }
  }

  /**
   * Moves the camera, over `seconds`, to the part of the window around
   * `target` (a box or what a locator finds), or back to the whole window
   * for null. What the window shows does not change meanwhile.
   */
  async camera(target: Box | Locator | null, { zoom = 1.45, pad = 40, seconds = 0.8 } = {}): Promise<void> {
    let to = FULL
    if (target) {
      const box = 'boundingBox' in target ? await target.boundingBox() : target
      if (!box) throw new Error('Nothing to point the camera at')
      to = this.frameOf(box, zoom, pad)
    }
    const from = this.cam
    const count = Math.max(1, Math.round(seconds * FPS))
    if (!this.last) await this.snap()
    for (let i = 1; i <= count; i++) {
      const t = ease(i / count)
      this.cam = {
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        width: from.width + (to.width - from.width) * t,
        height: from.height + (to.height - from.height) * t
      }
      this.push()
    }
    this.cam = to
  }

  /** Puts the camera somewhere at once, for the first frame of a scene. */
  async cut(target: Box | Locator | null, { zoom = 1.45, pad = 40 } = {}): Promise<void> {
    if (!target) {
      this.cam = FULL
      return
    }
    const box = 'boundingBox' in target ? await target.boundingBox() : target
    if (!box) throw new Error('Nothing to point the camera at')
    this.cam = this.frameOf(box, zoom, pad)
  }

  /** Puts the pointer somewhere at once, without frames. */
  async place(x: number, y: number): Promise<void> {
    this.mouse = [x, y]
    await this.page.mouse.move(x, y)
  }

  /**
   * Moves the pointer to (x, y) over `seconds`. With `live`, the real pointer
   * moves with it and each frame is a new screenshot, for what follows the
   * pointer; otherwise the window is looked at again only at the end.
   */
  async glide(x: number, y: number, { seconds, live = false }: { seconds?: number; live?: boolean } = {}): Promise<void> {
    const [fromX, fromY] = this.mouse
    const distance = Math.hypot(x - fromX, y - fromY)
    const count = Math.max(2, Math.round((seconds ?? Math.min(0.9, 0.25 + distance / 1400)) * FPS))
    if (!this.last) await this.snap()
    for (let i = 1; i <= count; i++) {
      const t = ease(i / count)
      this.mouse = [fromX + (x - fromX) * t, fromY + (y - fromY) * t]
      if (live || i === count) {
        await this.page.mouse.move(this.mouse[0], this.mouse[1])
        await this.snap(live ? 30 : 120)
      } else {
        this.push()
      }
    }
  }

  /** Moves the real pointer to (x, y) at once and takes a frame, for a drag that the script steers. */
  async step(x: number, y: number, wait = 40): Promise<void> {
    this.mouse = [x, y]
    await this.page.mouse.move(x, y)
    await this.snap(wait)
  }

  /** Presses the mouse button where the pointer is; the next frame shows the click. */
  async down(): Promise<void> {
    this.clicked = true
    await this.page.mouse.down()
  }

  async up(): Promise<void> {
    await this.page.mouse.up()
  }

  /** The middle of what `target` finds. */
  private async middle(target: Locator): Promise<[number, number]> {
    await target.scrollIntoViewIfNeeded()
    const box = await target.boundingBox()
    if (!box) throw new Error('Nothing to point at')
    return [box.x + box.width / 2, box.y + box.height / 2]
  }

  /** Moves the pointer onto `target`. */
  async hover(target: Locator, options: { seconds?: number; live?: boolean } = {}): Promise<void> {
    const [x, y] = await this.middle(target)
    await this.glide(x, y, options)
  }

  /** Moves the pointer onto `target` and clicks it. `after` seconds of the result follow. */
  async click(target: Locator, { after = 0.4, seconds }: { after?: number; seconds?: number } = {}): Promise<void> {
    await this.hover(target, { seconds })
    this.rest(0.12)
    this.clicked = true
    await this.page.mouse.down()
    await this.page.mouse.up()
    await this.hold(after)
  }

  /** Types `text`, `per` frames a key. */
  async type(text: string, { per = 3 }: { per?: number } = {}): Promise<void> {
    for (const key of text) {
      await this.page.keyboard.type(key)
      await this.snap(60)
      this.still(per - 1)
    }
  }

  /** Presses the keys of `keys` one after the other, `per` frames each. */
  async press(keys: string[], { per = 3 }: { per?: number } = {}): Promise<void> {
    for (const key of keys) {
      await this.page.keyboard.press(key)
      await this.snap(60)
      this.still(per - 1)
    }
  }

  /** Writes the manifest of the scene. */
  async save(): Promise<void> {
    await fs.writeFile(path.join(this.dir, 'frames.json'), JSON.stringify({ width: WIDTH, height: HEIGHT, fps: FPS, scale: SCALE, frames: this.frames }))
  }
}
