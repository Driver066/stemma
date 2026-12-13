/**
 * The chime a timer plays when it ends: three soft bell tones, made with the
 * Web Audio API so that no sound file has to ship. A break ending plays them
 * rising, focus ending falling, a countdown on one note.
 */

let context: AudioContext | null = null

export type ChimeKind = 'countdown' | 'focus-end' | 'break-end'

const NOTES: Record<ChimeKind, number[]> = {
  // A5 three times.
  countdown: [880, 880, 880],
  // E6, C6, A5.
  'focus-end': [1318.5, 1046.5, 880],
  // A5, C6, E6.
  'break-end': [880, 1046.5, 1318.5]
}

export function playChime(kind: ChimeKind): void {
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume()
    const start = context.currentTime + 0.05
    NOTES[kind].forEach((frequency, index) => tone(context!, frequency, start + index * 0.32))
  } catch (error) {
    console.error('Could not play the chime:', error)
  }
}

function tone(audio: AudioContext, frequency: number, at: number): void {
  const gain = audio.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(0.22, at + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1)
  gain.connect(audio.destination)
  // A sine with a little of its octave, for a bell rather than a beep.
  for (const [multiple, level] of [
    [1, 1],
    [2, 0.25]
  ]) {
    const oscillator = audio.createOscillator()
    oscillator.type = 'sine'
    oscillator.frequency.value = frequency * multiple
    const partial = audio.createGain()
    partial.gain.value = level
    oscillator.connect(partial).connect(gain)
    oscillator.start(at)
    oscillator.stop(at + 1.15)
  }
}
