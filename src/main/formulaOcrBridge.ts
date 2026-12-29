import regions from './formulaOcrRegions.py?raw'

/**
 * The Python program that recognizes math in pictures. It runs in the
 * Python of the settings (or the one set for recognizing math), stays
 * running while the app does, so that a model is loaded once, and speaks
 * JSON, one message a line, on its standard input and output. Pictures come
 * as paths of PNG files that the main process wrote.
 *
 * In:  {"id": 1, "op": "installed"}
 *      {"id": 1, "op": "recognize", "image": "/tmp/…/1.png",
 *       "mode": "formula" | "mixed" | "text", "engine": "auto" | "texteller" | "pix2text" | "pix2tex"}
 * Out: {"type": "started", "installed": ["pix2text"], "python": "3.12.4"}
 *      {"type": "loading", "id": 1, "engine": "pix2text"}  before a model is loaded
 *      {"type": "loaded", "id": 1, "engine": "pix2text"}  once it is
 *      {"id": 1, "ok": true, "installed": [...]}  for installed
 *      {"id": 1, "ok": true, "text": "...", "engine": "pix2text", "seconds": 0.8}
 *      {"id": 1, "ok": false, "reason": "missing"}  without the model asked for
 *      {"id": 1, "ok": false, "reason": "failed", "engine": "...", "error": "..."}
 */
