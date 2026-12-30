import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { CSSProperties, DragEvent, FormEvent, KeyboardEvent, MouseEvent } from 'react'
import { Calendar, ChevronRight, Ellipsis, FolderPlus, Inbox, Link2, Plus, X } from 'lucide-react'
import type { ContextMenuItem, WorkspaceInfo } from '../../../shared/api'
import { INBOX, addDays, dayOf, daysFrom, doneTasks, dueCount, isDay, isDue, openTasks, parseCapture } from '../../../shared/tasks'
import type { Task, TaskGroup, TaskSource, TaskState } from '../../../shared/tasks'
import type { MessageKey } from '../../../shared/i18n'
import { acceleratorKeys, showKeys } from '../../../shared/shortcuts'
import { recordEvent } from '../exercises/facts'
import { PanelEmpty, PanelHeader } from '../panels/PanelHeader'
import { useSettings } from '../settings'
import { t, useLocale } from '../i18n'
import { motionLevel } from '../motion'
import { newId, taskAct, useTaskState } from '../tasks/store'
import { currentSource, sourceLabel } from '../tasks/source'
import { notices } from '../notifications'
import { chooseTaskTimer, taskTimerMenu, TaskTimer } from './TaskTime'
import { GroupSuggestList, caretMoved, useGroupSuggest } from '../tasks/GroupSuggest'

/**
 * The to-do list of the side bar: groups of tasks, the inbox first. A task
 * is ticked off with a small pop of its circle and a line drawn through
 * it, and then joins the tasks done at the foot of its group. Tasks and
 * groups are dragged to reorder them, and a task is dragged onto another
 * group to move it there.
 */

const FOLDED_KEY = 'stemma.tasks.folded'
const SHOW_DONE_KEY = 'stemma.tasks.showDone'
/** How long a task just ticked off stays in place, by the level of motion, before it joins the tasks done. */
const SETTLE_MS = { full: 700, reduced: 350, off: 0 } as const
/** The type of what is dragged: a task's or a group's id. */
const TASK_TYPE = 'application/x-stemma-task'
const GROUP_TYPE = 'application/x-stemma-task-group'

/** The colors of the groups, by their place: the inbox takes the accent, the others the theme's icon colors in turn. */
export const GROUP_COLORS = [
  'var(--accent)',
  'var(--icon-orange)',
  'var(--icon-green)',
  'var(--icon-purple)',
  'var(--icon-pink)',
  'var(--icon-teal)',
  'var(--icon-yellow)',
  'var(--icon-red)',
  'var(--icon-blue)'
]

/** A group's color, by its place in the list. */
export function groupColor(state: TaskState, group: TaskGroup): string {
  const at = Math.max(0, state.groups.findIndex((each) => each.id === group.id))
  return GROUP_COLORS[at % GROUP_COLORS.length]
}

function savedSet(key: string): Set<string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return new Set(Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [])
  } catch {
    return new Set()
  }
}

function useSavedSet(key: string): [Set<string>, (id: string) => void] {
  const [set, setSet] = useState(() => savedSet(key))
  const toggle = (id: string): void => {
    setSet((before) => {
      const next = new Set(before)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      localStorage.setItem(key, JSON.stringify([...next]))
      return next
    })
  }
  return [set, toggle]
}

/** Today, again after midnight while the panel stays open. */
function useToday(): string {
  const [today, setToday] = useState(() => dayOf(Date.now()))
  useEffect(() => {
    const timer = setInterval(() => setToday(dayOf(Date.now())), 60_000)
    return () => clearInterval(timer)
  }, [])
  return today
}

export function groupName(group: TaskGroup): string {
  return group.id === INBOX ? t('tasks.inbox') : group.name
}

/** How a day due reads beside a task: today, tomorrow, a weekday within the week, or the date. */
export function dueLabel(due: string, today: string): string {
  const days = daysFrom(today, due)
  if (days === 0) return t('tasks.due.today')
  if (days === 1) return t('tasks.due.tomorrow')
  if (days === -1) return t('tasks.due.yesterday')
  const [year, month, date] = due.split('-').map(Number)
  if (days > 1 && days < 7) return t(`timer.garden.weekday${new Date(year, month - 1, date).getDay()}` as MessageKey)
  const sameYear = due.slice(0, 4) === today.slice(0, 4)
  return t(sameYear ? 'tasks.due.date' : 'tasks.due.dateYear', { year: String(year), month: String(month), day: String(date) })
}

