/**
 * The Python program that recognizes math in pictures. It runs in the
 * Python of the settings (or the one set for recognizing math), stays
 * running while the app does, so that a model is loaded once, and speaks
 * JSON, one message a line, on its standard input and output. Pictures come
 * as paths of PNG files that the main process wrote.
 *
 * In:  {"id": 1, "op": "installed"}
 *      {"id": 1, "op": "recognize", "image": "/tmp/…/1.png",
 *       "mode": "formula" | "mixed", "engine": "auto" | "texteller" | "pix2text" | "pix2tex"}
 * Out: {"type": "started", "installed": ["pix2text"], "python": "3.12.4"}
 *      {"type": "loading", "id": 1, "engine": "pix2text"}  before a model is loaded
 *      {"type": "loaded", "id": 1, "engine": "pix2text"}  once it is
 *      {"id": 1, "ok": true, "installed": [...]}  for installed
 *      {"id": 1, "ok": true, "text": "...", "engine": "pix2text", "seconds": 0.8}
 *      {"id": 1, "ok": false, "reason": "missing"}  without the model asked for
 *      {"id": 1, "ok": false, "reason": "failed", "engine": "...", "error": "..."}
 */
export const FORMULA_OCR_BRIDGE = String.raw`
import importlib.util, json, os, sys, time, warnings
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
    for name in ORDER:
        try:
            if importlib.util.find_spec(name) is not None:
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

def load_texteller(mixed):
    model, tokenizer = texteller_model()
    if mixed:
        from texteller import load_latexdet_model, load_textdet_model, load_textrec_model, paragraph2md
        formulas = load_latexdet_model()
        lines = load_textdet_model()
        words = load_textrec_model()
        return lambda path: paragraph2md(path, formulas, lines, words, model, tokenizer)

    from texteller import img2latex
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

def read_paragraph(latex_ocr):
    from pix2text import MathFormulaDetector, TextFormulaOCR
    reader = TextFormulaOCR(mfd=MathFormulaDetector(), latex_ocr=latex_ocr)
    return lambda path: reader.recognize(path, return_text=True)

def load_pix2text(mixed):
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

def load_pix2tex(mixed):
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

LOADERS = {"texteller": load_texteller, "pix2text": load_pix2text, "pix2tex": load_pix2tex}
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
    choices = have if wanted == "auto" else [wanted] if wanted in have else []
    if not choices:
        send({"id": ident, "ok": False, "reason": "missing"})
        continue
    name = choices[0]
    try:
        mixed = request.get("mode") == "mixed"
        if mixed and name == "pix2tex" and "pix2text" not in have:
            send({"id": ident, "ok": False, "reason": "missing-helper"})
            continue
        key = (name, mixed)
        if key not in loaded:
            send({"type": "loading", "id": ident, "engine": name})
            loaded[key] = LOADERS[name](mixed)
            send({"type": "loaded", "id": ident, "engine": name})
        started = time.time()
        text = loaded[key](request["image"])
        send({"id": ident, "ok": True, "text": str(text), "engine": name, "seconds": round(time.time() - started, 2)})
    except Exception as error:
        send({"id": ident, "ok": False, "reason": "failed", "engine": name, "error": type(error).__name__ + ": " + str(error)})
`