export const FORMULA_OCR_BRIDGE = String.raw`
import importlib.util, json, sys, time, warnings
${regions}
from functools import lru_cache

warnings.filterwarnings("ignore")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

# The models print as they load: only this program's messages go to the
# app, the rest goes to the error stream, which the app keeps for errors.
messages = sys.stdout
sys.stdout = sys.stderr

def send(message):
    messages.write(json.dumps(message, ensure_ascii=False) + "\n")
    messages.flush()

ORDER = ["texteller", "pix2text", "pix2tex"]

def installed():
    found = []
    for name in ORDER + ["rapidocr"]:
        try:
            module = "rapidocr_onnxruntime" if name == "rapidocr" else name
            if importlib.util.find_spec(module) is not None:
                found.append(name)
        except Exception:
            pass
    return found

def rgb_array(path):
    # Read with numpy, which takes any path, as OpenCV does not on Windows.
    import cv2, numpy as np
    image = cv2.imdecode(np.fromfile(path, dtype=np.uint8), cv2.IMREAD_COLOR)
    return cv2.cvtColor(image, cv2.COLOR_BGR2RGB)

# Share the formula weights when a picture is read again in the other mode.
@lru_cache(None)
def texteller_model():
    from texteller import load_model, load_tokenizer
    return load_model(use_onnx=False), load_tokenizer()

def load_texteller(mixed, helper=False):
    model, tokenizer = texteller_model()
    if mixed and not helper:
        from texteller import load_latexdet_model, load_textdet_model, load_textrec_model, paragraph2md
        formulas = load_latexdet_model()
        lines = load_textdet_model()
        words = load_textrec_model()
        def native(path):
            return paragraph2md(path, formulas, lines, words, model, tokenizer)
        return lambda path: padded_paragraph(path, native)

    from texteller import img2latex
    if mixed:
        class Crops:
            def recognize(self, images, **kwargs):
                import numpy as np
                if not images:
                    return []
                texts = img2latex(model, tokenizer, [np.asarray(im) for im in images], out_format="katex")
                return [{"text": text, "score": None} for text in texts]
        return read_paragraph(Crops())

    def run(path):
        try:
            images = [rgb_array(path)]
        except ImportError:
            images = [path]
        return img2latex(model, tokenizer, images, out_format="katex")[0]
    return run

@lru_cache(None)
def pix2text_model():
    from pix2text import LatexOCR
    return LatexOCR()

def padded_paragraph(path, recognize):
    # Keep the original file intact, including when the user switches modes.
    from tempfile import TemporaryDirectory
    try:
        from PIL import Image
    except ImportError:
        return recognize(path)
    with Image.open(path) as source:
        if source.height >= 144:
            try:
                result = recognize(path)
                if result.strip():
                    return result
            except Exception:
                pass
        page = Image.new("RGB", (max(900, source.width), max(670, source.height)), "white")
        page.paste(source, ((page.width - source.width) // 2, (page.height - source.height) // 2))
    with TemporaryDirectory() as folder:
        padded = os.path.join(folder, "paragraph.png")
        page.save(padded)
        return recognize(padded)

@lru_cache(None)
def paragraph_layout():
    from pix2text import MathFormulaDetector, TextFormulaOCR
    return TextFormulaOCR(mfd=MathFormulaDetector(), latex_ocr=None)

def read_paragraph(latex_ocr):
    # Share the detector and text weights, but keep each formula reader bound
    # to its own model when the setting changes.
    from copy import copy
    reader = copy(paragraph_layout())
    reader.latex_ocr = latex_ocr
    def native(path):
        return reader.recognize(path, return_text=True)
    def run(path):
        try:
            from PIL import Image
            with Image.open(path) as source:
                text = read_regions(source.convert("RGB"), reader)
            if text.strip():
                return text
        except Exception as error:
            print("Region recognition failed:", error, file=sys.stderr)
        return padded_paragraph(path, native)
    return run

def load_pix2text(mixed, helper=False):
    model = pix2text_model()
    if mixed:
        return read_paragraph(model)
    def run(path):
        result = model.recognize(path)
        return result["text"] if isinstance(result, dict) else str(result)
    return run

@lru_cache(None)
def pix2tex_model():
    from pix2tex.cli import LatexOCR
    return LatexOCR()

def load_pix2tex(mixed, helper=False):
    model = pix2tex_model()
    if mixed:
        # TextFormulaOCR passes a list of PIL crops. pix2tex returns only
        # the formula string, so there is no confidence score to report.
        class Crops:
            def recognize(self, images, **kwargs):
                return [{"text": model(image.convert("RGB")), "score": None} for image in images]
        return read_paragraph(Crops())

    from PIL import Image
    def run(path):
        with Image.open(path) as image:
            return model(image.convert("RGB"))
    return run

def load_text(mixed, helper=False):
    # The ONNX package contains its own detector and Chinese/English reader.
    from rapidocr_onnxruntime import RapidOCR
    reader = RapidOCR(intra_op_num_threads=2, inter_op_num_threads=1)
    def run(path):
        results, _ = reader(path)
        return plain_text_rows(results or [])
    return run

LOADERS = {"texteller": load_texteller, "pix2text": load_pix2text, "pix2tex": load_pix2tex, "rapidocr": load_text}
loaded = {}

send({"type": "started", "installed": installed(), "python": sys.version.split()[0]})

for line in sys.stdin:
    try:
        request = json.loads(line)
    except Exception:
        continue
    ident = request.get("id")
    op = request.get("op")
    if op == "installed":
        send({"id": ident, "ok": True, "installed": installed()})
        continue
    if op != "recognize":
        send({"id": ident, "ok": False, "reason": "failed", "error": "unknown request"})
        continue
    wanted = request.get("engine") or "auto"
    have = installed()
    if request.get("mode") == "text":
        choices = ["rapidocr"] if "rapidocr" in have else []
    else:
        choices = [name for name in ORDER if name in have and wanted in ("auto", name)]
    if not choices:
        send({"id": ident, "ok": False, "reason": "missing"})
        continue
    mixed = request.get("mode") == "mixed"
    helper = mixed and "pix2text" in have
    if helper and wanted == "auto":
        choices = ["pix2text"] + [name for name in choices if name != "pix2text"]
    if not mixed:
        choices = choices[:1]
    if mixed and choices == ["pix2tex"] and not helper:
        send({"id": ident, "ok": False, "reason": "missing-helper"})
        continue

    # Only Automatic may change the formula model. TexTeller alone keeps its
    # own paragraph reader, also available if Pix2Text cannot be initialized.
    attempts = [(name, helper) for name in choices]
    if helper and "texteller" in choices:
        attempts.insert(choices.index("texteller") + 1, ("texteller", False))
    for name, use_helper in attempts:
        try:
            key = (name, mixed, use_helper)
            if key not in loaded:
                send({"type": "loading", "id": ident, "engine": name})
                loaded[key] = LOADERS[name](mixed, use_helper)
                send({"type": "loaded", "id": ident, "engine": name})
            started = time.time()
            text = loaded[key](request["image"])
            if mixed and not str(text).strip():
                raise ValueError("No text or formulas found")
            send({"id": ident, "ok": True, "text": str(text), "engine": name, "seconds": round(time.time() - started, 2)})
            break
        except Exception as error:
            failure = {"id": ident, "ok": False, "reason": "failed", "engine": name, "error": type(error).__name__ + ": " + str(error)}
    else:
        send(failure)
`
