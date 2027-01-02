import { INK_HEIGHT, INK_WIDTH, MAX_INK_PAGES } from '../../../shared/ipad'
import { connect } from './connection'
import type { TabletState } from './connection'
import type { Shape } from './geometry'
import { mountPaper } from './paper'
import { DEFAULT_STRENGTH, drawInk, steadyPoint } from './ink'
import { bindTools } from './toolPress'
import './page.css'

const chinese = navigator.language.toLowerCase().startsWith('zh')
const t = (en: string, zh: string) => chinese ? zh : en
document.documentElement.lang = t('en', 'zh-CN')
document.title = t('Stemma · Tablet Board', 'Stemma · 平板画板')

const colors = [
  ['#202739', t('Ink', '墨黑')],
  ['#275ec7', t('Blue', '蓝色')],
  ['#087b65', t('Green', '绿色')],
  ['#c13b35', t('Red', '红色')],
  ['#c2700e', t('Ochre', '赭黄')],
  ['#7950ba', t('Violet', '紫色')]
]
const widths = [1.5, 3, 5]
const guides = [
  ['blank', t('Plain', '空白')],
  ['ruled', t('Lined', '横线')],
  ['grid', t('Grid', '方格')],
  ['dots', t('Dots', '点阵')]
]
const shapesIcon = '<path d="M9 3 3 13h12z"/><rect x="3" y="16" width="7" height="5"/><circle cx="17" cy="16.5" r="4.5"/>'
const shapes: [Shape, string, string][] = [
  ['line', t('Line', '直线'), '<path d="M4 20 20 4"/>'],
  ['arrow', t('Arrow', '箭头'), '<path d="M4 20 20 4m-11 0h11v11"/>'],
  ['rectangle', t('Rectangle', '矩形'), '<rect x="3" y="5" width="18" height="14" rx="1"/>'],
  ['ellipse', t('Ellipse', '椭圆'), '<ellipse cx="12" cy="12" rx="10" ry="7"/>']
]
const tool = {
  color: colors[0][0], width: 3, erase: false, dashed: false, smooth: true, strength: DEFAULT_STRENGTH,
  twoFinger: true, shape: null as Shape | null, straighten: false
}
let guide = 'blank'
let autoPen = false

// The notebook options belong to this tab. Storage restrictions must never block drawing.
const optionsKey = 'stemma.paper'
try {
  const saved = JSON.parse(sessionStorage.getItem(optionsKey) || 'null')
  if (saved) {
    if (colors.some(([color]) => color === saved.color)) tool.color = saved.color
    if (widths.includes(saved.width)) tool.width = saved.width
    if (guides.some(([id]) => id === saved.guide)) guide = saved.guide
    tool.smooth = saved.smooth !== false
    if (Number.isInteger(saved.strength) && saved.strength > 0 && saved.strength <= 100) tool.strength = saved.strength
    tool.dashed = saved.dashed === true
    tool.straighten = saved.straighten === true
    autoPen = saved.autoPen === true
    tool.twoFinger = saved.twoFinger !== false
  }
} catch { /* Use the defaults. */ }

function button(action: string, name: string, content: string, label = ''): string {
  return `<button data-action="${action}" aria-label="${name}" title="${name}">
    <svg viewBox="0 0 24 24" aria-hidden="true">${content}</svg>${label ? `<span>${label}</span>` : ''}</button>`
}