/** Whether a task is late, due today, or later, for its color. */
function dueState(due: string, today: string): 'late' | 'today' | 'later' {
  return due < today ? 'late' : due === today ? 'today' : 'later'
}

/** Keep the row in the filtered list until the whole date has been entered. */
function DueField({ task, onClose }: { task: Task; onClose: () => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const typedAt = useRef(-Infinity)
  const closed = useRef(false)
  const finish = (accept: boolean): void => {
    if (closed.current) return
    closed.current = true
    const value = ref.current?.value
    if (accept && value && isDay(value) && value >= '1970-01-01' && value !== task.due) {
      void taskAct({ type: 'due', id: task.id, due: value })
    }
    onClose()
  }
  useEffect(() => {
    const input = ref.current
    if (!input) return
    input.focus()
    // Opening the calendar needs a recent click; after a context menu it may not count, and the field stays to click on.
    try {
      input.showPicker()
    } catch {
      /* the field itself is still there */
    }
  }, [])
  return (
    <input
      ref={ref}
      type="date"
      className="task-due-field"
      aria-label={t('tasks.due')}
      defaultValue={task.due ?? ''}
      onChange={(event) => {
        // A calendar choice commits immediately. A partially typed year or
        // month can already be a valid date, even one outside the filter.
        if (performance.now() - typedAt.current > 200 && isDay(event.currentTarget.value)) finish(true)
      }}
      onKeyDown={(event) => {
        typedAt.current = performance.now()
        if (event.key === 'Enter' || event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          finish(event.key === 'Enter')
        }
      }}
      onBlur={() => finish(true)}
    />
  )
}

/** The ids of tasks just ticked off, kept in place for a moment; the same in every group. */
function useSettling(): [Set<string>, (task: Task) => void] {
  const [settling, setSettling] = useState<Set<string>>(new Set())
  const finish = (task: Task): void => {
    const level = motionLevel()
    const wait = SETTLE_MS[level]
    if (wait === 0) {
      void taskAct({ type: 'done', id: task.id, done: true })
      return
    }
    // Kept at once, so that closing the window meanwhile loses nothing; only the row waits.
    setSettling((before) => new Set(before).add(task.id))
    void taskAct({ type: 'done', id: task.id, done: true })
    setTimeout(
      () =>
        setSettling((before) => {
          const next = new Set(before)
          next.delete(task.id)
          return next
        }),
      wait
    )
  }
  return [settling, finish]
}

const TaskWorkspace = createContext<WorkspaceInfo | null>(null)

interface TasksPanelProps {
  active: boolean
  workspace: WorkspaceInfo
  source: TaskSource | null
  onSource: (source: TaskSource | null) => void
}

export function TasksPanel(props: TasksPanelProps) {
  return <TaskWorkspace.Provider value={props.workspace}><TaskList {...props} /></TaskWorkspace.Provider>
}

function TaskList({ active, workspace, source, onSource }: TasksPanelProps) {
  useLocale()
  const { quickCapture, quickCaptureKey } = useSettings()
  const capture = quickCapture
    ? t('tasks.captureHelp', { key: showKeys(acceleratorKeys(quickCaptureKey), window.stemma.platform) })
    : t('tasks.captureOff')
  const state = useTaskState()
  const today = useToday()
  const [folded, toggleFolded] = useSavedSet(FOLDED_KEY)
  const [showDone, toggleShowDone] = useSavedSet(SHOW_DONE_KEY)
  const [settling, finish] = useSettling()
  const [dueOnly, setDueOnly] = useState(false)
  const count = dueCount(state, today)
  const [adding, setAdding] = useState<string | null>(null)
  const [naming, setNaming] = useState<string | null>(null)
  const [newGroup, setNewGroup] = useState(false)
  const addField = useRef<HTMLInputElement>(null)
  const suggest = useGroupSuggest(addField, state.groups)

  // The field to add a task takes the focus when the panel is shown from the menu.
  useEffect(() => {
    if (active) addField.current?.focus({ preventScroll: true })
  }, [active, source])

  const add = (line: string, group?: string): boolean => {
    const parts = parseCapture(line, state.groups, today)
    if (parts.text === '') return false
    if (!parts.due || parts.due > today) setDueOnly(false)
    const target = parts.group ?? group ?? INBOX
    if (source && !group && folded.has(target)) toggleFolded(target)
    void taskAct({ type: 'add', id: newId(), text: parts.text, group: target, due: parts.due, source: group ? undefined : source ?? undefined })
    if (!group) onSource(null)
    return true
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const field = addField.current
    if (field && add(field.value)) field.value = ''
  }

  return (
    <section className="tasks-panel" aria-label={t('tasks.title')}>
      <PanelHeader title={t('tasks.title')} help={[t('tasks.help'), t('tasks.linkHelp'), capture].join('\n\n')}>
        <button
          type="button"
          className="tasks-due-filter"
          title={t('tasks.badge', { count: String(count) })}
          aria-pressed={dueOnly}
          onClick={() => {
            if (!dueOnly) recordEvent('tasks:filter-due')
            setDueOnly(!dueOnly)
          }}
        >
          {t('tasks.filterDue', { count: String(count) })}
        </button>
        <button type="button" className="icon-button tasks-header-button" title={t('tasks.newGroup')} aria-label={t('tasks.newGroup')} onClick={() => { setDueOnly(false); setNewGroup(true) }}>
          <FolderPlus size={14} />
        </button>
      </PanelHeader>
      <form className="tasks-add" onSubmit={onSubmit}>
        <Plus size={14} aria-hidden="true" />
        <input
          ref={addField}
          type="text"
          placeholder={t('tasks.addPlaceholder')}
          aria-label={t('tasks.add')}
          spellCheck={false}
          onInput={suggest.refresh}
          onClick={suggest.refresh}
          onKeyDown={(event) => {
            if (!suggest.onKeyDown(event) && event.key === 'Escape' && !event.nativeEvent.isComposing) onSource(null)
          }}
          onKeyUp={(event) => caretMoved(event.key) && suggest.refresh()}
          onBlur={suggest.close}
        />
        <button type="button" className="icon-button" title={t('tasks.attach')} aria-label={t('tasks.attach')}
          aria-pressed={!!source} onClick={() => onSource(source ? null : currentSource(workspace.root))}>
          <Link2 size={15} />
        </button>
        <GroupSuggestList suggest={suggest} colorOf={(group) => groupColor(state, group)} />
      </form>
      {source && (
        <button type="button" className="task-location task-pending" title={t('tasks.detach')} onClick={() => onSource(null)}>
          <span>{workspace.sandbox && t('tasks.practice') + ' · '}{sourceLabel(source)}</span>
          <X size={13} aria-label={t('tasks.detach')} />
        </button>
      )}
      <div className="tasks-groups">
        {dueOnly ? (
          <DueTasks state={state} today={today} settling={settling} onFinish={finish} />
        ) : state.groups.map((group, index) => (
          <GroupView
            key={group.id}
            color={GROUP_COLORS[index % GROUP_COLORS.length]}
            group={group}
            state={state}
            today={today}
            folded={folded.has(group.id)}
            onFold={() => toggleFolded(group.id)}
            showDone={showDone.has(group.id)}
            onShowDone={() => toggleShowDone(group.id)}
            settling={settling}
            onFinish={finish}
            adding={adding === group.id}
            onAdding={(on) => setAdding(on ? group.id : null)}
            naming={naming === group.id}
            onNaming={(on) => setNaming(on ? group.id : null)}
            onAdd={(line) => add(line, group.id)}
          />
        ))}
        {newGroup && (
          <NameField
            className="tasks-group-name-field"
            initial=""
            placeholder={t('tasks.groupPlaceholder')}
            onDone={(name) => {
              setNewGroup(false)
              if (name !== null && name.trim() !== '') void taskAct({ type: 'group-add', id: newId(), name })
            }}
          />
        )}
      </div>
      {!dueOnly && state.tasks.length === 0 && state.groups.length === 1 && (
        <PanelEmpty>{t('tasks.empty')}</PanelEmpty>
      )}
    </section>
  )
}

/** A field that names something: Return keeps it, Esc gives up, and so does leaving it empty. */
/** How a name field was left: Return, Esc, or the focus going elsewhere. */
type NameEnd = 'enter' | 'escape' | 'blur'

function NameField({
  initial,
  placeholder,
  className,
  onDone,
  state
}: {
  initial: string
  placeholder: string
  className: string
  onDone: (value: string | null, how: NameEnd) => void
  /** For a field that adds a task: the list, whose groups a `#word` typed in it offers. */
  state?: TaskState
}) {
  const ended = useRef(false)
  const field = useRef<HTMLInputElement>(null)
  const suggest = useGroupSuggest(field, state?.groups ?? [])
  const end = (value: string | null, how: NameEnd): void => {
    if (ended.current) return
    ended.current = true
    onDone(value, how)
  }
  const input = (
    <input
      ref={field}
      className={className}
      type="text"
      defaultValue={initial}
      placeholder={placeholder}
      aria-label={placeholder}
      spellCheck={false}
      autoFocus
      onInput={suggest.refresh}
      onClick={suggest.refresh}
      onKeyUp={(event) => caretMoved(event.key) && suggest.refresh()}
      onKeyDown={(event) => {
        if (suggest.onKeyDown(event)) return
        // Return and Esc while an input method composes are the input method's.
        if (event.nativeEvent.isComposing || event.keyCode === 229) return
        if (event.key === 'Enter') {
          event.preventDefault()
          end(event.currentTarget.value, 'enter')
        } else if (event.key === 'Escape') {
          event.preventDefault()
          end(null, 'escape')
        }
      }}
      onBlur={(event) => end(event.currentTarget.value, 'blur')}
    />
  )
  if (!state) return input
  return (
    <div className="tasks-suggest-anchor">
      {input}
      <GroupSuggestList suggest={suggest} colorOf={(group) => groupColor(state, group)} />
    </div>
  )
}

interface DueTasksProps {
  state: TaskState
  today: string
  settling: Set<string>
  onFinish: (task: Task) => void
}

/** A temporary view across groups. Never reorder the underlying list or unfold a group. */
function DueTasks({ state, today, settling, onFinish }: DueTasksProps) {
  const groups = new Map(state.groups.map((group, index) => [
    group.id, { name: groupName(group), color: GROUP_COLORS[index % GROUP_COLORS.length] }
  ]))
  const due = state.tasks.filter((task) => isDue(task, today, settling.has(task.id)))
  if (!due.length) return <PanelEmpty>{t('tasks.noneDue')}</PanelEmpty>
  const late = due.filter((task) => task.due !== today).sort((a, b) => a.due.localeCompare(b.due))
  const current = due.filter((task) => task.due === today)
  return (
    <>
      {[late, current].map((tasks, index) => tasks.length > 0 && (
        <div className="tasks-list" key={index}>
          <h3 className="tasks-due-section">{t(index === 0 ? 'tasks.overdue' : 'tasks.due.today')}</h3>
          {tasks.map((task) => {
            const group = groups.get(task.group)!
            return (
              <div key={task.id} style={{ '--group-color': group.color } as CSSProperties}>
                <TaskRow task={task} sourceGroup={group.name} state={state} today={today} settling={settling.has(task.id)} onFinish={onFinish} />
              </div>
            )
          })}
        </div>
      ))}
    </>
  )
}

interface GroupViewProps {
  group: TaskGroup
  /** The group's color, by its place, for its circles. */
  color: string
  state: TaskState
  today: string
  folded: boolean
  onFold: () => void
  showDone: boolean
  onShowDone: () => void
  settling: Set<string>
  onFinish: (task: Task) => void
  adding: boolean
  onAdding: (on: boolean) => void
  naming: boolean
  onNaming: (on: boolean) => void
  onAdd: (line: string) => boolean
}

function GroupView(props: GroupViewProps) {
  const { group, state, today, folded, showDone, settling } = props
  const open = openTasks(state, group.id)
  const done = doneTasks(state, group.id)
  // A task just ticked off stays among those to do until it settles.
  const shownDone = done.filter((task) => !settling.has(task.id))
  const [dropping, setDropping] = useState<'group' | 'before' | null>(null)
  const inbox = group.id === INBOX
  const late = open.some((task) => isDue(task, today))

  const menu = async (event: MouseEvent): Promise<void> => {
    event.preventDefault()
    const items: ContextMenuItem[] = [
      { id: 'add', label: t('tasks.add') },
      ...(inbox ? [] : [{ id: 'rename', label: t('tasks.renameGroup') }]),
      { id: 'clear', label: t('tasks.clearDone'), enabled: done.length > 0 },
      ...(inbox ? [] : [{ type: 'separator' as const }, { id: 'remove', label: t('tasks.removeGroup') }])
    ]
    const choice = await window.stemma.showContextMenu(items)
    if (choice === 'add') {
      if (folded) props.onFold()
      props.onAdding(true)
    } else if (choice === 'rename') props.onNaming(true)
    else if (choice === 'clear') void taskAct({ type: 'clear-done', group: group.id })
    else if (choice === 'remove') void taskAct({ type: 'group-remove', id: group.id })
  }

  const onDragOver = (event: DragEvent): void => {
    const types = event.dataTransfer.types
    if (types.includes(TASK_TYPE)) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
      setDropping('group')
    } else if (types.includes(GROUP_TYPE) && !inbox) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
      setDropping('before')
    }
  }

  const onDrop = (event: DragEvent): void => {
    setDropping(null)
    const task = event.dataTransfer.getData(TASK_TYPE)
    const other = event.dataTransfer.getData(GROUP_TYPE)
    if (task) {
      event.preventDefault()
      void taskAct({ type: 'move', id: task, group: group.id, before: null })
    } else if (other && other !== group.id) {
      event.preventDefault()
      void taskAct({ type: 'group-move', id: other, before: group.id })
    }
  }

  return (
    <div className="tasks-group" data-group={group.id} data-dropping={dropping ?? undefined} style={{ '--group-color': props.color } as CSSProperties}>
      <div
        className="tasks-group-head"
        draggable={!inbox && !props.naming}
        onDragStart={(event) => {
          event.dataTransfer.setData(GROUP_TYPE, group.id)
          event.dataTransfer.effectAllowed = 'move'
        }}
        onDragOver={onDragOver}
        onDragLeave={() => setDropping(null)}
        onDrop={onDrop}
        onContextMenu={(event) => void menu(event)}
      >
        {props.naming ? (
          <NameField
            className="tasks-group-name-field"
            initial={group.name}
            placeholder={t('tasks.groupPlaceholder')}
            onDone={(name) => {
              props.onNaming(false)
              if (name !== null && name.trim() !== '') void taskAct({ type: 'group-rename', id: group.id, name })
            }}
          />
        ) : (
          <button type="button" className="tasks-group-toggle" aria-expanded={!folded} onClick={props.onFold} onDoubleClick={() => !inbox && props.onNaming(true)}>
            <ChevronRight size={13} className="tasks-chevron" aria-hidden="true" />
            {inbox && <Inbox size={13} aria-hidden="true" />}
            <span className="tasks-group-name">{groupName(group)}</span>
            {open.length > 0 && (
              <span className="tasks-count" data-late={late || undefined}>
                {open.length}
              </span>
            )}
          </button>
        )}
        <span className="tasks-group-actions">
          <button
            type="button"
            className="icon-button"
            title={t('tasks.addTo', { group: groupName(group) })}
            aria-label={t('tasks.addTo', { group: groupName(group) })}
            onClick={() => {
              if (folded) props.onFold()
              props.onAdding(true)
            }}
          >
            <Plus size={13} />
          </button>
          <button type="button" className="icon-button" title={t('tasks.more')} aria-label={t('tasks.more')} onClick={(event) => void menu(event)}>
            <Ellipsis size={13} />
          </button>
        </span>
      </div>
      {!folded && (
        <div className="tasks-list">
          {open.map((task) => (
            <TaskRow key={task.id} task={task} state={state} today={today} settling={settling.has(task.id)} onFinish={props.onFinish} />
          ))}
          {/* Those ticked off just now stay in place, ticked, for a moment. */}
          {done
            .filter((task) => settling.has(task.id))
            .map((task) => (
              <TaskRow key={task.id} task={task} state={state} today={today} settling onFinish={props.onFinish} />
            ))}
          {props.adding && (
            <NameField
              className="tasks-inline-add"
              initial=""
              placeholder={t('tasks.addPlaceholder')}
              state={props.state}
              onDone={(line, how) => {
                const added = line !== null && props.onAdd(line)
                props.onAdding(false)
                // After Return it is ready for the next one, as in a list on paper; left for elsewhere, it lets the focus go.
                if (added && how === 'enter') setTimeout(() => props.onAdding(true))
              }}
            />
          )}
          {shownDone.length > 0 && (
            <>
              <button type="button" className="tasks-done-toggle" aria-expanded={showDone} onClick={props.onShowDone}>
                <ChevronRight size={12} className="tasks-chevron" aria-hidden="true" />
                {t('tasks.doneCount', { count: String(shownDone.length) })}
              </button>
              {showDone && shownDone.map((task) => <TaskRow key={task.id} task={task} state={state} today={today} settling={false} onFinish={props.onFinish} />)}
            </>
          )}
        </div>
      )}
    </div>
  )
}

