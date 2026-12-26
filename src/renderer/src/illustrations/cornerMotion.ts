import { themesByLook, type ColorTheme, type Look } from '../../../shared/colorThemes'
import { motionLevel, subscribeMotion } from '../motion'
import { getSettings } from '../settings'
import { isDarkTheme, subscribeTheme } from '../theme'
import { cornerSvg } from './theme'
import { cornerFrames, cornerScenes } from './cornerFrames'

const idleMs = 4000
const settleMs = 145

// CodeMirror observes the title widget's DOM. A shadow tree keeps per-frame
// changes out of the editor and gives each pane its own SVG gradient IDs.
// The usual CSS image stays in place until the first frame is ready.
function play(host: HTMLElement, theme: ColorTheme, look: Look, finished: () => void) {
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
  // Only Stemma's own vector primitives and palette enter this document.
  const drawing = new DOMParser().parseFromString(cornerSvg(theme, look), 'image/svg+xml')
  const svg = root.appendChild(document.importNode(drawing.querySelector('svg')!, true))
  svg.setAttribute('width', '100%')
  svg.setAttribute('height', '100%')
  svg.setAttribute('preserveAspectRatio', theme === 'christmas' ? 'xMaxYMin meet' : 'xMaxYMid meet')
  svg.style.display = 'block'
  const draw = cornerFrames(svg, theme, look === 'dark')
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
    if (time >= cornerScenes[theme].duration || fade >= 1) {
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

// One clock for a visible note. Only the editor with keyboard focus can
// play, including in a split. No frame loop runs between gestures.
export function observeCorner(editor: HTMLElement, block: HTMLElement): () => void {
  const host = block.appendChild(document.createElement('span'))
  host.className = 'cm-title-corner'
  host.setAttribute('aria-hidden', 'true')
  let visible = false
  const listeners = new AbortController()
  const { signal } = listeners
  let timer = 0
  let playback: ReturnType<typeof play> | undefined
  let composing = false
  let selecting = false
  let nextAllowed = 0
  let theme: ColorTheme
  let look: Look
  let enabled = false

  function focused() {
    return document.hasFocus() && !document.hidden && editor.contains(document.activeElement)
  }
  function interrupt() {
    clearTimeout(timer)
    if (playback) {
      playback.stop()
      playback = undefined
      nextAllowed = performance.now() + cornerScenes[theme].gap * 1000
    }
  }
  function schedule() {
    clearTimeout(timer)
    if (!enabled || !visible || playback || composing || selecting || !focused()) return
    timer = window.setTimeout(
      () => {
        if (!focused() || !host.isConnected || !host.offsetWidth) return
        playback = play(host, theme, look, () => {
          playback = undefined
          nextAllowed = performance.now() + cornerScenes[theme].gap * 1000
          schedule()
        })
      },
      Math.max(idleMs, nextAllowed - performance.now())
    )
  }
  function writing() {
    playback?.settle()
    schedule()
  }
  function leave(event?: FocusEvent) {
    composing = false
    if (!(event?.relatedTarget instanceof Node && editor.contains(event.relatedTarget))) selecting = false
    interrupt()
  }
  function refresh() {
    const settings = getSettings()
    const allowed = settings.noteCornerMotion && !settings.focusMode && motionLevel() === 'full'
    const mode = isDarkTheme() ? 'dark' : 'light'
    const palette = themesByLook(settings)[mode]
    if (allowed === enabled && mode === look && palette === theme) return
    interrupt()
    enabled = allowed
    theme = palette
    look = mode
    nextAllowed = 0
    schedule()
  }

  // Keep track of a held pointer or IME session even when the title
  // scrolls out and back into view part way through it.
  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[entries.length - 1]
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.5
      if (visible) schedule()
      else interrupt()
    },
    { threshold: 0.5 }
  )
  observer.observe(host)
  const capture = { capture: true, signal }
  for (const event of ['keydown', 'beforeinput', 'input']) editor.addEventListener(event, writing, capture)
  editor.addEventListener(
    'compositionstart',
    () => {
      composing = true
      writing()
    },
    capture
  )
  editor.addEventListener(
    'compositionend',
    () => {
      composing = false
      writing()
    },
    capture
  )
  editor.addEventListener(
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
  editor.addEventListener('scroll', writing, capture)
  editor.addEventListener('focusin', schedule, { signal })
  editor.addEventListener('focusout', leave, { signal })
  window.addEventListener('blur', leave, { signal })
  window.addEventListener('focus', schedule, { signal })
  document.addEventListener('visibilitychange', () => (document.hidden ? leave() : schedule()), { signal })
  const unsubscribeTheme = subscribeTheme(refresh)
  const unsubscribeMotion = subscribeMotion(refresh)
  refresh()
  return () => {
    observer.disconnect()
    listeners.abort()
    unsubscribeTheme()
    unsubscribeMotion()
    interrupt()
  }
}
