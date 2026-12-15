import { useEffect, useRef, useState } from 'react'
import { Calendar, Inbox, ListTodo } from 'lucide-react'
import type { CSSProperties } from 'react'
import { INBOX, dayOf, defaultTaskState, parseCapture } from '../../../shared/tasks'
import type { TaskState } from '../../../shared/tasks'
import { t, useLocale } from '../i18n'
import { GROUP_COLORS, dueLabel, groupColor, groupName } from '../components/TasksPanel'
import { GroupSuggestList, caretMoved, useGroupSuggest } from './GroupSuggest'

/**
 * The page of the quick-capture window: one field, opened by a key from
 * any app. Return adds what was typed to the to-do list (the inbox, or the
 * group a `#word` names) and closes the window; Esc closes it.
 */
export function QuickCapture() {
  useLocale()
  const [state, setState] = useState<TaskState>(defaultTaskState)
  const [line, setLine] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const suggest = useGroupSuggest(field, state.groups, setLine)

  useEffect(() => {
    document.documentElement.dataset.view = 'quick-capture'
    document.documentElement.dataset.platform = window.stemma.platform
    void window.stemma.tasks.get().then(setState)
    field.current?.focus()
  }, [])

  const today = dayOf(Date.now())
  const parts = parseCapture(line, state.groups, today)
  const groupIndex = Math.max(0, state.groups.findIndex((each) => each.id === parts.group))
  const group = state.groups[groupIndex]

  return (
    <form
      className="quick-capture"
      onSubmit={(event) => {
        event.preventDefault()
        if (parts.text === '') window.stemma.tasks.closeCapture()
        else void window.stemma.tasks.capture(line)
      }}
    >
      <div className="quick-capture-field">
        <ListTodo size={18} aria-hidden="true" />
        <input
          ref={field}
          type="text"
          value={line}
          placeholder={t('tasks.capturePlaceholder')}
          aria-label={t('tasks.capture')}
          spellCheck={false}
          autoFocus
          onChange={(event) => setLine(event.target.value)}
          onInput={suggest.refresh}
          onClick={suggest.refresh}
          onKeyUp={(event) => caretMoved(event.key) && suggest.refresh()}
          onKeyDown={(event) => {
            if (suggest.onKeyDown(event)) return
            // Esc while an input method composes gives up the composition, not the window.
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'Escape') {
              event.preventDefault()
              window.stemma.tasks.closeCapture()
            }
          }}
        />
      </div>
      <div className="quick-capture-hint">
        {suggest.options.length > 0 ? (
          <GroupSuggestList suggest={suggest} colorOf={(each) => groupColor(state, each)} className="quick-capture-suggest" />
        ) : (
          <span className="quick-capture-target">
            <span className="quick-capture-chip" style={{ '--group-color': GROUP_COLORS[groupIndex % GROUP_COLORS.length] } as CSSProperties}>
              {group.id === INBOX ? <Inbox size={12} aria-hidden="true" /> : <span className="quick-capture-dot" aria-hidden="true" />}
              {t('tasks.captureTo', { group: groupName(group) })}
            </span>
            {parts.due !== null && (
              <span className="quick-capture-chip">
                <Calendar size={12} aria-hidden="true" />
                {dueLabel(parts.due, today)}
              </span>
            )}
          </span>
        )}
        <span>{t('tasks.captureKeys')}</span>
      </div>
    </form>
  )
}
