"""Single-column text and math. Embedded in the bridge, with lazy OCR imports."""

import io
import os
import re
import shutil
import subprocess


def ink_runs(projection, gap=0):
    """Half-open intervals of ink, joining tiny gaps within a line."""
    import numpy as np
    indices = np.flatnonzero(projection)
    if not len(indices):
        return []
    groups = np.split(indices, np.flatnonzero(np.diff(indices) > gap + 1) + 1)
    return [(int(group[0]), int(group[-1]) + 1) for group in groups]


def snap_box(box, mask, unit):
    """Include whole glyphs at the edges but leave a trailing stop in the text."""
    import numpy as np
    height, width = mask.shape
    (x, y), (right, bottom) = np.rint(np.asarray(box)[[0, 2]]).astype(int)
    x, y = max(0, x), max(0, y)
    right, bottom = min(width, right), min(height, bottom)
    if right <= x or bottom <= y:
        return None
    band = mask[y:bottom]
    cols = [(a, b) for a, b in ink_runs(band.any(0)) if x <= (a + b) / 2 < right]
    if not cols:
        return None
    a, b = cols[-1]
    if len(cols) > 1 and b - a < unit * .47:
        ink = np.nonzero(band[:, a:b])[0]
        if np.ptp(ink) < unit * .46 and ink.min() > .49 * (bottom - y):
            cols.pop()
    x, right = cols[0][0], cols[-1][1]
    # Recover superscripts, fraction bars and descenders near the boundary.
    rows = [(a, b) for a, b in ink_runs(mask[:, x:right].any(1), 1)
            if y < (a + b) / 2 < bottom or (a <= y and b >= bottom)]
    if rows:
        y, bottom = rows[0][0], rows[-1][1]
    return x, int(y), right, int(bottom)


def formula_boxes(image, mask, unit, detector):
    from PIL import ImageOps
    import numpy as np

    def detect(source):
        # Aim for 19px glyphs. Bound both axes even for very tall selections.
        scale = min(max(320 / source.width, 19 / unit), 2400 / max(source.size))
        shape = tuple(max(32, int(v * scale)) for v in reversed(source.size))
        return detector(source.copy(), resized_shape=shape, conf=.25, verbose=False)

    def align(detections, offset):
        spans = []
        for item in detections:
            span = snap_box(np.asarray(item["box"]) - offset, mask, unit)
            if span and span not in spans:
                spans.append(span)
        return spans

    try:
        spans = align(detect(image), 0)
        if spans:
            return spans
    except Exception:
        # A narrow selection can fail in the detector before producing boxes.
        pass
    return align(detect(ImageOps.expand(image, 64, "white")), 64)


