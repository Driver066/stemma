import type { EditorView } from '@codemirror/view'
import { applySuggestion, experiment, matching, measurements, suggest } from '../../../shared/tableAnalysis'
import type { Rule, Suggestion } from '../../../shared/tableAnalysis'
import { t } from '../i18n'
import { button, columnName } from './gridActions'
import { contains, gridEdit, gridRange, readGrid } from './tableRanges'
import type { GridRange } from './tableRanges'

function element(tag: string, text = '', className = ''): HTMLElement {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = className
  return node
}

const pretty = (n: number) => String(Number(n.toPrecision(8)))

function plot(values: number[], mean: number, highlighted: Set<number>): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 310 110')
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', t('grid.trend'))
  const high = values.reduce((a, b) => Math.max(a, b)), low = values.reduce((a, b) => Math.min(a, b))
  const x = (i: number) => 64 + (i * 236) / (values.length - 1)
  const y = (n: number) => high === low ? 47 : 83 - (n - low) * 70 / (high - low)
  function shape(name: string, attrs: Record<string, string | number>, text = '') {
    const node = document.createElementNS(svg.namespaceURI, name)
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value))
    node.textContent = text
    svg.append(node)
    return node
  }
  for (const value of new Set([high, low])) {
    shape('line', { x1: 64, x2: 300, y1: y(value), y2: y(value), stroke: 'var(--border)' })
    shape('text', { x: 56, y: y(value) + 4, 'text-anchor': 'end' }, pretty(value))
  }
  shape('line', { x1: 64, x2: 300, y1: y(mean), y2: y(mean), stroke: 'var(--text-faint)', 'stroke-dasharray': '4 4' })
  shape('polyline', {
    points: values.map((v, i) => x(i) + ',' + y(v)).join(' '),
    fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2, 'stroke-linejoin': 'round'
  })
  values.forEach((v, i) => {
    if (values.length <= 12 || i === 0 || i === values.length - 1) {
      shape('text', { x: x(i), y: 103, 'text-anchor': 'middle' }, String(i + 1))
    }
    if (values.length > 150 && !highlighted.has(i)) return
    const dot = shape('circle', {
      cx: x(i), cy: y(v), r: highlighted.has(i) ? 5 : 3.5, stroke: 'var(--surface)',
      fill: highlighted.has(i) ? 'var(--icon-orange)' : 'var(--accent)'
    })
    const title = document.createElementNS(svg.namespaceURI, 'title')
    title.textContent = pretty(v)
    dot.append(title)
  })
  return svg
}

/** Ephemeral notebook analysis. Only explicit fill and highlight actions write Markdown. */
export class GridAnalysis {
  private panel = element('section', '', 'grid-analysis')
  private marked: Element[] = []
  private range: GridRange | null = null
  private rule: Rule | null = null
  private preview = false

  constructor(private view: EditorView) {}

  private unmark(): void {
    for (const cell of this.marked) cell.classList.remove('grid-match')
    this.marked = []
  }

  close = (): void => {
    this.unmark()
    this.range = null
    this.panel.remove()
  }

  toggle(range: GridRange): void {
    const open = this.range !== range
    this.close()
    this.preview = false
    this.rule = null
    if (open) {
      this.range = range
      this.render()
    }
  }

  place(overlay: HTMLElement, grid: HTMLTableElement, clip: DOMRect): void {
    if (!this.range) return
    if (this.range !== this.view.state.field(gridRange)) return this.close()
    const area = grid.getBoundingClientRect()
    overlay.append(this.panel)
    const panel = this.panel
    panel.style.maxHeight = Math.max(120, clip.height - 18) + 'px'
    panel.style.maxWidth = Math.max(180, clip.width - 12) + 'px'
    const right = area.right + 26
    const left = area.left - panel.offsetWidth - 22
    const x = right + panel.offsetWidth < clip.right ? right : left >= clip.left ? left : clip.right - panel.offsetWidth - 6
    panel.style.left = x + 'px'
    panel.style.top = Math.max(clip.top + 6, Math.min(area.top, clip.bottom - panel.offsetHeight - 6)) + 'px'
  }

