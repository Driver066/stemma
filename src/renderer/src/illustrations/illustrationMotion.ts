import { ViewPlugin } from '@codemirror/view'
import type { ColorTheme, Look } from '../../../shared/colorThemes'
import { motionLevel, subscribeMotion } from '../motion'
import { getSettings } from '../settings'
import { activeColorTheme, isDarkTheme, subscribeTheme } from '../theme'
import { illustrationSvg, type Illustration } from './theme'
import { cornerFrames, cornerScenes } from './cornerFrames'
import { sceneFrames, sceneTimes } from './sceneFrames'

const idleMs = 4000
const settleMs = 145
const order: Illustration[] = ['corner', 'sidebar', 'footer']
type Target = { host: HTMLElement; place: Illustration; editor?: HTMLElement }

// Only the active illustration has a live SVG. Isolate its gradient IDs and
// keep frame changes outside CodeMirror's editable DOM and mutation observer.
function play({ host, place }: Target, theme: ColorTheme, look: Look, finished: () => void) {
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
  const drawing = new DOMParser().parseFromString(illustrationSvg(place, theme, look), 'image/svg+xml')
  const svg = root.appendChild(document.importNode(drawing.querySelector('svg')!, true))
  const align =
    place === 'sidebar' ? 'xMidYMax' : place === 'footer' ? 'xMidYMid' : theme === 'christmas' ? 'xMaxYMin' : 'xMaxYMid'
  svg.setAttribute('preserveAspectRatio', align + ' meet')
  svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'
  const duration = place === 'corner' ? cornerScenes[theme].duration : sceneTimes[theme][place]
  const draw = place === 'corner' ? cornerFrames(svg, theme, look === 'dark') : sceneFrames(svg, place, theme, look === 'dark')
  const start = performance.now()
  let settling = 0
  let frame = 0
  const stop = () => {
    cancelAnimationFrame(frame)
    host.removeAttribute('data-playing')
    svg.remove()
  }
  const tick = (now: number) => {
    const time = (Math.max(start, settling || now) - start) / 1000
    const fade = settling ? Math.max(0, (now - settling) / settleMs) : 0
    if (time >= duration || fade >= 1) {
      stop()
      finished()
      return
    }
    draw(time, 1 - fade * fade * (3 - 2 * fade))
    frame = requestAnimationFrame(tick)
  }
  tick(start)
  host.dataset.playing = ''
  return {
    stop,
    settle: () => {
      settling ||= performance.now()
    }
  }
}

