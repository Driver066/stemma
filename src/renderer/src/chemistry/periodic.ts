import { cellOf, ELEMENTS, elementBySymbol } from '../../../shared/chemistry/element'
import type { ChemicalElement, ElementCategory } from '../../../shared/chemistry/element'
import { parseSpecies } from '../../../shared/chemistry/formula'
import type { Species } from '../../../shared/chemistry/formula'
import { searchElements } from '../../../shared/chemistry/search'

export interface TableState {
  query: string
  /** null means browsing the whole table. An empty array is an unsuccessful lookup. */
  matches: ChemicalElement[] | null
  selected: ChemicalElement
  pinned: ChemicalElement | null
  formula: Species | null
  /** Inspect a constituent without losing the formula or its insertion actions. */
  part: ChemicalElement | null
  category: ElementCategory | null
  heat: boolean
}

export const initialTable: TableState = {
  query: '', matches: null, selected: elementBySymbol('Fe')!, pinned: null,
  formula: null, part: null, category: null, heat: false
}

export type TableAction =
  | { type: 'search'; query: string }
  | { type: 'candidate'; element: ChemicalElement }
  | { type: 'select'; element: ChemicalElement; standalone?: boolean }
  | { type: 'pin' | 'swap' }
  | { type: 'category'; category: ElementCategory }
  | { type: 'heat'; on: boolean }

export function currentElement(state: TableState): ChemicalElement | null {
  if (state.formula) return state.part
  return state.matches?.length === 0 ? null : state.selected
}

function formulaOf(query: string): Species | null {
  // Case matters here, before the case-insensitive element lookup: Co and CO differ.
  if (!query || elementBySymbol(query) || /^\d+$/.test(query)) return null
  const species = parseSpecies(query)
  if (!species || species.electron || species.isotope || !species.atoms.size) return null
  for (const count of species.atoms.values()) if (!Number.isSafeInteger(count) || count <= 0) return null
  return species
}

/** Both surfaces use these transitions. In particular a new selection ends a stale filter. */
export function updateTable(state: TableState, action: TableAction): TableState {
  const browse = { ...initialTable, selected: state.selected, pinned: state.pinned, heat: state.heat }
  switch (action.type) {
    case 'search': {
      const text = action.query.trim()
      if (!text) return { ...browse, query: action.query }
      const formula = formulaOf(text)
      if (formula) return { ...browse, query: action.query, pinned: null, formula }
      const matches = searchElements(text)
      return { ...browse, query: action.query, matches, selected: matches[0] ?? state.selected }
    }
    case 'candidate':
      return { ...state, selected: action.element }
    case 'select':
      if (!action.standalone && state.formula?.atoms.has(action.element.symbol)) {
        return { ...state, selected: action.element, part: action.element }
      }
      return { ...browse, selected: action.element, category: state.category === action.element.category ? state.category : null }
    case 'pin':
      return { ...browse, pinned: state.pinned ? null : state.selected }
    case 'swap':
      return state.pinned ? { ...browse, selected: state.pinned, pinned: state.selected } : state
    case 'category': {
      const category = action.category
      if (state.category === category) return browse
      const selected = state.selected.category === category ? state.selected : ELEMENTS.find((each) => each.category === category)!
      return { ...browse, category, selected }
    }
    case 'heat':
      return { ...state, heat: action.on, category: null }
  }
}

export function gridEntry(state: TableState): ChemicalElement {
  return currentElement(state) ?? (state.formula ? elementBySymbol([...state.formula.atoms.keys()][0])! : state.selected)
}

/** Follow the printed row or column, skipping holes and including the two detached rows. */
export function gridNeighbour(element: ChemicalElement, key: string): ChemicalElement | undefined {
  const vertical = key === 'ArrowUp' || key === 'ArrowDown'
  const fixed = vertical ? 'column' : 'row'
  const moving = vertical ? 'row' : 'column'
  const line = ELEMENTS.filter((each) => cellOf(each)[fixed] === cellOf(element)[fixed])
    .sort((a, b) => cellOf(a)[moving] - cellOf(b)[moving])
  if (key === 'Home') return line[0]
  if (key === 'End') return line.at(-1)
  return line[line.indexOf(element) + (key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1)]
}