const app = document.getElementById('app')!
app.innerHTML = `
  <header>
    <div class="titlebar">
      <h1><svg viewBox="0 0 28 23" aria-hidden="true"><path fill="#d7e6ff" d="M1 10 27 1 19 21l-6-6-4 4-1-6z"/><path fill="#7ba1dd" d="M8 13 27 1 11 14l-2 5z"/><path fill="#4565a2" d="m9 19 2-5 2 1z"/></svg>Stemma</h1>
      <div id="status" role="status"></div>
      <div id="notice" hidden>
        <span></span>
        <button data-action="retry">${t('Retry', '重试')}</button>
        <button data-action="save">${t('Save PNG', '保存 PNG')}</button>
      </div>
      <div class="pager" role="group" aria-label="${t('Pages', '页面')}">
        ${button('previous', t('Previous page', '上一页'), '<path d="m15 6-6 6 6 6"/>')}
        <span id="page-count" aria-live="polite">1 / 1</span>
        ${button('next', t('Next page', '下一页'), '<path d="m9 6 6 6-6 6"/>')}
        ${button('add', t('Add page', '新增一页'), '<path d="M14 3H5v18h14V8l-5-5v5h5M9 14h6m-3-3v6"/>')}
      </div>
      <div class="actions">
        ${button('undo', t('Undo', '撤销'), '<path d="M9 5 3 11l6 6M3 11h11a7 7 0 0 1 7 7"/>')}
        ${button('redo', t('Redo', '重做'), '<path d="m15 5 6 6-6 6m6-6H10a7 7 0 0 0-7 7"/>')}
        ${button('clear', t('Clear this page', '清空当前页'), '<path d="M4 6h16M9 3h6M6 6l1 15h10l1-15M10 10v7m4-7v7"/>')}
        <i></i>
        ${button('out', t('Zoom out', '缩小'), '<path d="M5 12h14"/>')}
        <button data-action="fit" title="${t('Fit to screen', '显示整张画板')}" aria-label="${t('Fit to screen', '显示整张画板')}">100%</button>
        ${button('in', t('Zoom in', '放大'), '<path d="M5 12h14M12 5v14"/>')}
        <i></i>
        ${button('guides', t('Paper & tools', '纸张与工具'), '<path d="M5 3h10l5 5v13H5z M15 3v5h5M9 12h7m-7 4h5"/>', t('Paper', '纸张'))}
      </div>
    </div>
    <div class="toolbar" role="group" aria-label="${t('Drawing tools', '画板工具')}">
      <div class="tools">
        ${button('pen', t('Pen', '画笔'), '<path d="M3 21l3-11 8-3m-11 14 11-3 3-8M3 21l6-6M13 6l3-3 5 5-3 3z"/><circle cx="10" cy="14" r="1.4"/>', t('Pen', '画笔'))}
        ${button('erase', t('Stroke eraser', '整笔擦除'), '<path fill="#f6cfca" stroke="none" d="m3 15 5-6 8 8-4 4H8z"/><path d="M9 21 3 15a2 2 0 0 1 0-3l9-9a2 2 0 0 1 3 0l6 6a2 2 0 0 1 0 3l-9 9zm-2-13 9 9M12 21h9"/>', t('Eraser', '橡皮'))}
        ${button('shapes', t('Shapes', '图形'), shapesIcon)}
      </div>
      <i></i>
      <div class="swatches">
        ${colors.map(([value, name], i) => button('color-' + i, name,
          `<circle cx="12" cy="12" r="9" fill="${value}" stroke="none"/><circle class="ring" cx="12" cy="12" r="11.1" stroke="${value}" stroke-width="1.6"/>`)).join('')}
      </div>
      <i></i>
      <div class="sizes">
        ${widths.map((width, i) => button('width-' + i, t(`Width ${width}`, `线宽 ${width}`),
          `<path d="M4 12h16" stroke-width="${width}"/>`)).join('')}
      </div>
      <i></i>
      ${button('dash', t('Dashed line', '虚线'), '<path d="M3 12h4m3 0h4m3 0h4" stroke-width="2.5"/>', t('Dash', '虚线'))}
      <div class="stabilize">
      ${button('smooth', t('Stabilize', '稳笔'), '<path d="M2 16c4 0 5-9 10-9s5 9 10 9"/><path d="m5 7 4-4m6 0 4 4" opacity=".5"/>', t('Stabilize', '稳笔'))}
      ${button('strength', t('Stabilization strength', '稳笔强度'), '<path d="m6 9 6 6 6-6"/>', '65')}
      </div>
    </div>
    <section id="geometry" aria-label="${t('Shapes', '图形')}" hidden>
      <div class="shapes">
        ${shapes.map(([id, name, icon]) => button('shape-' + id, name, icon, name)).join('')}
      </div>
      <p>${t('Arrows use solid lines. Tap Pen to draw freehand.', '箭头只用实线。点画笔可恢复自由书写。')}</p>
      <button data-action="straighten" aria-describedby="straighten-help">${t('Hold to straighten', '停笔拉直')}<span></span></button>
      <p id="straighten-help">${t('With the pen, draw a long, nearly straight line. Hold the tip still for about 0.45 seconds to straighten it, then drag to adjust.', '用画笔画一条接近直线的长线，笔尖原地停留约 0.45 秒即可拉直。继续拖动可调整方向和长度。')}</p>
    </section>
    <section id="stabilizer" aria-labelledby="strength-label" hidden>
      <label id="strength-label" for="strength">${t('Stabilization strength', '稳笔强度')}<output for="strength"></output></label>
      <svg viewBox="0 0 120 24" aria-hidden="true"><path/><path/></svg>
      <input id="strength" type="range" min="0" max="100" step="1">
      <div class="range-ends"><span>${t('Off', '关闭')}</span><span>${t('Strong', '强')}</span></div>
      <div class="levels">
        <button data-action="level-55">${t('Old max', '上版最强')} · 55</button>
        <button data-action="level-65">${t('Default', '默认')} · 65</button>
        <button data-action="level-90">${t('Strong', '强力')} · 90</button>
      </div>
    </section>
    <section id="options" aria-label="${t('Paper & tools', '纸张与工具')}" hidden>
      <b>${t('Paper & tools', '纸张与工具')}</b>
      <div class="papers">
        ${guides.map(([id, name]) => `<button data-action="paper-${id}"><span class="${id}"></span>${name}</button>`).join('')}
      </div>
      <p>${t('Paper guides appear only on this iPad.', '辅助线只在这台 iPad 上显示。')}</p>
      <button data-action="two-finger">${t('Two-finger tap for eraser', '双指轻点切换橡皮')}<span></span></button>
      <button data-action="auto">${t('Switch back after erasing', '擦除后切回原工具')}<span></span></button>
    </section>
  </header>
  <main>
    <canvas id="paper" aria-label="${t('Drawing board', '画板')}"></canvas>
    <div id="hint">
      <b>${t('Draw with Apple Pencil', '用 Apple Pencil 书写')}</b>
      ${t('Use two fingers to move or zoom.', '双指移动或缩放画板')}
    </div>
  </main>`

