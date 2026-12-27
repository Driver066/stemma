/** A viewer's delayed save can be suspended without forgetting a pending edit. */
export class ViewerAutosave {
  private timer: ReturnType<typeof setTimeout> | null = null
  pending = false
  paused = false
  editCount = 0

  constructor(private readonly delay: number, private readonly save: () => Promise<void>) {}

  private stop(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
  }

  private start(): void {
    this.stop()
    this.timer = setTimeout(() => {
      this.cancel()
      void this.save()
    }, this.delay)
  }

  changed(): void {
    this.editCount++
    this.pending = true
    if (!this.paused) this.start()
  }

  cancel(): void {
    this.stop()
    this.pending = false
  }

  pause(): void {
    this.stop()
    this.paused = true
  }

  resume(): void {
    this.paused = false
    if (this.pending) this.start()
  }
}