interface TaskRowProps {
  task: Task
  sourceGroup?: string
  state: TaskState
  today: string
  settling: boolean
  onFinish: (task: Task) => void
}

function TaskRow({ task, state, today, settling, onFinish, sourceGroup }: TaskRowProps) {
  const workspace = useContext(TaskWorkspace)
  const [editing, setEditing] = useState(false)
  const [dropping, setDropping] = useState(false)
  const [picking, setPicking] = useState(false)
  const ticked = task.done || settling

  const toggle = (): void => {
    if (settling) return
    if (task.done) void taskAct({ type: 'done', id: task.id, done: false })
    else onFinish(task)
  }

  const menu = async (event: MouseEvent): Promise<void> => {
    event.preventDefault()
    event.stopPropagation()
    const monday = addDays(today, ((8 - new Date(`${today}T00:00`).getDay()) % 7) || 7)
    const choice = await window.stemma.showContextMenu([
      { id: 'edit', label: t('tasks.edit') },
      ...(workspace && !workspace.sandbox ? [{ id: 'source', label: t(task.source ? 'tasks.relink' : 'tasks.attach') }] : []),
      ...(task.source ? [{ id: 'detach', label: t(task.practice ? 'tasks.keep' : 'tasks.detach') }] : []),
      { id: 'toggle', label: t(task.done ? 'tasks.markOpen' : 'tasks.markDone') },
      ...(task.done ? [] : [{ label: t('tasks.timers'), items: taskTimerMenu(task.id) }]),
      {
        label: t('tasks.due'),
        items: [
          { id: `due:${today}`, label: t('tasks.due.today') },
          { id: `due:${addDays(today, 1)}`, label: t('tasks.due.tomorrow') },
          { id: `due:${monday}`, label: t('tasks.due.nextWeek') },
          { id: 'pick', label: t('tasks.due.pick') },
          { type: 'separator' },
          { id: 'due:', label: t('tasks.due.clear'), enabled: task.due !== null }
        ]
      },
      {
        label: t('tasks.moveTo'),
        items: state.groups.map((group) => ({ id: `move:${group.id}`, label: groupName(group), checked: group.id === task.group, radio: true }))
      },
      { type: 'separator' },
      { id: 'remove', label: t('tasks.remove') }
    ])
    if (choice === null) return
    if (choice === 'edit') setEditing(true)
    else if (choice === 'source' && workspace) {
      const source = currentSource(workspace.root)
      if (source) void taskAct({ type: 'source', id: task.id, source })
    } else if (choice === 'detach') void taskAct({ type: 'source', id: task.id, source: null })
    else if (choice === 'toggle') toggle()
    else if (choice === 'pick') setPicking(true)
    else if (choice.startsWith('link:') || choice.startsWith('unlink:')) chooseTaskTimer(task.id, choice)
    else if (choice === 'remove') void taskAct({ type: 'remove', id: task.id })
    else if (choice.startsWith('due:')) void taskAct({ type: 'due', id: task.id, due: choice.slice(4) || null })
    else if (choice.startsWith('move:')) void taskAct({ type: 'move', id: task.id, group: choice.slice(5), before: null })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === 'F2') {
      event.preventDefault()
      setEditing(true)
    } else if (event.key === ' ') {
      event.preventDefault()
      toggle()
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      void taskAct({ type: 'remove', id: task.id })
    }
  }

  return (
    <div
      className="task-row"
      data-task={task.id}
      data-done={task.done || undefined}
      data-settling={settling || undefined}
      data-dropping={dropping || undefined}
      tabIndex={0}
      draggable={!sourceGroup && !editing && !picking && !task.done}
      onDragStart={(event) => {
        event.dataTransfer.setData(TASK_TYPE, task.id)
        event.dataTransfer.effectAllowed = 'move'
      }}
      onDragOver={(event) => {
        if (sourceGroup || !event.dataTransfer.types.includes(TASK_TYPE) || task.done) return
        event.preventDefault()
        event.stopPropagation()
        setDropping(true)
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={(event) => {
        setDropping(false)
        const moved = event.dataTransfer.getData(TASK_TYPE)
        if (sourceGroup || !moved || task.done) return
        event.preventDefault()
        event.stopPropagation()
        if (moved !== task.id) void taskAct({ type: 'move', id: moved, group: task.group, before: task.id })
      }}
      onContextMenu={(event) => void menu(event)}
      onKeyDown={onKeyDown}
    >
      <button type="button" className="task-check" role="checkbox" aria-checked={ticked} aria-label={task.text} onClick={toggle}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle className="task-check-ring" cx="8" cy="8" r="6.5" />
          <path className="task-check-tick" d="M4.8 8.3l2.2 2.2 4.2-4.6" />
        </svg>
      </button>
      {editing ? (
        <NameField
          className="task-edit"
          initial={task.text}
          placeholder={t('tasks.addPlaceholder')}
          onDone={(text) => {
            setEditing(false)
            if (text === null) return
            if (text.trim() === '') void taskAct({ type: 'remove', id: task.id })
            else void taskAct({ type: 'edit', id: task.id, text })
          }}
        />
      ) : (
        <span className="task-text" onDoubleClick={() => !task.done && setEditing(true)}>
          <span className="task-words">{task.text}</span>
          {sourceGroup && <span className="task-source" title={sourceGroup}>{sourceGroup}</span>}
          {task.source && <SourceButton id={task.id} source={task.source} practice={task.practice} />}
        </span>
      )}
      {!editing && !picking && <TaskTimer task={task} />}
      {picking && !editing && <DueField task={task} onClose={() => setPicking(false)} />}
      {task.due !== null && !editing && !picking && (
        <button type="button" className="task-due" data-due={task.done ? undefined : dueState(task.due, today)} title={task.due} onClick={() => setPicking(true)}>
          {dueLabel(task.due, today)}
        </button>
      )}
      {task.due === null && !editing && !picking && !task.done && (
        <button type="button" className="icon-button task-set-due" title={t('tasks.due')} aria-label={t('tasks.due')} onClick={() => setPicking(true)}>
          <Calendar size={12} />
        </button>
      )}
    </div>
  )
}

function SourceButton({ id, source, practice }: { id: string; source: TaskSource; practice?: boolean }) {
  const label = sourceLabel(source)
  const location = [source.root, source.path, label].join(' › ')
  const open = async (): Promise<void> => {
    if (!(await window.stemma.tasks.openSource(id).catch(() => false))) {
      notices.publish(t('tasks.openFolder', { root: source.root }))
    }
  }
  return (
    <button type="button" className="task-location" title={location} aria-label={t('tasks.linked', { location })}
      onClick={() => void open()} onDoubleClick={(event) => event.stopPropagation()}>
      <Link2 size={13} aria-hidden="true" />
      <span>{practice && t('tasks.practice') + ' · '}{label}</span>
    </button>
  )
}

/** On the panel's tab: how many tasks are due today or late, if any. */
export function TasksBadge() {
  const state = useTaskState()
  const today = useToday()
  const count = dueCount(state, today)
  if (count === 0) return null
  return (
    <span className="side-tab-badge" data-severity="warning" title={t('tasks.badge', { count: String(count) })}>
      {count > 99 ? '99+' : count}
    </span>
  )
}
