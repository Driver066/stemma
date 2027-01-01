import { INK_HEIGHT, INK_WIDTH } from '../../../shared/ipad'
import { connect } from './connection'
import type { TabletState } from './connection'
import { mountPaper } from './paper'
import { drawInk } from './ink'
import './page.css'

const chinese = navigator.language.toLowerCase().startsWith('zh')
const t = (en: string, zh: string) => chinese ? zh : en
document.documentElement.lang = t('en', 'zh-CN')
document.title = t('Stemma · Drawing', 'Stemma · 画板')

const colors = [
  ['#202739', t('Ink', '墨黑')],
  ['#275ec7', t('Blue', '蓝色')],
  ['#087b65', t('Green', '绿色')],
  ['#c13b35', t('Red', '红色')]
]
const widths = [1.5, 3, 5]
const tool = { color: colors[0][0], width: 3, erase: false }

function button(action: string, name: string, content: string): string {
  return `<button data-action="${action}" aria-label="${name}" title="${name}">
    <svg viewBox="0 0 24 24" aria-hidden="true">${content}</svg></button>`
}

const app = document.getElementById('app')!
app.innerHTML = `
  <header>
    <h1>Stemma</h1>
    <div class="toolbar" role="group" aria-label="${t('Drawing tools', '画板工具')}">
      ${button('pen', t('Pen', '画笔'), '<path d="M4 16 16.4 3.6a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4M4 16l4 4"/>')}
      ${button('erase', t('Stroke eraser', '整笔擦除'), '<path d="M9 21 3 15a2 2 0 0 1 0-3l9-9a2 2 0 0 1 3 0l6 6a2 2 0 0 1 0 3l-9 9zm-2-13 9 9M12 21h9"/>')}
      <i></i>
      ${colors.map(([value, name], i) => button('color-' + i, name,
        `<circle cx="12" cy="12" r="9" fill="${value}" stroke="none"/>`)).join('')}
      <i></i>
      ${widths.map((width, i) => button('width-' + i, t(`Width ${width}`, `线宽 ${width}`),
        `<path d="M4 12h16" stroke-width="${width}"/>`)).join('')}
      <i></i>
      ${button('undo', t('Undo', '撤销'), '<path d="M9 5 3 11l6 6M3 11h11a7 7 0 0 1 7 7"/>')}
      ${button('redo', t('Redo', '重做'), '<path d="m15 5 6 6-6 6m6-6H10a7 7 0 0 0-7 7"/>')}
      ${button('fit', t('Fit to screen', '显示整张画板'), '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/><rect x="8" y="9" width="8" height="6" rx="1"/>')}
    </div>
    <div id="status" role="status"></div>
  </header>
  <main>
    <canvas id="paper" aria-label="${t('Drawing board', '画板')}"></canvas>
    <div id="hint">
      <b>${t('Draw with Apple Pencil', '用 Apple Pencil 书写')}</b>
      ${t('Use two fingers to move or zoom.', '双指移动或缩放画板')}
    </div>
    <div id="notice" hidden>
      <span></span>
      <button data-action="retry">${t('Retry', '重试')}</button>
      <button data-action="save">${t('Save PNG', '保存 PNG')}</button>
    </div>
  </main>`

const status = app.querySelector<HTMLElement>('#status')!
const hint = app.querySelector<HTMLElement>('#hint')!
const notice = app.querySelector<HTMLElement>('#notice')!
const noticeText = notice.querySelector('span')!
const toolbar = app.querySelector<HTMLElement>('.toolbar')!
const control = (action: string) => app.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)!
let state: TabletState
let busy = false

function updateTools() {
  const disabled = !state.ready
  for (const button of toolbar.querySelectorAll('button')) button.disabled = disabled
  control('undo').disabled = disabled || !state.canUndo
  control('redo').disabled = disabled || !state.canRedo
  control('pen').setAttribute('aria-pressed', String(!tool.erase))
  control('erase').setAttribute('aria-pressed', String(tool.erase))
  colors.forEach(([color], i) => control('color-' + i).setAttribute('aria-pressed', String(tool.color === color)))
  widths.forEach((width, i) => control('width-' + i).setAttribute('aria-pressed', String(tool.width === width)))
  hint.hidden = state.phase !== 'online' || busy || state.strokes.length !== 0
}

const paper = mountPaper(app.querySelector('canvas')!, tool, {
  send(action) { connection.send(action) },
  preview(ink) { connection.preview(ink) },
  busy(value) {
    busy = value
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

const connection = connect(next => {
  state = next
  const { phase, pending, ready, volatile } = next
  paper.update(ready, next.strokes)
  updateTools()
  status.dataset.phase = phase
  const queue = pending ? t(`${pending} pending`, `${pending} 项待同步`) : ''
  status.textContent = queue && phase === 'online' ? queue : labels[phase]
  notice.hidden = phase === 'online' && !volatile
  notice.dataset.overlay = String(!ready && next.strokes.length === 0)
  control('retry').hidden = phase !== 'offline'
  control('save').hidden = next.strokes.length === 0 || (!volatile && !['closed', 'offline', 'full'].includes(phase))

  const messages = {
    pairing: t('Connecting to Stemma…', '正在连接 Stemma…'),
    waiting: t('Confirm on your computer to start drawing.', '请在电脑上允许连接，然后就能开始画了。'),
    online: '',
    offline: ready
      ? t('Leave this page open. Changes will sync after reconnecting.', '请保持此页打开。重连后会自动补传。')
      : t('Keep Stemma open on the same local network.', '请在电脑上保持 Stemma 打开，确认两台设备能在局域网内互访。'),
    closed: t('To connect again, scan a new QR code.', '如需重新连接，请扫描新的二维码。'),
    full: t('This board is full.', '画板已满。')
  }
  let advice = ''
  if (pending && (phase === 'closed' || phase === 'full')) {
    advice = t('Save a PNG here to keep unsent ink.', '电脑只保留已收到的笔迹。请在此保存 PNG，保留未同步的笔迹。')
  } else if (volatile) {
    advice = t('Storage unavailable. Do not reload until synced.', '临时存储不可用，请在同步前保持此页打开，勿刷新。')
  }
  noticeText.textContent = [queue, messages[phase], advice].filter(Boolean).join(' · ')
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
  for (const stroke of state.strokes) drawInk(ctx, stroke)
  const link = document.createElement('a')
  link.download = 'Stemma.png'
  link.href = canvas.toDataURL()
  link.click()
  canvas.width = canvas.height = 0
}

app.addEventListener('click', e => {
  const action = (e.target as Element).closest('button')?.dataset.action
  if (!action || busy) return
  if (action === 'retry') return connection.retry()
  if (action === 'save') return saveCopy()
  if (!state.ready) return
  if (action === 'undo' || action === 'redo') return connection.send({ type: action })
  if (action === 'fit') return paper.resetView()
  if (action.startsWith('color-')) tool.color = colors[Number(action.slice(6))][0]
  if (action.startsWith('width-')) tool.width = widths[Number(action.slice(6))]
  tool.erase = action === 'erase'
  updateTools()
})
