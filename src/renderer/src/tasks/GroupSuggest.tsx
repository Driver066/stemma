import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, RefObject } from 'react'
import { groupWord, groupWordAt, groupsMatching } from '../../../shared/tasks'
import { recordEvent } from '../exercises/facts'
import type { GroupWord, TaskGroup } from '../../../shared/tasks'

/**
 * The groups offered while a `#word` is typed in a field that adds a task:
 * ↑ and ↓ move through them, Return or Tab puts the one chosen in as its
 * `#word`, and Esc puts the list away. A click picks one too.
 */

export interface GroupSuggest {
  /** The groups offered, none when there is no `#word` at the caret. */
  options: TaskGroup[]
  /** The one chosen of them. */
  index: number
  /** Looks again at the word at the caret, after the field changed or its caret moved. */
  refresh: () => void
  /** Handles a key for the list, and says so: then the field should leave it alone. */
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => boolean
  /** Puts a group in, in place of the `#word` typed. */
  pick: (group: TaskGroup) => void
  /** Puts the list away. */
  close: () => void
}

/**
 * The list for `field`, from `groups`. `setValue` gives a field whose text
 * React holds its new text; for another the text is set on the field.
 */
export function useGroupSuggest(field: RefObject<HTMLInputElement | null>, groups: readonly TaskGroup[], setValue?: (value: string) => void): GroupSuggest {
  const [word, setWord] = useState<(GroupWord & { options: TaskGroup[] }) | null>(null)
  const [index, setIndex] = useState(0)
  const pendingCaret = useRef<number | null>(null)

  // Once React commits the suggestion, place the caret before the next keystroke.
  // Waiting for a frame can move it back into text already typed after the group.
  useLayoutEffect(() => {
    const caret = pendingCaret.current
    if (caret === null) return
    pendingCaret.current = null
    field.current?.setSelectionRange(caret, caret)
  }, [field, word])

  const refresh = (): void => {
    const element = field.current
    if (!element) return
    const found = groupWordAt(element.value, element.selectionStart ?? element.value.length)
    const options = found ? groupsMatching(found.query, groups) : []
    setWord(found && options.length > 0 ? { ...found, options } : null)
    setIndex(0)
  }

  const close = (): void => setWord(null)

  const pick = (group: TaskGroup): void => {
    const element = field.current
    if (!element || !word) return
    const after = element.value.slice(word.to).replace(/^\s+/u, '')
    const put = `${groupWord(group)} `
    const value = element.value.slice(0, word.from) + put + after
    if (setValue) setValue(value)
    else element.value = value
    pendingCaret.current = word.from + put.length
    setWord(null)
    recordEvent('tasks:suggest')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): boolean => {
    // Keys while an input method composes are the input method's.
    if (!word || event.nativeEvent.isComposing || event.keyCode === 229) return false
    const count = word.options.length
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      setIndex((index + (event.key === 'ArrowDown' ? 1 : count - 1)) % count)
    } else if ((event.key === 'Enter' || event.key === 'Tab') && !event.shiftKey) {
      const chosen = word.options[Math.min(index, count - 1)]
      // A group's whole name typed already: Return adds the task, as it would with no list.
      if (event.key === 'Enter' && groupWord(chosen).slice(1).toLowerCase() === word.query.replace(/\s+/gu, '').toLowerCase()) {
        close()
        return false
      }
      pick(chosen)
    } else if (event.key === 'Escape') {
      close()
    } else {
      return false
    }
    event.preventDefault()
    event.stopPropagation()
    return true
  }

  return {
    options: word?.options ?? [],
    index,
    refresh,
    onKeyDown,
    pick,
    close
  }
}

/** True for a key that moves the caret along the field, after which the word at the caret is looked at again. */
export function caretMoved(key: string): boolean {
  return key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Home' || key === 'End'
}

/** The list itself, under its field; `colorOf` gives a group's color. */
export function GroupSuggestList({ suggest, colorOf, className = '' }: { suggest: GroupSuggest; colorOf: (group: TaskGroup) => string; className?: string }) {
  if (suggest.options.length === 0) return null
  return (
    <ul className={`tasks-suggest ${className}`} role="listbox">
      {suggest.options.map((group, at) => (
        <li
          key={group.id}
          role="option"
          aria-selected={at === suggest.index}
          className="tasks-suggest-item"
          style={{ '--group-color': colorOf(group) } as CSSProperties}
          // Picked before the field loses the focus.
          onMouseDown={(event) => {
            event.preventDefault()
            suggest.pick(group)
          }}
        >
          <span className="tasks-suggest-dot" aria-hidden="true" />
          {group.name}
        </li>
      ))}
    </ul>
  )
}