const count = app.querySelector<HTMLElement>('#page-count')!
const status = app.querySelector<HTMLElement>('#status')!
const hint = app.querySelector<HTMLElement>('#hint')!
const notice = app.querySelector<HTMLElement>('#notice')!
const noticeText = notice.querySelector('span')!
const options = app.querySelector<HTMLElement>('#options')!
const geometry = app.querySelector<HTMLElement>('#geometry')!
const stabilizer = app.querySelector<HTMLElement>('#stabilizer')!
const slider = app.querySelector<HTMLInputElement>('#strength')!
const buttons = new Map(Array.from(app.querySelectorAll('button'), b => [b.dataset.action!, b]))
const control = (action: string) => buttons.get(action)!
let state: TabletState
let busy = false
let zoom = 100
let pageIndex = 0

const panels = new Map([['strength', stabilizer], ['guides', options], ['shapes', geometry]])
for (const [action, panel] of panels) {
  control(action).setAttribute('aria-controls', panel.id)
  control(action).setAttribute('aria-expanded', 'false')
}

function showPanel(action?: string) {
  for (const [name, panel] of panels) {
    panel.hidden = name !== action
    control(name).setAttribute('aria-expanded', String(!panel.hidden))
  }
  if (action === 'strength') previewStrength()
}

// A magnified sample drawn with the same filter as the sheet. Moving
// the slider changes the preview without altering any existing ink.
function previewStrength() {
  const [raw, filtered] = stabilizer.querySelectorAll('path')
  let last: [number, number, number] = [0, 0, 0.5]
  let input = '', result = ''
  for (let i = 0; i <= 120; i++) {
    const point: typeof last = [i, 12 + 6 * Math.sin(i / 10) + 1.6 * Math.sin(i * 2.26), 0.5]
    last = i ? steadyPoint(last, point, 1, Number(slider.value)) : point
    const op = i ? 'L' : 'M'
    input += op + point[0] + ' ' + point[1]
    result += op + last[0] + ' ' + last[1]
  }
  raw.setAttribute('d', input)
  filtered.setAttribute('d', result)
}