def english_text(command, crop):
    """Tesseract and its English data are optional. Never lose the first reading."""
    from PIL import Image, ImageOps
    buffer = io.BytesIO()
    enlarged = crop.resize((crop.width * 2, crop.height * 2), Image.Resampling.LANCZOS)
    ImageOps.expand(enlarged, 12, "white").save(buffer, format="PNG")
    result = subprocess.run(
        [command, "stdin", "stdout", "-l", "eng", "--psm", "7"],
        input=buffer.getvalue(), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
        timeout=5, check=True, env=dict(os.environ, OMP_THREAD_LIMIT="1"),
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    return result.stdout.decode("utf-8").strip()


def text_chunk(image, gray, bounds, unit, reader):
    import numpy as np
    from PIL import ImageOps
    x, y, right, bottom = bounds
    region = gray[y:bottom, x:right]
    rows, cols = np.nonzero(region < 180)
    # A lone antialiased edge pixel outside a matrix isn't a full stop.
    if not len(rows) or (len(rows) == 1 and region.min() >= 170):
        return None
    crop = image.crop((x + cols.min(), y + rows.min(), x + cols.max() + 1, y + rows.max() + 1))
    if crop.height < unit * .49 and crop.width < unit * .55:
        if crop.height > crop.width * 1.3:
            return "sign", ",", None
        density = np.mean(np.asarray(crop.convert("L")) < 175)
        return "sign", "。" if density < .61 else ".", None
    text = reader.recognize_only(np.asarray(ImageOps.expand(crop, 3, "white")))["text"]
    return "text", text.strip(), crop


def plain_text_rows(results):
    """Group adjacent pieces on a line. Keep large vertical gaps as paragraph breaks."""
    lines = []
    boxes = []
    for points, text, _ in results:
        if text.strip():
            ys = [p[1] for p in points]
            boxes.append((min(ys), max(ys), min(p[0] for p in points), text.strip()))
    for top, bottom, left, text in sorted(boxes):
        height = max(1, bottom - top)
        if lines and lines[-1][1] - top >= .5 * min(height, lines[-1][1] - lines[-1][0]):
            lines[-1][1] = max(lines[-1][1], bottom)
            lines[-1][2].append((left, text))
        else:
            lines.append([top, bottom, [(left, text)]])
    output = []
    for i, (top, bottom, parts) in enumerate(lines):
        if i and top - lines[i - 1][1] > .9 * (bottom - top):
            output.append("")
        output.append(" ".join(text for _, text in sorted(parts)))
    return "\n".join(output)


def markdown_rows(rows):
    has_han = any(re.search(r"[\u3400-\u9fff]", text) for row in rows
                  for kind, text, _ in row if kind == "text")
    command = None if has_han else shutil.which("tesseract")
    lines = []
    for row in rows:
        parts = []
        for kind, text, crop in row:
            if kind == "math":
                delimiter = "$$" if len(row) == 1 else "$"
                text = delimiter + text.strip() + delimiter
            else:
                if kind == "text" and command:
                    try:
                        text = english_text(command, crop) or text
                    except (OSError, subprocess.SubprocessError, UnicodeError):
                        command = None
                text = text.replace("$", r"\$")
            if text:
                # Keep punctuation against the preceding formula.
                if parts and text[0] in ".,，。!?！？:：;；、":
                    parts[-1] += text
                else:
                    parts.append(text)
        if parts:
            lines.append(" ".join(parts))
    return "\n".join(lines)


def read_regions(image, reader):
    import cv2
    import numpy as np
    from PIL import ImageOps

    gray = np.asarray(image.convert("L"))
    mask = gray < 170
    if not mask.any():
        return ""
    stats = cv2.connectedComponentsWithStats(mask.astype("uint8"))[2]
    heights = [h for w, h in stats[1:, 2:4] if h >= 9 and w > 2]
    unit = float(np.clip(np.percentile(heights, 75), 12, 48)) if heights else 20.
    spans = formula_boxes(image, mask, unit, reader.mfd)
    # Fill each formula before finding line breaks so a fraction stays together.
    for x, y, right, bottom in spans:
        mask[y:bottom, x:right] = True
    patches = [ImageOps.expand(image.crop(span), 6, "white") for span in spans]
    results = reader.latex_ocr.recognize(patches, batch_size=1) if patches else []
    if len(results) != len(spans) or any(not result["text"].strip() for result in results):
        raise ValueError("Incomplete formula recognition")

    rows = []
    for y, bottom in ink_runs(mask.any(1), int(.12 * unit)):
        items = sorted((span, result["text"]) for span, result in zip(spans, results)
                       if y <= (span[1] + span[3]) / 2 < bottom)
        chunks = []
        last = 0
        for (x, _, right, _), formula in items + [((image.width, 0, image.width, 0), None)]:
            if x < last:
                raise ValueError("Overlapping formula regions")
            if x > last:
                chunk = text_chunk(image, gray, (last, y, x, bottom), unit, reader.text_ocr)
                if chunk:
                    chunks.append(chunk)
            if formula is not None:
                chunks.append(("math", formula, None))
            last = right
        if chunks:
            rows.append(chunks)
    return markdown_rows(rows)