// One clock per window, even with several splits, two sidebars or a draft.
// Only visible hosts in the focused editor compete with the shared sidebar.
function createClock() {
  const targets = new Map<Element, Target>()
  const visible = new Set<Element>()
  const listeners = new AbortController()
  const { signal } = listeners
  let timer = 0
  let current: Target | undefined
  let playback: ReturnType<typeof play> | undefined
  let composing = false
  let selecting = false
  let nextAllowed = 0
  let turn = 0
  let theme: ColorTheme
  let look: Look
  let enabled: Illustration[] = []

  function interrupt() {
    clearTimeout(timer)
    if (playback) {
      playback.stop()
      finished()
    }
  }
  function finished() {
    const gap = current?.place === 'corner' ? cornerScenes[theme].gap : 18
    nextAllowed = performance.now() + gap * 1000
    current = undefined
    playback = undefined
    schedule()
  }
  function eligible(target: Target) {
    if (!visible.has(target.host) || !enabled.includes(target.place)) return false
    const focus = document.activeElement
    if (target.editor) return target.editor.contains(focus)
    return (
      focus === document.body || !!focus?.closest('.editor-host, .nb-editor, .draft-markdown-editor, .file-tree, .outline-panel')
    )
  }
  function ready() {
    return enabled.length && !playback && !composing && !selecting && document.hasFocus() && !document.hidden
  }
  function schedule() {
    clearTimeout(timer)
    if (!ready() || !Array.from(targets.values()).some(eligible)) return
    timer = window.setTimeout(start, Math.max(idleMs, nextAllowed - performance.now()))
  }
  function start() {
    if (!ready()) return
    for (let i = 0; i < order.length; i++) {
      const slot = (turn + i) % order.length
      const target = Array.from(targets.values()).find(
        (t) => t.place === order[slot] && eligible(t) && t.host.isConnected && t.host.offsetWidth && t.host.offsetHeight
      )
      if (!target) continue
      turn = (slot + 1) % order.length
      current = target
      playback = play(target, theme, look, finished)
      return
    }
  }
  function writing() {
    playback?.settle()
    schedule()
  }
  function leave() {
    composing = false
    selecting = false
    interrupt()
  }
  function refresh() {
    const s = getSettings()
    const mode = isDarkTheme() ? 'dark' : 'light'
    const palette = activeColorTheme(mode)
    const allowed: Illustration[] = []
    if (!s.focusMode && motionLevel() === 'full') {
      if (s.noteCorner && s.noteCornerMotion) allowed.push('corner')
      if (s.sidebarIllustration && s.sidebarMotion) allowed.push('sidebar')
      if (s.noteFooter && s.noteFooterMotion) allowed.push('footer')
    }
    if (mode === look && palette === theme && allowed.join() === enabled.join()) return
    interrupt()
    enabled = allowed
    theme = palette
    look = mode
    turn = 0
    nextAllowed = 0
    schedule()
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!targets.has(entry.target)) continue
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5) visible.add(entry.target)
        else visible.delete(entry.target)
      }
      if (current && !visible.has(current.host)) interrupt()
      schedule()
    },
    { threshold: 0.5 }
  )

  const capture = { capture: true, signal }
  for (const event of ['keydown', 'beforeinput', 'input', 'scroll']) document.addEventListener(event, writing, capture)
  document.addEventListener(
    'compositionstart',
    () => {
      composing = true
      writing()
    },
    capture
  )
  document.addEventListener(
    'compositionend',
    () => {
      composing = false
      writing()
    },
    capture
  )
  document.addEventListener(
    'pointerdown',
    () => {
      selecting = true
      writing()
    },
    capture
  )
  const release = () => {
    if (!selecting) return
    selecting = false
    writing()
  }
  window.addEventListener('pointerup', release, capture)
  window.addEventListener('pointercancel', release, capture)
  document.addEventListener('focusin', schedule, { signal })
  document.addEventListener(
    'focusout',
    () => {
      composing = false
      interrupt()
    },
    { signal }
  )
  window.addEventListener('blur', leave, { signal })
  window.addEventListener('focus', schedule, { signal })
  document.addEventListener('visibilitychange', () => (document.hidden ? leave() : schedule()), { signal })
  const unsubscribeTheme = subscribeTheme(refresh)
  const unsubscribeMotion = subscribeMotion(refresh)
  refresh()

  return (target: Target) => {
    targets.set(target.host, target)
    observer.observe(target.host)
    return () => {
      observer.unobserve(target.host)
      visible.delete(target.host)
      targets.delete(target.host)
      if (target === current) interrupt()
      if (targets.size) return
      clearTimeout(timer)
      observer.disconnect()
      listeners.abort()
      unsubscribeTheme()
      unsubscribeMotion()
      watch = undefined
    }
  }
}

let watch: ReturnType<typeof createClock> | undefined
function observe(target: Target) {
  watch ??= createClock()
  return watch(target)
}

export function observeSidebar(host: HTMLDivElement | null) {
  if (host) return observe({ host, place: 'sidebar' })
}

export function observeCorner(editor: HTMLElement, block: HTMLElement): () => void {
  const host = block.appendChild(document.createElement('span'))
  host.className = 'cm-title-corner'
  host.setAttribute('aria-hidden', 'true')
  return observe({ host, place: 'corner', editor })
}

export const noteEndpiece = ViewPlugin.define((view) => {
  const host = view.scrollDOM.appendChild(document.createElement('span'))
  host.className = 'cm-endpiece'
  host.setAttribute('aria-hidden', 'true')
  const stop = observe({ host, place: 'footer', editor: view.dom })
  return {
    destroy() {
      stop()
      host.remove()
    }
  }
})