  private render(): void {
    const range = this.range
    if (!range || range !== this.view.state.field(gridRange)) return this.close()
    const table = readGrid(this.view.state, range)
    if (!table) return this.close()
    const c = range.anchor.column
    const rows = table.rows.flatMap((_, r) => r && contains(range, r, c) ? [r] : [])
    const filled = rows.filter((r) => table.rows[r][c])
    const header = table.rows[0][c]
    const data = measurements(header, filled.map((r) => table.rows[r][c]))
    const stats = data && experiment(data.values)
    const suggestion = suggest(table, c, rows)
    const panel = this.panel
    this.unmark()
    const title = element('header')
    title.append(element('b', columnName(c)), element('strong', header || t('grid.analyze')), button(t('grid.close'), '×', this.close))
    panel.replaceChildren(title)
    const commit = (next: GridRange) => {
      if (this.view.state.field(gridRange) !== range) return this.close()
      const spec = gridEdit(this.view.state, range, table, next)
      if (!spec) return window.alert(t('grid.calcFailed'))
      this.close()
      this.view.dispatch(spec)
      this.view.focus()
    }
    if (suggestion && (this.preview || !stats)) {
      this.showPreview(suggestion, () => {
        applySuggestion(table, suggestion, [t('grid.value'), t('grid.unit')])
        const { entries, column } = suggestion
        commit({ ...range, anchor: { row: entries[0].row, column },
          head: { row: entries.at(-1)!.row, column: column + entries[0].output.length - 1 }, extra: [] })
      })
      return
    }
    if (!data || !stats) {
      panel.append(element('p', t('grid.note')))
      return
    }
    const { unit, values } = data
    const info = [t('grid.readings', { n: String(values.length) })]
    if (unit) info.push(t('grid.convert', { unit }))
    panel.append(element('p', info.join(' · ')))
    const matches = this.rule ? matching(values, this.rule) : new Set<number>()
    if (values.length > 1) panel.append(plot(values, stats.mean, matches))
    const metrics = element('div', '', 'grid-metrics')
    for (const key of ['mean', 'median', 'deviation', 'variance', 'uncertainty'] as const) {
      const n = stats[key]
      if (n === null) continue
      const suffix = key === 'variance' && unit ? (/^[a-zA-Z]+$/.test(unit) ? unit + '²' : '(' + unit + ')²') : unit
      const text = [pretty(n), suffix].filter(Boolean).join(' ')
      const b = button(t(`grid.${key}`) + ' · ' + t('grid.copyStat'), '', () => void navigator.clipboard.writeText(text))
      b.append(element('span', t(`grid.${key}`)), element('b', text))
      metrics.append(b)
    }
    panel.append(metrics)
    if (values.length > 1) panel.append(element('small', t('grid.explain')))
    panel.append(element('h4', t('grid.rule')))
    const rules = element('div', '', 'grid-rules')
    for (const rule of ['high', 'low', 'above', 'duplicate'] as const) {
      const b = button(t(`grid.${rule}`), t(`grid.${rule}`), () => {
        this.rule = this.rule === rule ? null : rule
        this.render()
      })
      b.setAttribute('aria-pressed', String(this.rule === rule))
      rules.append(b)
    }
    panel.append(rules)
    const grid = this.view.dom.querySelector('.grid-selected')?.closest('table')
    const pending: number[] = []
    for (const i of matches) {
      const row = filled[i]
      const cell = grid?.rows[row]?.cells[c]
      if (cell) {
        cell.classList.add('grid-match')
        this.marked.push(cell)
      }
      if (!table.rows[row][c].startsWith('==')) pending.push(row)
    }
    const actions = element('footer')
    if (this.rule) {
      const save = button(t('grid.saveMark'), t('grid.saveMark') + ' (' + pending.length + ')', () => {
        for (const r of pending) table.rows[r][c] = '==' + table.rows[r][c] + '=='
        commit(range)
      })
      save.disabled = !pending.length
      actions.append(save)
    }
    if (suggestion) actions.append(button(t('grid.flash'), t('grid.flash') + '…', () => { this.preview = true; this.render() }))
    if (actions.childElementCount) panel.append(actions)
  }

  private showPreview(suggestion: Suggestion, apply: () => void): void {
    const preview = element('div', '', 'grid-suggestions')
    for (const entry of suggestion.entries) {
      const row = element('div')
      row.append(element('span', entry.source), element('span', '→'))
      for (const value of entry.output) row.append(element('b', value))
      preview.append(row)
    }
    const footer = element('footer')
    footer.append(button(t('grid.apply'), t('grid.apply'), apply))
    this.panel.append(element('h4', t(`grid.${suggestion.kind}`)), preview,
      element('p', t(suggestion.insert ? 'grid.newCols' : 'grid.blankOnly')), footer)
  }
}
