import { useCallback, useEffect, useRef, useState } from 'react'

/** Simulation time in seconds. A saved row supplies the initial position
 * when the bench remounts. No frame ever writes to the editor or undo log. */
export function useLabClock(initialTime: number, duration: number, rate = 1) {
  const [time, setTime] = useState(() => Math.min(initialTime, duration))
  const [playing, setPlaying] = useState(false)
  const current = useRef(time)
  const running = useRef(false)

  const pause = useCallback(() => {
    running.current = false
    setPlaying(false)
  }, [])
  const seek = useCallback((t: number) => {
    pause()
    current.current = Math.min(duration, Math.max(0, t))
    setTime(current.current)
  }, [duration, pause])
  const play = useCallback(() => {
    if (duration <= 0) return
    if (current.current >= duration) {
      current.current = 0
      setTime(0)
    }
    running.current = true
    setPlaying(true)
  }, [duration])

  useEffect(() => {
    if (current.current > duration) seek(duration)
    if (!playing || !running.current) return
    let last = performance.now()
    let frame = requestAnimationFrame(tick)
    function tick(now: number) {
      if (!running.current) return
      // Don't skip an entire experiment when a background tab wakes up.
      const step = Math.max(0, Math.min(now - last, 100)) / 1000
      last = now
      current.current = Math.min(duration, current.current + rate * step)
      setTime(current.current)
      if (current.current >= duration) pause()
      else frame = requestAnimationFrame(tick)
    }
    return () => cancelAnimationFrame(frame)
  }, [playing, rate, duration, pause, seek])

  return { time: Math.min(time, duration), playing, play, pause, seek }
}
