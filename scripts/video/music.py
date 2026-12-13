"""The music under the product video: a short piece made here, so that it is free to use.

A soft pad, a plucked arpeggio and a light beat over four chords, at the
tempo the scenes are cut to. A new scene comes in on a cymbal swell.
Everything is synthesized with NumPy; nothing is sampled.
"""

from __future__ import annotations

import wave
from pathlib import Path

import numpy as np

RATE = 44100

# Fmaj7, G6, Em7, Am7: gentle, and it never quite comes to rest.
CHORDS = [
    (41, [53, 57, 60, 64]),
    (43, [55, 59, 62, 64]),
    (40, [52, 55, 59, 62]),
    (45, [52, 57, 60, 64]),
]


def hz(note: float) -> float:
    return 440.0 * 2 ** ((note - 69) / 12)


def smooth(signal: np.ndarray, width: int) -> np.ndarray:
    """A cheap low-pass: a moving average, twice."""
    kernel = np.ones(width) / width
    return np.convolve(np.convolve(signal, kernel, 'same'), kernel, 'same')


def pluck(note: float, seconds: float, bright: float = 1.0) -> np.ndarray:
    """An electric-piano-like note: a few harmonics that die away, the high ones first."""
    t = np.arange(int(seconds * RATE)) / RATE
    f = hz(note)
    out = np.zeros_like(t)
    for k, level in [(1, 1.0), (2, 0.42 * bright), (3, 0.16 * bright), (4, 0.07 * bright)]:
        out += level * np.sin(2 * np.pi * f * k * t) * np.exp(-t * (2.2 + 1.6 * k))
    attack = np.minimum(1, t / 0.004)
    return out * attack


def pad(notes: list[int], seconds: float) -> np.ndarray:
    """A chord held, slightly out of tune with itself, swelling in and out."""
    t = np.arange(int(seconds * RATE)) / RATE
    out = np.zeros_like(t)
    for note in notes:
        for detune in (-0.07, 0.0, 0.07):
            f = hz(note + detune)
            out += np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 2 * f * t)
    envelope = np.minimum(1, t / 0.5) * np.minimum(1, (seconds - t) / 0.6)
    return out * envelope / (len(notes) * 3)


def kick(seconds: float = 0.32) -> np.ndarray:
    t = np.arange(int(seconds * RATE)) / RATE
    phase = 2 * np.pi * (48 * t + (120 - 48) * (1 - np.exp(-t * 28)) / 28)
    return np.sin(phase) * np.exp(-t * 11)


def hat(rng: np.random.Generator, seconds: float = 0.06) -> np.ndarray:
    t = np.arange(int(seconds * RATE)) / RATE
    noise = rng.standard_normal(len(t))
    return (noise - smooth(noise, 9)) * np.exp(-t * 70)


def swell(rng: np.random.Generator, seconds: float = 1.1) -> np.ndarray:
    """Noise that rises into a cut."""
    t = np.arange(int(seconds * RATE)) / RATE
    noise = rng.standard_normal(len(t))
    return (noise - smooth(noise, 5)) * (t / seconds) ** 3


def add(track: np.ndarray, sound: np.ndarray, at: float, level: float = 1.0, pan: float = 0.0) -> None:
    start = int(at * RATE)
    if start >= track.shape[0] or start < 0:
        return
    sound = sound[: track.shape[0] - start]
    track[start : start + len(sound), 0] += sound * level * (1 - max(0.0, pan))
    track[start : start + len(sound), 1] += sound * level * (1 + min(0.0, pan))


# How full the music is in each scene: 0 is the pad and the arpeggio alone,
# 1 adds the beat, 2 a bass and more of the hat, 3 a melody on top. It
# builds, thins out in the middle and comes back fuller.
LEVELS = [1, 1, 2, 2, 0, 1, 2, 3, 3]


