#!/usr/bin/env python3
"""Makes the product video from the scenes that `npm run video` recorded.

Each scene is a folder of screenshots of the app window and a manifest,
frames.json, that says for every frame of the video which screenshot it
shows, which part of it (the camera), where the pointer is, and the caption.
This script puts the window on a backdrop, moves the camera, draws the
pointer, the clicks, the keys pressed and the captions, fades one scene into
the next, adds a title and an end card, and has ffmpeg encode the result.

    python3 scripts/video/compose.py --locale zh-CN

Without --locale it makes the video of each language in STEMMA_VIDEO_LOCALES,
the languages that were recorded: both, unless that says otherwise.

Needs Pillow, NumPy and ffmpeg.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]

# The picture, and where the app window sits in it.
W, H = 1920, 1080
WIN_W, WIN_H = 1600, 900
WIN_X, WIN_Y = (W - WIN_W) // 2, 40
RADIUS = 18
CAPTION_Y = WIN_Y + WIN_H + (H - WIN_Y - WIN_H) // 2 - 2
FPS = 30

FADE = 12  # Frames one scene takes to fade into the next.
BAR = 36  # Scenes last a whole number of these, so that cuts fall on the beat of the music.

TEXT = {
    'zh-CN': {
        'tagline': '写数学、物理、化学和编程作业的编辑器',
        'end': ['免费', '开源', 'macOS / Windows / Linux'],
        'local': '所有内容都是你电脑上的普通文件',
    },
    'en': {
        'tagline': 'The editor for math, physics, chemistry and programming homework',
        'end': ['Free', 'Open source', 'macOS / Windows / Linux'],
        'local': 'Everything is a plain file on your computer',
    },
}
URL = 'github.com/Driver066/stemma'


# Fonts ------------------------------------------------------------------

CJK = [
    ('/System/Library/Fonts/PingFang.ttc', {'regular': 2, 'bold': 8}),
    ('/usr/share/fonts/opentype/noto/NotoSansCJK-{weight}.ttc', {'regular': 2, 'bold': 2}),
    ('C:/Windows/Fonts/msyh{suffix}.ttc', {'regular': 0, 'bold': 0}),
]
LATIN = [
    '/usr/share/fonts/opentype/inter/Inter-{weight}.otf',
    '/System/Library/Fonts/Helvetica.ttc',
    'C:/Windows/Fonts/segoeui{suffix}.ttf',
]


def font(size: int, bold: bool = False, cjk: bool = True) -> ImageFont.FreeTypeFont:
    """A font for captions: one with Chinese in it, or a Latin one."""
    weight = 'Bold' if bold else 'Regular'
    suffix = 'bd' if bold else ''
    if not cjk:
        for pattern in LATIN:
            path = pattern.format(weight='SemiBold' if bold else 'Regular', suffix='b' if bold else '')
            if os.path.exists(path):
                return ImageFont.truetype(path, size, index=1 if path.endswith('.ttc') and bold else 0)
    for pattern, index in CJK:
        path = pattern.format(weight=weight, suffix=suffix)
        if os.path.exists(path):
            return ImageFont.truetype(path, size, index=index['bold' if bold else 'regular'])
    return ImageFont.load_default(size)


def has_cjk(text: str) -> bool:
    return any('\u2e80' <= c <= '\u9fff' or '\uff00' <= c <= '\uffef' for c in text)


# Easing -----------------------------------------------------------------


def clamp(t: float) -> float:
    return max(0.0, min(1.0, t))


def ease_out(t: float) -> float:
    return 1 - (1 - clamp(t)) ** 3


def ease_in_out(t: float) -> float:
    t = clamp(t)
    return 4 * t * t * t if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2


def ease_back(t: float) -> float:
    """Past the end a little and back, for things that pop in."""
    t = clamp(t)
    c1, c3 = 1.70158, 2.70158
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2


# Fixed pictures -----------------------------------------------------------


def backdrop() -> Image.Image:
    """Deep blue, lighter behind the top of the window."""
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    t = (x / W * 0.35 + y / H * 0.65)[..., None]
    top = np.array([22, 38, 92], np.float32)
    bottom = np.array([9, 14, 38], np.float32)
    img = top * (1 - t) + bottom * t
    for cx, cy, radius, color, strength in [
        (W * 0.22, H * 0.08, 900, (64, 118, 232), 0.42),
        (W * 0.86, H * 0.95, 820, (92, 70, 210), 0.30),
    ]:
        d = np.sqrt((x - cx) ** 2 + (y - cy) ** 2) / radius
        glow = np.clip(1 - d, 0, 1)[..., None] ** 2 * strength
        img = img * (1 - glow) + np.array(color, np.float32) * glow
    # A little noise, so that the gradient does not band when encoded.
    img += np.random.default_rng(7).normal(0, 1.2, (H, W, 1)).astype(np.float32)
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), 'RGB')


def rounded_mask(width: int, height: int, radius: int) -> Image.Image:
    scale = 4
    mask = Image.new('L', (width * scale, height * scale), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, width * scale - 1, height * scale - 1), radius * scale, fill=255)
    return mask.resize((width, height), Image.LANCZOS)


def stage() -> Image.Image:
    """The backdrop with the shadow of the window on it."""
    base = backdrop().convert('RGBA')
    shadow = Image.new('L', (W, H), 0)
    ImageDraw.Draw(shadow).rounded_rectangle((WIN_X, WIN_Y + 22, WIN_X + WIN_W, WIN_Y + WIN_H + 22), RADIUS, fill=150)
    shadow = shadow.filter(ImageFilter.GaussianBlur(38))
    black = Image.new('RGBA', (W, H), (0, 0, 10, 255))
    black.putalpha(shadow)
    base.alpha_composite(black)
    return base.convert('RGB')


def pointer_sprite() -> tuple[Image.Image, tuple[int, int]]:
    """An arrow pointer, and where its tip is in the picture."""
    scale, size = 8, 44
    points = [(0, 0), (0, 17.2), (4.1, 13.4), (6.9, 19.8), (9.6, 18.6), (6.9, 12.4), (12.4, 12.4)]
    k = 1.55
    offset = 6
    poly = [((px * k + offset) * scale, (py * k + offset) * scale) for px, py in points]
    big = Image.new('RGBA', (size * scale, size * scale), (0, 0, 0, 0))
    draw = ImageDraw.Draw(big)
    draw.polygon(poly, fill=(255, 255, 255, 255))
    draw.line(poly + [poly[0]], fill=(255, 255, 255, 255), width=int(2.6 * scale), joint='curve')
    draw.polygon(poly, fill=(20, 20, 24, 255))
    arrow = big.resize((size, size), Image.LANCZOS)
    shadow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    shadow.putalpha(arrow.getchannel('A').point(lambda a: a * 0.35))
    shadow = ImageChops.offset(shadow.filter(ImageFilter.GaussianBlur(2.2)), 1, 2)
    shadow.alpha_composite(arrow)
    return shadow, (offset, offset)


# Text ---------------------------------------------------------------------

_text_cache: dict[tuple, Image.Image] = {}


def text_image(text: str, size: int, bold: bool = True, color=(255, 255, 255), shadow: bool = True) -> Image.Image:
    """`text` on a clear picture a little larger than it."""
    key = (text, size, bold, color, shadow)
    if key in _text_cache:
        return _text_cache[key]
    face = font(size, bold, cjk=has_cjk(text) or any(c in text for c in '⇧⌘⌥⏎'))
    left, top, right, bottom = face.getbbox(text)
    pad = 24
    img = Image.new('RGBA', (right - left + 2 * pad, bottom - top + 2 * pad), (0, 0, 0, 0))
    if shadow:
        under = Image.new('RGBA', img.size, (0, 0, 0, 0))
        ImageDraw.Draw(under).text((pad - left, pad - top + 3), text, font=face, fill=(0, 0, 20, 150))
        img.alpha_composite(under.filter(ImageFilter.GaussianBlur(6)))
    ImageDraw.Draw(img).text((pad - left, pad - top), text, font=face, fill=color + (255,))
    _text_cache[key] = img
    return img


def faded(img: Image.Image, alpha: float) -> Image.Image:
    if alpha >= 0.999:
        return img
    out = img.copy()
    out.putalpha(img.getchannel('A').point(lambda a: int(a * alpha)))
    return out


def put(canvas: Image.Image, img: Image.Image, cx: float, cy: float, alpha: float = 1.0) -> None:
    """Puts `img` on `canvas` with its middle at (cx, cy)."""
    if alpha <= 0.003:
        return
    canvas.alpha_composite(faded(img, alpha), (round(cx - img.width / 2), round(cy - img.height / 2)))


def keys_image(keys: str) -> Image.Image:
    """The keys of a shortcut as keycaps side by side."""
    key = ('keys', keys)
    if key in _text_cache:
        return _text_cache[key]
    caps = [text_image(k, 40, True, (255, 255, 255), shadow=False) for k in keys]
    cap, gap, pad = 76, 12, 18
    width = len(caps) * cap + (len(caps) - 1) * gap + 2 * pad
    height = cap + 2 * pad
    img = Image.new('RGBA', (width, height), (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle((0, 0, width - 1, height - 1), 26, fill=(14, 20, 44, 215))
    # On a layer of their own: drawing straight onto the plate would replace it, not go over it.
    caps_layer = Image.new('RGBA', (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(caps_layer)
    for i, glyph in enumerate(caps):
        x = pad + i * (cap + gap)
        draw.rounded_rectangle((x, pad, x + cap, pad + cap), 14, fill=(255, 255, 255, 38), outline=(255, 255, 255, 110), width=2)
    img.alpha_composite(caps_layer)
    for i, glyph in enumerate(caps):
        x = pad + i * (cap + gap)
        img.alpha_composite(glyph, (x + cap // 2 - glyph.width // 2, pad + cap // 2 - glyph.height // 2))
    _text_cache[key] = img
    return img


# Scenes -------------------------------------------------------------------


class Scene:
    def __init__(self, folder: Path):
        manifest = json.loads((folder / 'frames.json').read_text())
        self.folder = folder
        self.name = folder.name
        self.scale = manifest['scale']
        self.width = manifest['width']
        self.height = manifest['height']
        self.frames = manifest['frames']
        # Up to the next bar, with the last frame held.
        spare = (-(len(self.frames))) % BAR
        self.frames += [dict(self.frames[-1], click=False) for _ in range(spare)]

    def __len__(self) -> int:
        return len(self.frames)


class Renderer:
    def __init__(self, locale: str):
        self.locale = locale
        self.stage = stage()
        self.mask = rounded_mask(WIN_W, WIN_H, RADIUS)
        self.pointer, self.tip = pointer_sprite()
        self.icon = Image.open(ROOT / 'build' / 'icon.png').convert('RGBA')
        self._shot: tuple[str, Image.Image] | None = None
        self._window: tuple[tuple, Image.Image] | None = None

    # The app window ---------------------------------------------------------

    def shot(self, path: Path) -> Image.Image:
        if not self._shot or self._shot[0] != str(path):
            self._shot = (str(path), Image.open(path).convert('RGB'))
        return self._shot[1]

    def window(self, scene: Scene, frame: dict) -> Image.Image:
        """The backdrop with the part of the window that the camera of `frame` sees."""
        key = (str(scene.folder), frame['file'], tuple(round(v, 3) for v in frame['cam']))
        if self._window and self._window[0] == key:
            return self._window[1]
        x, y, w, h = frame['cam']
        s = scene.scale
        shot = self.shot(scene.folder / frame['file'])
        view = shot.resize((WIN_W, WIN_H), Image.LANCZOS, box=(x * s, y * s, (x + w) * s, (y + h) * s))
        out = self.stage.copy()
        out.paste(view, (WIN_X, WIN_Y), self.mask)
        self._window = (key, out)
        return out

    def scene_frame(self, scene: Scene, index: int) -> Image.Image:
        frame = scene.frames[index]
        out = self.window(scene, frame).convert('RGBA')
        x, y, w, h = frame['cam']
        zoom = WIN_W / w

        def on_picture(px: float, py: float) -> tuple[float, float]:
            return WIN_X + (px - x) * zoom, WIN_Y + (py - y) * zoom

        # The rings of the clicks of the last frames.
        for back in range(0, 14):
            if index - back < 0:
                break
            earlier = scene.frames[index - back]
            if earlier.get('click') and earlier.get('mouse'):
                cx, cy = on_picture(*earlier['mouse'])
                t = back / 13
                radius = 10 + 34 * ease_out(t)
                alpha = int(190 * (1 - t) ** 1.5)
                ring = Image.new('RGBA', (120, 120), (0, 0, 0, 0))
                draw = ImageDraw.Draw(ring)
                draw.ellipse((60 - radius, 60 - radius, 60 + radius, 60 + radius), outline=(72, 132, 245, alpha), width=5)
                draw.ellipse((60 - radius * 0.55, 60 - radius * 0.55, 60 + radius * 0.55, 60 + radius * 0.55), fill=(72, 132, 245, alpha // 3))
                if WIN_X < cx < WIN_X + WIN_W and WIN_Y < cy < WIN_Y + WIN_H:
                    out.alpha_composite(ring, (round(cx - 60), round(cy - 60)))
        if frame.get('mouse'):
            cx, cy = on_picture(*frame['mouse'])
            if WIN_X - 4 <= cx <= WIN_X + WIN_W and WIN_Y - 4 <= cy <= WIN_Y + WIN_H:
                out.alpha_composite(self.pointer, (round(cx - self.tip[0]), round(cy - self.tip[1])))

        # The keys pressed, which pop in and fade away.
        keys, since, until = self.span(scene, index, 'keys')
        if keys:
            img = keys_image(keys)
            t_in = ease_back(since / 7)
            alpha = clamp(since / 4) * clamp(until / 6)
            grown = img.resize((max(1, round(img.width * (0.8 + 0.2 * t_in))), max(1, round(img.height * (0.8 + 0.2 * t_in)))), Image.LANCZOS)
            put(out, grown, W / 2, WIN_Y + WIN_H - 96, alpha)

        # The caption, which slides up as it comes and fades as it goes.
        caption, since, until = self.span(scene, index, 'caption')
        if caption:
            img = text_image(caption, 50 if has_cjk(caption) else 46)
            alpha = ease_out(since / 9) * clamp(until / 7)
            put(out, img, W / 2, CAPTION_Y + 16 * (1 - ease_out(since / 12)), alpha)
        return out.convert('RGB')

    @staticmethod
    def span(scene: Scene, index: int, field: str) -> tuple[str, int, int]:
        """The value of `field` at a frame, for how many frames it has had it and for how many more it keeps it."""
        value = scene.frames[index].get(field) or ''
        if not value:
            return '', 0, 0
        since = 0
        while index - since - 1 >= 0 and (scene.frames[index - since - 1].get(field) or '') == value:
            since += 1
        until = 0
        while index + until + 1 < len(scene.frames) and (scene.frames[index + until + 1].get(field) or '') == value:
            until += 1
        # The last caption of a scene fades with the scene, not before it.
        if index + until + 1 >= len(scene.frames):
            until = 99
        return value, since, until

    # Cards ------------------------------------------------------------------

    def card(self, index: int, end: bool) -> Image.Image:
        """Frame `index` of the title card, or of the end card."""
        out = self.stage_plain().convert('RGBA')
        text = TEXT[self.locale]
        cy = H / 2 - (70 if end else 40)

        t = index / FPS
        size = round(230 * (0.55 + 0.45 * ease_back(t / 0.55)))
        icon = self.icon.resize((size, size), Image.LANCZOS)
        put(out, icon, W / 2, cy - 150, clamp(t / 0.25))

        name = text_image('Stemma', 118, True)
        a = ease_out((t - 0.30) / 0.5)
        put(out, name, W / 2, cy + 52 + 34 * (1 - a), a)

        if not end:
            line = text_image(text['tagline'], 44 if has_cjk(text['tagline']) else 40, False, (214, 224, 255))
            a = ease_out((t - 0.65) / 0.6)
            put(out, line, W / 2, cy + 168 + 26 * (1 - a), a)
        else:
            line = text_image('   ·   '.join(text['end']), 42, False, (214, 224, 255))
            a = ease_out((t - 0.6) / 0.6)
            put(out, line, W / 2, cy + 164 + 26 * (1 - a), a)
            a = ease_out((t - 1.0) / 0.6)
            url = text_image(URL, 40, True, (255, 255, 255), shadow=False)
            pill = Image.new('RGBA', (url.width + 40, url.height + 4), (0, 0, 0, 0))
            ImageDraw.Draw(pill).rounded_rectangle((0, 0, pill.width - 1, pill.height - 1), pill.height // 2, fill=(255, 255, 255, 30), outline=(255, 255, 255, 110), width=2)
            pill.alpha_composite(url, (20, 2))
            put(out, pill, W / 2, cy + 290 + 26 * (1 - a), a)
        return out.convert('RGB')

    def stage_plain(self) -> Image.Image:
        if not hasattr(self, '_plain'):
            self._plain = backdrop()
        return self._plain


def blend(a: Image.Image, b: Image.Image, t: float) -> Image.Image:
    return Image.blend(a, b, ease_in_out(t))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--locale', choices=sorted(TEXT), help='one language (default: those of STEMMA_VIDEO_LOCALES, or both)')
    parser.add_argument('--frames', type=Path, default=ROOT / 'video-out', help='where the recorded scenes are')
    parser.add_argument('--out', type=Path, help='the video to write (default: video-out/stemma-<locale>.mp4)')
    parser.add_argument('--scenes', nargs='*', help='only these scenes, for a look at part of the video')
    parser.add_argument('--no-cards', action='store_true', help='without the title and the end card')
    parser.add_argument('--music', type=Path, help='a piece of music to put under the video instead of the one this makes')
    parser.add_argument('--no-music', action='store_true')
    parser.add_argument('--stills', type=Path, help='write a picture of every 30th frame here instead of a video')
    args = parser.parse_args()

    if not shutil.which('ffmpeg'):
        sys.exit('ffmpeg is not installed')
    if args.locale:
        locales = [args.locale]
    else:
        # The languages the recorder was told to record.
        locales = [name.strip() for name in os.environ.get('STEMMA_VIDEO_LOCALES', 'zh-CN,en').split(',') if name.strip()]
        unknown = [name for name in locales if name not in TEXT]
        if unknown:
            sys.exit(f'STEMMA_VIDEO_LOCALES names {", ".join(unknown)}: the video is made in {" and ".join(sorted(TEXT))}')
        if len(locales) > 1 and (args.out or args.stills):
            sys.exit('--out and --stills are for one language: say which with --locale')
    for locale in locales:
        compose(args, locale)


def compose(args: argparse.Namespace, locale: str) -> None:
    """Makes the video of one language."""
    folder = args.frames / locale
    scenes = [Scene(p) for p in sorted(folder.iterdir()) if (p / 'frames.json').exists() and (not args.scenes or p.name in args.scenes)] if folder.is_dir() else []
    if not scenes:
        sys.exit(f'No scenes in {folder}: run `npm run video` first')
    out = args.out or args.frames / f'stemma-{locale}.mp4'
    renderer = Renderer(locale)

    title = 0 if args.no_cards else 3 * BAR
    end = 0 if args.no_cards else 4 * BAR
    # What is shown when, for the music and for whoever cuts the video again.
    timeline = []
    at = title
    for scene in scenes:
        timeline.append({'scene': scene.name, 'start': at, 'frames': len(scene)})
        at += len(scene)
    total = at + end
    (args.frames / f'timeline-{locale}.json').write_text(json.dumps({'fps': FPS, 'bar': BAR, 'title': title, 'end': end, 'total': total, 'scenes': timeline}, indent=1))
    print(f'{len(scenes)} scenes, {total} frames, {total / FPS:.1f} s')

    silent = out.with_suffix('.silent.mp4')
    encoder = None
    if args.stills:
        args.stills.mkdir(parents=True, exist_ok=True)
    else:
        encoder = subprocess.Popen(
            ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
             '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(silent)],
            stdin=subprocess.PIPE,
        )

    count = 0

    def emit(img: Image.Image) -> None:
        nonlocal count
        if args.stills:
            if count % 30 == 0:
                img.resize((W // 2, H // 2), Image.LANCZOS).save(args.stills / f'{count:05d}.jpg', quality=88)
        else:
            encoder.stdin.write(img.tobytes())
        count += 1
        if count % 300 == 0:
            print(f'  {count}/{total}', flush=True)

    previous: Image.Image | None = None
    for i in range(title):
        previous = renderer.card(i, end=False)
        emit(previous)
    for scene in scenes:
        last = previous
        for i in range(len(scene)):
            img = renderer.scene_frame(scene, i)
            if last is not None and i < FADE:
                img = blend(last, img, (i + 1) / (FADE + 1))
            previous = img
            emit(img)
    last = previous
    for i in range(end):
        img = renderer.card(i, end=True)
        if last is not None and i < FADE:
            img = blend(last, img, (i + 1) / (FADE + 1))
        # Out to black at the very end.
        left = end - 1 - i
        if left < 15:
            img = Image.blend(Image.new('RGB', (W, H), (4, 6, 16)), img, ease_in_out(left / 15))
        emit(img)

    if args.stills:
        print(f'Stills in {args.stills}')
        return
    encoder.stdin.close()
    if encoder.wait() != 0:
        sys.exit('ffmpeg failed')

    music = args.music
    if not music and not args.no_music:
        from music import write_music  # Beside this script.

        music = args.frames / f'music-{locale}.wav'
        write_music(music, total / FPS, BAR / FPS, [entry['start'] / FPS for entry in timeline] + [(total - end) / FPS])
    if music:
        seconds = total / FPS
        subprocess.run(
            ['ffmpeg', '-y', '-loglevel', 'error', '-i', str(silent), '-i', str(music), '-map', '0:v', '-map', '1:a',
             '-af', f'afade=t=in:d=0.6,afade=t=out:st={seconds - 2.2:.2f}:d=2.2', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
             '-t', f'{seconds:.3f}', '-movflags', '+faststart', str(out)],
            check=True,
        )
        silent.unlink()
    else:
        silent.replace(out)
    print(f'Wrote {out}')


if __name__ == '__main__':
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    main()
