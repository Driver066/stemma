/**
 * Recognizing text or math in a picture, such as a screenshot or a box drawn on a
 * PDF page: a model that runs on this computer, in the Python of the
 * settings, turns the picture into text, LaTeX or Markdown, which is shown to be checked and
 * changed before it goes into a note. Shared by the main process, which
 * runs the model, and the page, which shows the result.
 */

/** Automatic order for formulas alone. Mixed recognition prefers Pix2Text. */
export const FORMULA_ENGINES = ['texteller', 'pix2text', 'pix2tex'] as const
export const OCR_ENGINES = [...FORMULA_ENGINES, 'rapidocr'] as const
export type OcrEngine = (typeof OCR_ENGINES)[number]

export const OCR_MODES = ['formula', 'mixed', 'text'] as const
export type OcrMode = (typeof OCR_MODES)[number]

/** Which model to use: one of them, or automatic selection by mode. */
export const OCR_ENGINE_CHOICES = ['auto', ...FORMULA_ENGINES] as const
export type OcrEngineChoice = (typeof OCR_ENGINE_CHOICES)[number]

export interface OcrEngineInfo {
  name: string
  /** What `pip install` takes. */
  pip: string
  license: string
  url: string
}

export const OCR_ENGINE_INFO: Record<OcrEngine, OcrEngineInfo> = {
  rapidocr: { name: 'RapidOCR', pip: 'rapidocr_onnxruntime', license: 'Apache-2.0', url: 'https://github.com/RapidAI/RapidOCR' },
  texteller: { name: 'TexTeller', pip: 'texteller', license: 'Apache-2.0', url: 'https://github.com/OleehyO/TexTeller' },
  pix2text: { name: 'Pix2Text', pip: 'pix2text', license: 'MIT', url: 'https://github.com/breezedeus/Pix2Text' },
  pix2tex: { name: 'pix2tex (LaTeX-OCR)', pip: 'pix2tex', license: 'MIT', url: 'https://github.com/lukas-blecher/LaTeX-OCR' }
}

/** What the Python of the settings has for recognizing math. */
export type OcrStatus =
  | { ok: true; python: string; installed: OcrEngine[] }
  | { ok: false; noPython: string }
  | { ok: false; python: string; error: string }

/** How a picture was recognized, or why it was not. */
export type OcrAnswer =
  | { ok: true; text: string; engine: OcrEngine; seconds: number }
  | { ok: false; reason: 'no-python'; command: string }
  /** No model is installed, or not the one the settings name. */
  | { ok: false; reason: 'missing'; python: string; engine: OcrEngineChoice }
  /** pix2tex reads the formulas, Pix2Text locates them and reads the surrounding text. */
  | { ok: false; reason: 'missing-helper'; python: string }
  | { ok: false; reason: 'failed'; error: string; engine?: OcrEngine }
  | { ok: false; reason: 'cancelled' }
  | { ok: false; reason: 'timeout' }

/** What the main process says while a picture is being recognized. */
export interface OcrProgress {
  /** The model is being loaded, which the first time also downloads it. */
  state: 'loading' | 'recognizing'
  engine: OcrEngine
}

/** A picture taken from the screen, or why there is none. */
export type ScreenshotAnswer =
  | { ok: true; data: Uint8Array }
  | { ok: false; reason: 'cancelled' }
  /** The system has no tool for taking a part of the screen that Stemma knows. */
  | { ok: false; reason: 'no-tool' }
  | { ok: false; reason: 'failed'; error: string }

/**
 * The command line that installs a model into the Python at `python`, for
 * the shell of the terminal: PowerShell on Windows, which runs a quoted
 * path only after its call operator `&`, and a POSIX shell elsewhere.
 */
export function installCommand(python: string, engine: OcrEngine, windows = false): string {
  const install = `-m pip install ${OCR_ENGINE_INFO[engine].pip}`
  if (windows) {
    return /[\s'"`$&|;(){}<>@#,]/.test(python) ? `& '${python.replace(/'/g, "''")}' ${install}` : `${python} ${install}`
  }
  const quoted = /[\s"'$`\\&|;()<>]/.test(python) ? `"${python.replace(/(["\\$`])/g, '\\$1')}"` : python
  return `${quoted} ${install}`
}

/**
 * The LaTeX a model gave, made ready to go between dollars: without the
 * delimiters or `\displaystyle` around it, and without the spaces some
 * models put between every token, as `x ^ { 2 }`.
 */
export function tidyRecognized(latex: string): string {
  let text = latex.replace(/\r\n?/g, '\n').trim()
  // Delimiters the model wrote around the whole of it.
  const delimiters: [RegExp, RegExp][] = [
    [/^\$\$/, /\$\$$/],
    [/^\\\[/, /\\\]$/],
    [/^\\\(/, /\\\)$/],
    [/^\$/, /\$$/]
  ]
  for (const [open, close] of delimiters) {
    if (open.test(text) && close.test(text) && text.length > 2) {
      text = text.replace(open, '').replace(close, '').trim()
      break
    }
  }
  // Wikipedia's and some models' wrapper: {\displaystyle ...}.
  const wrapped = /^\{\\displaystyle\s*([\s\S]*)\}$/.exec(text)
  if (wrapped && balanced(wrapped[1])) text = wrapped[1].trim()
  text = text.replace(/\\displaystyle\s*/g, '')
  // Words in \text{…} keep their spaces: they are kept aside meanwhile.
  const kept: string[] = []
  text = text.replace(/\\(?:text|textrm|textit|textbf|mbox|mathrm|operatorname)\s*\{(?:[^{}]|\{[^{}]*\})*\}/g, (group) => {
    kept.push(group.replace(/^(\\[A-Za-z]+)\s+\{/, '$1{'))
    return `\u0000${kept.length - 1}\u0000`
  })
  return text
    .split('\n')
    .map((line) =>
      line
        .replace(/[ \t]+/g, ' ')
        // No space next to braces, superscripts and subscripts, unless it is
        // a space of its own, `\ `. A space between letters, as the one that
        // ends a command in `\alpha x`, is never next to these.
        .replace(/(?<!\\) ([{}^_])/g, '$1')
        .replace(/([{}^_]) /g, '$1')
        .trim()
    )
    .filter((line, index, lines) => line !== '' || (index > 0 && index < lines.length - 1))
    .join('\n')
    .replace(/\u0000(\d+)\u0000/g, (_, index: string) => kept[Number(index)])
}

/** Whether the braces of `text` pair up. */
function balanced(text: string): boolean {
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '\\') {
      i++
      continue
    }
    if (char === '{') depth++
    else if (char === '}' && --depth < 0) return false
  }
  return depth === 0
}
