import { ListTodo, Timer } from 'lucide-react'
import type { ContextMenuItem } from '../../../shared/api'
import { INBOX } from '../../../shared/tasks'
import type { Task } from '../../../shared/tasks'
import { countingTask, taskElapsed } from '../../../shared/taskTime'
import { nextDeadline, settle, stopwatchClock, TIMER_KINDS } from '../../../shared/timer'
import type { TimerKind, TimerState } from '../../../shared/timer'
import { t } from '../i18n'
import { useTaskState } from '../tasks/store'
import { getTimerState, showLinkedTimer, timerAct, useNow, useTimerState } from '../timer/store'

/** Redraw just the time, without re-rendering a long menu of tasks with every tick. */
function Total({ state, id }: { state: TimerState; id: string }) {
  const running = TIMER_KINDS.some((kind) => countingTask(state, kind) === id)
  const now = useNow(running, 500)
  // The alarm can be on its way from the main process, especially after waking.
  const deadline = nextDeadline(state)
  const current = deadline !== null && deadline <= now ? settle(state, now).state : state
  const time = stopwatchClock(taskElapsed(current, id, now), false)
  const label = t('timer.taskTotal', { time })
  return <span className="task-total" data-running={running || undefined} title={label} aria-label={label}>{time}</span>
}

/** Choose among the tasks still to do. With no tasks the timer needs no extra controls. */
export function TimerTaskPicker({ state, kind }: { state: TimerState; kind: TimerKind }) {
  const { groups, tasks } = useTaskState()
  const open = tasks.filter((task) => !task.done)
  if (!open.length) return null
  const id = state.taskTime.links[kind]
  const linked = open.find((task) => task.id === id)
  const byGroup = new Map<string, Task[]>()
  for (const task of open) {
    const list = byGroup.get(task.group)
    if (list) list.push(task)
    else byGroup.set(task.group, [task])
  }
  return (
    <label className="timer-task">
      <ListTodo size={14} aria-hidden="true" />
      <select
        aria-label={t('timer.task')}
        title={linked?.text ?? t('timer.task')}
        value={linked?.id ?? ''}
        onChange={(event) => timerAct({ type: 'link-task', timer: kind, id: event.target.value || null })}
      >
        <option value="">{t(linked ? 'timer.unlink' : 'timer.task')}</option>
        {groups.map((group) => {
          const options = byGroup.get(group.id)
          if (!options) return null
          return (
            <optgroup key={group.id} label={group.id === INBOX ? t('tasks.inbox') : group.name}>
              {options.map((task) => <option key={task.id} value={task.id}>{task.text}</option>)}
            </optgroup>
          )
        })}
      </select>
      {linked && <Total state={state} id={linked.id} />}
    </label>
  )
}

export function taskTimerMenu(id: string): ContextMenuItem[] {
  const { links } = getTimerState().taskTime
  return TIMER_KINDS.map((kind) => {
    const linked = links[kind] === id
    return {
      id: (linked ? 'unlink:' : 'link:') + kind,
      label: t(linked ? 'tasks.unlinkTimer' : 'tasks.linkTimer', { timer: t(`timer.${kind}`) })
    }
  })
}

export function chooseTaskTimer(id: string, choice: string | null): void {
  for (const timer of TIMER_KINDS) {
    if (choice === 'link:' + timer) {
      timerAct({ type: 'link-task', timer, id })
      showLinkedTimer.publish(timer)
    } else if (choice === 'unlink:' + timer && getTimerState().taskTime.links[timer] === id) {
      timerAct({ type: 'link-task', timer, id: null })
    }
  }
}

export function TaskTimer({ task }: { task: Task }) {
  const state = useTimerState()
  const show = Object.hasOwn(state.taskTime.totals, task.id) || Object.values(state.taskTime.links).includes(task.id)
  if (task.done) return show ? <Total state={state} id={task.id} /> : null
  const open = async (): Promise<void> => {
    chooseTaskTimer(task.id, await window.stemma.showContextMenu(taskTimerMenu(task.id)))
  }
  return (
    <button
      type="button"
      className="task-timer"
      data-visible={show || undefined}
      aria-haspopup="menu"
      aria-label={show ? undefined : t('tasks.timers')}
      title={t('tasks.timers')}
      onClick={() => void open()}
    >
      <Timer size={13} aria-hidden="true" />
      {show && <Total state={state} id={task.id} />}
    </button>
  )
}
