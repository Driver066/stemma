/**
 * The Python program that recognizes math in pictures. It runs in the
 * Python of the settings (or the one set for recognizing math), stays
 * running while the app does, so that a model is loaded once, and speaks
 * JSON, one message a line, on its standard input and output. Pictures come
 * as paths of PNG files that the main process wrote.
 *
 * In:  {"id": 1, "op": "installed"}
 *      {"id": 1, "op": "recognize", "image": "/tmp/…/1.png",
 *       "engine": "auto" | "texteller" | "pix2text" | "pix2tex"}
 * Out: {"type": "started", "installed": ["pix2text"], "python": "3.12.4"}
 *      {"type": "loading", "id": 1, "engine": "pix2text"}  before a model is loaded
 *      {"type": "loaded", "id": 1, "engine": "pix2text"}  once it is
 *      {"id": 1, "ok": true, "installed": [...]}  for installed
 *      {"id": 1, "ok": true, "latex": "...", "engine": "pix2text", "seconds": 0.8}
 *      {"id": 1, "ok": false, "reason": "missing"}  without the model asked for
 *      {"id": 1, "ok": false, "reason": "failed", "engine": "...", "error": "..."}
 */
export const FORMULA_OCR_BRIDGE = String.raw`
import importlib.util, json, os, sys, time, warnings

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

def load_texteller():
    from texteller import img2latex, load_model, load_tokenizer
    model = load_model(use_onnx=False)
    tokenizer = load_tokenizer()
    def run(path):
        try:
            images = [rgb_array(path)]
        except ImportError:
            images = [path]
        return img2latex(model, tokenizer, images, out_format="katex")[0]
    return run

def load_pix2text():
    from pix2text import LatexOCR
    model = LatexOCR()
    def run(path):
        result = model.recognize(path)
        return result["text"] if isinstance(result, dict) else str(result)
    return run

def load_pix2tex():
    from PIL import Image
    from pix2tex.cli import LatexOCR
    model = LatexOCR()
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
        if name not in loaded:
            send({"type": "loading", "id": ident, "engine": name})
            loaded[name] = LOADERS[name]()
            send({"type": "loaded", "id": ident, "engine": name})
        started = time.time()
        latex = loaded[name](request["image"])
        send({"id": ident, "ok": True, "latex": str(latex), "engine": name, "seconds": round(time.time() - started, 2)})
    except Exception as error:
        send({"id": ident, "ok": False, "reason": "failed", "engine": name, "error": type(error).__name__ + ": " + str(error)})
`