function selectStrength() {
  const level = tool.smooth ? tool.strength : 0
  slider.value = String(level)
  stabilizer.querySelector('output')!.value = level + ' / 100'
  control('strength').querySelector('span')!.textContent = String(level)
  control('smooth').setAttribute('aria-pressed', String(tool.smooth))
  for (const preset of [55, 65, 90]) control('level-' + preset).setAttribute('aria-pressed', String(level === preset))
  if (!stabilizer.hidden) previewStrength()
}

function setStrength(value: number) {
  tool.smooth = value > 0
  if (value > 0) tool.strength = value
  selectStrength()
}

slider.addEventListener('input', () => setStrength(slider.valueAsNumber))
slider.addEventListener('change', saveOptions)
selectStrength()

function selectTools() {
  const press = (action: string, selected: boolean) => control(action).setAttribute('aria-pressed', String(selected))
  press('pen', !tool.erase && !tool.shape)
  press('erase', tool.erase)
  press('straighten', tool.straighten)
  const selected = shapes.find(([id]) => id === tool.shape)
  const trigger = control('shapes')
  const label = t('Shapes', '图形') + (selected ? ' · ' + selected[1] : '')
  trigger.title = label
  trigger.setAttribute('aria-label', label)
  trigger.querySelector('svg')!.innerHTML = selected?.[2] ?? shapesIcon
  press('shapes', !tool.erase && !!selected)
  for (const [id] of shapes) press('shape-' + id, id === tool.shape)

  // An arrow always has a solid shaft and head. Keep the user's dash choice for the next tool.
  const arrow = tool.shape === 'arrow'
  const dash = control('dash')
  dash.disabled = !state?.ready || arrow
  dash.title = arrow ? t('Arrows use solid lines', '箭头只用实线') : t('Dashed line', '虚线')
  dash.setAttribute('aria-label', dash.title)
  press('dash', !arrow && tool.dashed)
  press('auto', autoPen)
  press('two-finger', tool.twoFinger)
  colors.forEach(([color], i) => press('color-' + i, tool.color === color))
  widths.forEach((width, i) => press('width-' + i, tool.width === width))
  guides.forEach(([id]) => press('paper-' + id, guide === id))
}

function toggleEraser() {
  if (!state.ready || busy) return
  paper.changeTool()
  tool.erase = !tool.erase
  showPanel()
  selectTools()
}

selectTools()

// Draw these only in the local view, under the ink. The transform follows zoom and pan.
function drawGuides(ctx: CanvasRenderingContext2D) {
  if (guide === 'blank') return
  const spacing = guide === 'ruled' ? 34 : 30
  const weight = Math.min(1.5, 1.5 / ctx.getTransform().a)
  ctx.save()
  ctx.beginPath()
  if (guide === 'dots') {
    const r = Math.max(0.75, weight)
    for (let y = spacing; y < INK_HEIGHT; y += spacing) {
      for (let x = spacing; x < INK_WIDTH; x += spacing) {
        ctx.moveTo(x + r, y)
        ctx.arc(x, y, r, 0, Math.PI * 2)
      }
    }
    ctx.fillStyle = '#bfcee2'
    ctx.fill()
  } else {
    for (let y = spacing; y < INK_HEIGHT; y += spacing) {
      ctx.moveTo(0, y)
      ctx.lineTo(INK_WIDTH, y)
    }
    if (guide === 'grid') {
      for (let x = spacing; x < INK_WIDTH; x += spacing) {
        ctx.moveTo(x, 0)
        ctx.lineTo(x, INK_HEIGHT)
      }
    }
    ctx.lineWidth = weight
    ctx.strokeStyle = '#dbe4ef'
    ctx.stroke()
  }
  ctx.restore()
}

const paper = mountPaper(app.querySelector('canvas')!, tool, {
  send(action) { connection.send(action) },
  preview(ink) { connection.preview(ink) },
  toggleEraser,
  guides: drawGuides,
  zoom(percent) {
    zoom = percent
    control('fit').textContent = percent + '%'
    control('out').disabled = !state?.ready || percent <= 50
    control('in').disabled = !state?.ready || percent >= 800
  },
  busy(value, erased) {
    busy = value
    if (erased && autoPen && tool.erase) toggleEraser()
    app.classList.toggle('drawing', busy)
    hint.hidden = busy || state.strokes.length !== 0 || state.phase !== 'online'
  }
})

