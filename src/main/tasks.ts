import { promises as fs } from 'node:fs'
import path from 'node:path'
import { applyTaskAction, asTaskAction, moveTaskSources, normalizeTaskState, visibleTask } from '../shared/tasks'
import type { TaskState } from '../shared/tasks'

/**
 * The to-do list, kept here rather than in a window, so that every window
 * shows the same one and the quick capture can add to it with no window
 * open. It is written to a file in the app's folder after each change.
 */
export class TaskService {
  private state: TaskState = normalizeTaskState(null)
  private writing: Promise<void> = Promise.resolve()
  private readable = false

  constructor(
    private readonly file: string,
    private readonly changed: (state: TaskState) => void,
    private readonly now: () => number = Date.now
  ) {}

  async load(): Promise<void> {
    try {
      const raw = JSON.parse(await fs.readFile(this.file, 'utf8'))
      this.state = normalizeTaskState(raw)
      this.readable = Array.isArray(raw?.tasks)
    } catch (error) {
      this.readable = (error as NodeJS.ErrnoException).code === 'ENOENT'
      if (!this.readable) console.error('Could not read the to-do list:', error)
    }
  }

  /** An unreadable file is not evidence that all tasks (and their recorded time) were deleted. */
  forTimers(): TaskState['tasks'] | null {
    return this.readable ? this.state.tasks : null
  }

  get(): TaskState {
    return this.state
  }

  /** A linked exercise is visible only in the sandbox that created it. */
  forWindow(root?: string | null): TaskState {
    const tasks = this.state.tasks.filter((task) => visibleTask(task, root))
    return { ...this.state, tasks }
  }

  /** Carries out an action sent from a page, and returns the list after it. */
  act(raw: unknown, root?: string | null, sandbox = false): TaskState {
    const action = asTaskAction(raw)
    if ((action.type === 'add' || action.type === 'source') && action.source && action.source.root !== root) {
      throw new TypeError('The source belongs to another workspace')
    }
    if (sandbox && action.type === 'source' && action.source) return this.state
    return this.update(applyTaskAction(this.state, action, this.now(), sandbox ? root : null))
  }

  moveSources(root: string, from: string, to: string): void {
    this.update(moveTaskSources(this.state, root, from, to))
  }

  leaveSandbox(root: string): void {
    const tasks = this.state.tasks.filter((task) => !task.practice || task.source?.root !== root)
    if (tasks.length !== this.state.tasks.length) this.update({ ...this.state, tasks })
  }

  keepPractice(root: string): void {
    let next = this.state
    for (const task of this.state.tasks) {
      if (!task.practice || task.source?.root !== root) continue
      next = applyTaskAction(next, { type: 'source', id: task.id, source: null }, this.now(), root)
    }
    this.update(next)
  }

  private update(next: TaskState): TaskState {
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
    const text = JSON.stringify(this.forWindow(null))
    const file = this.file
    this.writing = this.writing
      .then(async () => {
        await fs.mkdir(path.dirname(file), { recursive: true })
        const temporary = `${file}.${process.pid}.tmp`
        await fs.writeFile(temporary, text, 'utf8')
        await fs.rename(temporary, file)
        // The first successful replacement after a read error makes the list
        // authoritative again. Reconcile the timers with the latest in-memory
        // tasks, including edits queued while this write was in progress.
        if (!this.readable) {
          this.readable = true
          this.changed(this.state)
        }
      })
      .catch((error: unknown) => console.error('Could not keep the to-do list:', error))
  }
}
