import { createContext, useContext, useReducer, useRef, useState } from 'react'
import type { Dispatch, KeyboardEvent, ReactNode, RefObject } from 'react'
import type { ChemicalElement, ElementCategory } from '../../../shared/chemistry/element'
import { getLocale, t } from '../i18n'
import { initialTable, updateTable } from './periodic'
import type { TableAction, TableState } from './periodic'

interface TableContextValue {
  state: TableState
  dispatch: Dispatch<TableAction>
  visible: boolean
  setVisible(visible: boolean): void
  sideDetails: boolean
  /** The table and its inspector can be on opposite sides of the workspace. */
  grid: RefObject<HTMLDivElement | null>
  actions: RefObject<HTMLDivElement | null>
  search: RefObject<HTMLInputElement | null>
}

const TableContext = createContext<TableContextValue | null>(null)

export function ChemistryProvider({ children, sidebarOpen }: { children: ReactNode; sidebarOpen: boolean }) {
  const [state, dispatch] = useReducer(updateTable, initialTable)
  const [visible, setVisible] = useState(false)
  const grid = useRef<HTMLDivElement>(null)
  const actions = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  return (
    <TableContext.Provider value={{ state, dispatch, grid, actions, search, visible, setVisible, sideDetails: visible && sidebarOpen }}>
      {children}
    </TableContext.Provider>
  )
}

export function useTable(): TableContextValue {
  return useContext(TableContext)!
}

export function nameOf(element: ChemicalElement): string {
  return getLocale() === 'zh-CN' ? element.name.zh : element.name.en
}

export function categoryLabel(category: ElementCategory): string {
  return t(`chem.category.${category}`)
}

export function locationOf(element: ChemicalElement): string {
  return t(element.group === null ? 'chem.placeF' : 'chem.placeGroup', {
    period: String(element.period), group: String(element.group ?? ''), block: element.block
  })
}

/** Only handle keys inside the chemistry surface. Leave editors and IMEs alone. */
export function useTableKeys() {
  const { state, dispatch, search } = useTable()
  return (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.metaKey || event.ctrlKey || event.altKey) return
    if (event.key === '/' && !(event.target instanceof HTMLInputElement)) {
      event.preventDefault()
      search.current?.focus()
      search.current?.select()
    } else if (event.key === 'Escape') {
      if (state.query) dispatch({ type: 'search', query: '' })
      else if (state.category) dispatch({ type: 'category', category: state.category })
      else if (state.pinned) dispatch({ type: 'pin' })
      else return
      event.preventDefault()
    }
  }
}