const labels = {
  pairing: t('Connecting…', '正在连接…'),
  waiting: t('Waiting', '等待确认'),
  online: t('Connected', '已连接'),
  offline: t('Reconnecting…', '正在重连…'),
  closed: t('Disconnected', '连接已结束'),
  full: t('Board full', '画板已满')
}

// Keep the header steady through short bursts of acknowledgements. Report a backlog
// only if it lasts long enough to be useful, without touching canvas layout or readiness.
let pendingTimer = 0
function updateStatus() {
  const { phase, pending } = state
  if (status.dataset.phase !== phase) {
    status.dataset.phase = phase
    status.textContent = labels[phase]
  }
  if (phase !== 'online' || !pending) {
    clearTimeout(pendingTimer)
    pendingTimer = 0
    if (status.textContent !== labels[phase]) status.textContent = labels[phase]
  } else if (!pendingTimer) {
    pendingTimer = window.setTimeout(() => {
      pendingTimer = 0
      const count = state.pending
      status.textContent = t(`${count} pending`, `${count} 项待同步`)
    }, 350)
  }
}

// After a disconnect the user can still browse and back up each page as a PNG.
function showPage(index: number) {
  const { ready, pages } = state
  pageIndex = index
  const text = (index + 1) + ' / ' + pages.length
  if (count.textContent !== text) count.textContent = text
  control('previous').disabled = !index
  control('next').disabled = index + 1 >= pages.length
  control('add').disabled = !ready || pages.length >= MAX_INK_PAGES
  control('clear').disabled = !ready || !pages[index].length
  control('save').disabled = !pages[index].length
  paper.update(ready, pages[index], index)
}

const connection = connect(next => {
  const prev = state
  state = next
  const { phase, pending, ready, volatile } = next
  if (ready !== prev?.ready) {
    for (const [action, button] of buttons) {
      if (action !== 'save' && action !== 'retry') button.disabled = !ready
    }
    control('out').disabled = !ready || zoom <= 50
    control('in').disabled = !ready || zoom >= 800
    control('dash').disabled = !ready || tool.shape === 'arrow'
    if (!ready) showPanel()
  }
  if (ready !== prev?.ready || next.page !== prev?.page || next.pages.length !== prev?.pages.length || next.strokes !== prev?.strokes) {
    showPage(next.page)
  }
  if (ready !== prev?.ready || next.canUndo !== prev?.canUndo) control('undo').disabled = !ready || !next.canUndo
  if (ready !== prev?.ready || next.canRedo !== prev?.canRedo) control('redo').disabled = !ready || !next.canRedo
  if (phase !== prev?.phase || next.strokes.length !== prev?.strokes.length) {
    hint.hidden = busy || next.strokes.length !== 0 || phase !== 'online'
  }
  updateStatus()
  if (phase === 'online' && !volatile) {
    if (!notice.hidden) {
      notice.hidden = true
      notice.parentElement!.classList.remove('recovery')
    }
    return
  }
  const queue = pending ? t(`${pending} pending`, `${pending} 项待同步`) : ''
  notice.hidden = false
  notice.parentElement!.classList.toggle('recovery', ready)
  const hasInk = next.pages.some(page => page.length)
  notice.dataset.overlay = String(!ready && !hasInk)
  control('retry').hidden = phase !== 'offline'
  control('save').hidden = !hasInk || (!volatile && !['closed', 'offline', 'full'].includes(phase))

  const messages = {
    pairing: t('Connecting to Stemma…', '正在连接 Stemma…'),
    waiting: t('Confirm on your computer to start drawing.', '请在电脑上允许连接，然后就能开始画了。'),
    online: '',
    offline: ready
      ? t('Keep this page open to sync on reconnect.', '请保持此页打开。重连后会自动补传。')
      : t('Keep Stemma open on the same local network.', '请在电脑上保持 Stemma 打开，确认两台设备能在局域网内互访。'),
    closed: t('To connect again, scan a new QR code.', '如需重新连接，请扫描新的二维码。'),
    full: t('This board is full.', '画板已满。')
  }
  let advice = ''
  if (pending && (phase === 'closed' || phase === 'full')) {
    advice = t('Save each unsent page as a PNG.', '电脑只保留已收到的笔迹。请逐页保存 PNG，保留未同步的笔迹。')
  } else if (volatile) {
    advice = t('Storage unavailable. Do not reload until synced.', '临时存储不可用，请在同步前保持此页打开，勿刷新。')
  }
  const message = volatile && ready ? '' : messages[phase]
  noticeText.textContent = [queue, message, advice].filter(Boolean).join(' · ')
}, paper.finish)

