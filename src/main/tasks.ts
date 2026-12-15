import { promises as fs } from 'node:fs'
import path from 'node:path'
import { applyTaskAction, asTaskAction, normalizeTaskState } from '../shared/tasks'
import type { TaskState } from '../shared/tasks'

/**
 * The to-do list, kept here rather than in a window, so that every window
 * shows the same one and the quick capture can add to it with no window
 * open. It is written to a file in the app's folder after each change.
 */
export class TaskService {
  private state: TaskState = normalizeTaskState(null)
  private writing: Promise<void> = Promise.resolve()

  constructor(
    private readonly file: string,
    private readonly changed: (state: TaskState) => void,
    private readonly now: () => number = Date.now
  ) {}

  async load(): Promise<void> {
    try {
      this.state = normalizeTaskState(JSON.parse(await fs.readFile(this.file, 'utf8')))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Could not read the to-do list:', error)
    }
  }

  get(): TaskState {
    return this.state
  }

  /** Carries out an action sent from a page, and returns the list after it. */
  act(raw: unknown): TaskState {
    const next = applyTaskAction(this.state, asTaskAction(raw), this.now())
    if (next !== this.state) {
      this.state = next
      this.changed(next)
      this.store()
    }
    return this.state
  }

  /** Waits until the writes asked for so far are done. */
  flush(): Promise<void> {
    return this.writing
  }

  private store(): void {
    const text = JSON.stringify(this.state)
    const file = this.file
    this.writing = this.writing
      .then(async () => {
        await fs.mkdir(path.dirname(file), { recursive: true })
        const temporary = `${file}.${process.pid}.tmp`
        await fs.writeFile(temporary, text, 'utf8')
        await fs.rename(temporary, file)
      })
      .catch((error: unknown) => console.error('Could not keep the to-do list:', error))
  }
}