def write_music(path: Path, seconds: float, bar: float, cuts: list[float]) -> None:
    """Writes `seconds` of music to `path`. A bar of the video lasts `bar` seconds; `cuts` are where the scenes begin, and then where the end card does."""
    rng = np.random.default_rng(11)
    beat = bar / 2
    track = np.zeros((int((seconds + 1) * RATE), 2))
    echo = np.zeros_like(track)
    outro = cuts[-1] if cuts else seconds - 4

    def level(at: float) -> int:
        if not cuts or at < cuts[0] or at >= outro:
            return 0
        scene = max(i for i, cut in enumerate(cuts[:-1]) if cut <= at + 1e-6)
        return LEVELS[min(scene, len(LEVELS) - 1)]

    bars = int(np.ceil(seconds / bar))
    # A chord lasts two bars of the video.
    for index in range(0, bars, 2):
        at = index * bar
        if at >= outro:
            break
        root, notes = CHORDS[(index // 2) % len(CHORDS)]
        full = level(at)
        add(track, pad(notes, 2 * bar + 0.5), at, 0.15)
        add(track, pad([root + 12], 2 * bar + 0.3), at, 0.18)
        if full >= 2:
            # A bass that moves with the beat.
            for step in range(4):
                add(track, pluck(root, 0.9, 0.2), at + step * beat, 0.26 if step % 2 == 0 else 0.16)
        # The arpeggio: eight notes a chord, up and around.
        for step, which in enumerate([0, 1, 2, 3, 2, 1, 2, 3]):
            when = at + step * beat / 2
            volume = 0.20 if step % 2 == 0 else 0.13
            sound = pluck(notes[which] + 12, 1.0)
            add(track, sound, when, volume, pan=0.35 if step % 2 else -0.35)
            add(echo, sound, when + beat * 0.75, volume * 0.35, pan=-0.5 if step % 2 else 0.5)
        if full >= 3:
            # A few high notes of the chord, like a music box.
            for when, which, volume in [(0.0, 3, 0.13), (1.5, 2, 0.10), (2.0, 3, 0.12), (3.0, 1, 0.10), (3.5, 2, 0.09)]:
                sound = pluck(notes[which] + 24, 1.3, 0.5)
                add(track, sound, at + when * beat, volume, pan=0.15)
                add(echo, sound, at + (when + 1.5) * beat, volume * 0.4, pan=-0.3)
    for i in range(int(seconds / beat)):
        when = i * beat
        full = level(when)
        if full >= 1:
            if i % 2 == 0:
                add(track, kick(), when, 0.40)
            add(track, hat(rng), when + beat / 2, 0.05, pan=0.2)
        elif cuts and cuts[0] <= when < outro:
            # The thin part keeps time with the hat alone.
            add(track, hat(rng), when + beat / 2, 0.035, pan=0.2)
        if full >= 2:
            add(track, hat(rng, 0.04), when + beat / 4, 0.025, pan=-0.25)
            add(track, hat(rng, 0.04), when + 3 * beat / 4, 0.025, pan=-0.25)
    for cut in cuts:
        if cut > 1.2:
            sound = swell(rng)
            add(track, sound, cut - len(sound) / RATE, 0.035)
    # Home at last: C major, left to ring under the end card.
    add(track, pad([48, 55, 60, 64, 67], seconds - outro + 0.5), outro, 0.55)
    for step, note in enumerate([60, 64, 67, 72, 76]):
        sound = pluck(note, 2.5, 0.6)
        add(track, sound, outro + step * beat / 2, 0.30, pan=0.3 if step % 2 else -0.3)
        add(echo, sound, outro + step * beat / 2 + beat * 0.75, 0.07)
    track += echo
    # Not too bright, never clipped, and quiet enough to talk over.
    for channel in range(2):
        track[:, channel] = smooth(track[:, channel], 5)
    track = np.tanh(track * 1.25)
    track *= 0.50 / np.max(np.abs(track))
    track = track[: int(seconds * RATE)]
    with wave.open(str(path), 'wb') as out:
        out.setnchannels(2)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes((track * 32767).astype('<i2').tobytes())
