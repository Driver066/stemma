import type { WriteResult } from '../../../shared/api'

export type SaveState = 'saved' | 'dirty' | 'saving' | 'conflict' | 'error'

export interface DocumentSaverOptions {
  /** Returns the current text of the document. */
  getContent: () => string
  /** Only replace the version read or explicitly reviewed. */
  write: (content: string, expectedMtimeMs: number) => Promise<WriteResult>
  /** Modification time of the file when it was loaded. */
  mtimeMs: number
  /** How long to wait after the last edit before saving. */
  delayMs: number
  /**
   * Whether edits are saved by themselves, asked at each edit. False leaves
   * them unsaved until `flush`. Without it they always are.
   */
  autoSave?: () => boolean
  onStateChange: (state: SaveState, errorMessage?: string) => void
}

/**
 * Saves one document: shortly after the last edit, on demand, and never over
 * a version of the file that changed on disk behind the editor's back.
 *
 * Saves run one at a time. Edits made while a save is in flight are picked up
 * by a follow-up save.
 */
export class DocumentSaver {
  private version = 0
  private savedVersion = 0
  private mtimeMs: number
  private conflict = false
  private disposed = false
  private paused = false
  private timer: ReturnType<typeof setTimeout> | undefined
  private queue: Promise<void> = Promise.resolve()
  private state: SaveState = 'saved'

  constructor(private readonly options: DocumentSaverOptions) {
    this.mtimeMs = options.mtimeMs
  }

  get isDirty(): boolean {
    return this.version !== this.savedVersion
  }

  /** Counts the edits made: it changes whenever the text does. */
  get editCount(): number {
    return this.version
  }

  get currentState(): SaveState {
    return this.state
  }

  /** The modification time of the version on disk that the editor is based on. */
  get diskMtimeMs(): number {
    return this.mtimeMs
  }

  /** Call after every edit. */
  markChanged(): void {
    this.version++
    if (this.conflict) return
    this.setState('dirty')
    this.schedule()
  }

  /** Saves now if there is anything to save. Resolves when the save has finished. */
  flush(): Promise<void> {
    return this.enqueue()
  }

  /**
   * Treats the file on disk as changed behind the editor's back, so that
   * nothing saves over it until the user chooses, as after a crash whose
   * restored edits were made to an older version of the file. The editor
   * counts as based on `baseMtimeMs`, the version the edits were made to,
   * so that the edits kept against another crash still tell the conflict.
   */
  holdForConflict(baseMtimeMs: number): void {
    clearTimeout(this.timer)
    this.mtimeMs = baseMtimeMs
    this.conflict = true
    this.setState('conflict')
  }

  /** A copy must include the same line endings and notebook data as a regular save. */
  content(): string {
    return this.options.getContent()
  }

  /** A later external save must still be protected after the user reviews a version. */
  overwrite(reviewedMtimeMs: number): Promise<void> {
    return this.enqueue(reviewedMtimeMs)
  }

  /** Resolves a conflict after the editor was reloaded from disk. */
  reloaded(mtimeMs: number): void {
    clearTimeout(this.timer)
    this.mtimeMs = mtimeMs
    this.conflict = false
    this.savedVersion = this.version
    this.setState('saved')
  }

  /**
   * Stops saving until `resume` is called, and resolves once a save that was
   * already under way has finished. Used while the file may be deleted, so
   * that a save cannot bring it back.
   */
  pause(): Promise<void> {
    this.paused = true
    clearTimeout(this.timer)
    return this.queue
  }

  /** Saves again after `pause`, including edits made in the meantime. */
  resume(): void {
    if (!this.paused) return
    this.paused = false
    if (this.isDirty && !this.conflict) this.schedule()
  }

  /** Gives up unsaved changes, for a document whose file is being deleted. */
  discard(): void {
    clearTimeout(this.timer)
    this.savedVersion = this.version
    this.conflict = false
    this.setState('saved')
  }

  dispose(): void {
    this.disposed = true
    clearTimeout(this.timer)
  }

  /** Call when saving by itself is turned on or off: edits not saved yet are saved soon, or wait. */
  autoSaveChanged(): void {
    if (this.isDirty && !this.conflict) this.schedule()
  }

  private schedule(): void {
    clearTimeout(this.timer)
    if (this.disposed || this.paused) return
    if (this.options.autoSave && !this.options.autoSave()) return
    this.timer = setTimeout(() => void this.flush(), this.options.delayMs)
  }

  private enqueue(reviewedMtimeMs?: number): Promise<void> {
    clearTimeout(this.timer)
    const writing = this.queue.then(() => this.save(reviewedMtimeMs))
    // A failed overwrite is reported to its caller. Later retries still run.
    this.queue = writing.catch(() => undefined)
    return writing
  }

  private async save(reviewedMtimeMs?: number): Promise<void> {
    if (this.paused || (reviewedMtimeMs === undefined && (this.conflict || !this.isDirty))) return

    const version = this.version
    this.setState('saving')
    try {
      const result = await this.options.write(
        this.options.getContent(),
        reviewedMtimeMs ?? this.mtimeMs
      )
      if (!result.ok) {
        this.conflict = true
        this.setState('conflict')
        return
      }
      this.mtimeMs = result.mtimeMs
      this.savedVersion = version
      this.conflict = false
      if (this.isDirty) {
        this.setState('dirty')
        this.schedule()
      } else {
        this.setState('saved')
      }
    } catch (error) {
      if (this.conflict) {
        this.setState('conflict')
        throw error
      }
      this.setState('error', error instanceof Error ? error.message : String(error))
    }
  }

  private setState(state: SaveState, errorMessage?: string): void {
    this.state = state
    if (!this.disposed) this.options.onStateChange(state, errorMessage)
  }
}