/** An emergency copy if the host disappears before acknowledging the last strokes. */
function saveCopy() {
  const canvas = document.createElement('canvas')
  canvas.width = 2 * INK_WIDTH
  canvas.height = 2 * INK_HEIGHT
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.scale(2, 2)
  for (const stroke of state.pages[pageIndex]) drawInk(ctx, stroke)
  const link = document.createElement('a')
  link.download = state.pages.length > 1 ? 'Stemma-' + (pageIndex + 1) + '.png' : 'Stemma.png'
  link.href = canvas.toDataURL()
  link.click()
  canvas.width = canvas.height = 0
}

function dismissPanel(e: Event) {
  if (!(e.target instanceof Element)) return
  for (const [action, panel] of panels) {
    if (!panel.hidden && !panel.contains(e.target) && !control(action).contains(e.target)) showPanel()
  }
}
app.addEventListener('pointerdown', dismissPanel, true)
app.addEventListener('touchstart', dismissPanel, true)

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    for (const [action, panel] of panels) {
      if (panel.hidden) continue
      showPanel()
      control(action).focus()
      break
    }
    return
  }
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
  if (e.key.toLowerCase() === 'e') toggleEraser()
  if (e.key.toLowerCase() === 'p' && state.ready && !busy) {
    paper.changeTool()
    activate('pen')
  }
})

bindTools(app, paper.changeTool, activate)

function activate(action: string) {
  if (busy) return
  if (action === 'retry') return connection.retry()
  if (action === 'save') return saveCopy()
  if (action === 'previous' || action === 'next') {
    const page = pageIndex + (action === 'next' ? 1 : -1)
    if (page < 0 || page >= state.pages.length) return
    if (!state.ready) return showPage(page)
    return connection.send({ type: 'page', page })
  }
  if (!state.ready) return
  if (action === 'add') return connection.send({ type: 'page', page: state.pages.length })
  if (action === 'clear') return connection.send({ type: 'clear' })
  if (action === 'in' || action === 'out') return paper.setZoom(zoom * (action === 'in' ? 1.25 : 0.8))
  if (action === 'undo' || action === 'redo') return connection.send({ type: action })
  if (action === 'fit') return paper.resetView()
  const panel = panels.get(action)
  if (panel) return showPanel(panel.hidden ? action : undefined)
  if (action === 'straighten') tool.straighten = !tool.straighten
  else if (action === 'smooth') setStrength(tool.smooth ? 0 : tool.strength)
  else if (action.startsWith('level-')) setStrength(Number(action.slice(6)))
  else if (action === 'auto') autoPen = !autoPen
  else if (action === 'two-finger') tool.twoFinger = !tool.twoFinger
  else if (action.startsWith('paper-')) {
    guide = action.slice(6)
    paper.redraw()
    showPanel()
  } else {
    showPanel()
    if (action === 'pen') tool.shape = null
    if (action.startsWith('shape-')) tool.shape = action.slice(6) as Shape
    if (action === 'dash') tool.dashed = !tool.dashed
    if (action.startsWith('color-')) tool.color = colors[Number(action.slice(6))][0]
    if (action.startsWith('width-')) tool.width = widths[Number(action.slice(6))]
    tool.erase = action === 'erase'
  }
  selectTools()
  saveOptions()
}

function saveOptions() {
  try {
    // Restore pen preferences on reload, but always start with freehand ink.
    const { color, width, smooth, strength, dashed, twoFinger, straighten } = tool
    sessionStorage.setItem(optionsKey, JSON.stringify({ color, width, smooth, strength, dashed, twoFinger, straighten, autoPen, guide }))
  } catch { /* Keep using the selected tools in memory. */ }
}
