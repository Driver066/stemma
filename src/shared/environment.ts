/**
 * The environment check: the programs on this computer that features of
 * Stemma use, whether each is there, and how to install the ones that are
 * missing. Nothing here is needed to write notes and math; each item names
 * the features that need it.
 */

export const ENVIRONMENT_ITEMS = ['python', 'jupyter', 'sympy', 'matplotlib', 'cpp', 'c', 'cNotebook', 'cppNotebook', 'nativeConsole', 'latex', 'clangd', 'java', 'javaNotebook', 'jdt', 'pyright', 'ruff', 'black', 'clangFormat'] as const
export type EnvironmentItem = (typeof ENVIRONMENT_ITEMS)[number]

/** What the check found of one item. */
export interface EnvironmentStatus {
  id: EnvironmentItem
  found: boolean
  /** Where the program is, or for a Python package the Python that has it. */
  path: string | null
  /** The version of a single tool. Python package checks list their versions below. */
  version: string | null
  /** Packages that imported successfully, even if others in the group are missing. */
  installedPackages?: { name: string; version: string }[]
  /** Present when the program was located but its version check failed, even with no output. */
  versionError?: string
  /** Which programs or packages are missing, when some of those it takes are there. */
  missing: string[]
}

export interface EnvironmentReport {
  /** `process.platform` of the computer checked. */
  platform: string
  /** The Python that the settings choose, for install commands that name it. */
  python: string | null
  /** The build tool the LaTeX settings choose. */
  texTool: 'latexmk' | 'tectonic'
  items: EnvironmentStatus[]
}

/** The Python packages each item takes. */
export const PYTHON_PACKAGES: Partial<Record<EnvironmentItem, string[]>> = {
  jupyter: ['ipykernel', 'jupyter_client'],
  sympy: ['sympy'],
  matplotlib: ['matplotlib', 'numpy']
}

/** A step of the install guide: words to show, with a command to copy or a page to open. */
export interface GuideStep {
  /** The key of the words in the messages, as `envCheck.step.<key>`. */
  text: string
  command?: string
  url?: string
}

type Platform = 'darwin' | 'win32' | 'linux'

function platformOf(platform: string): Platform {
  return platform === 'darwin' || platform === 'win32' ? platform : 'linux'
}

/**
 * How a command names a program at `path`, so that the shell reads it as
 * it is: left bare when it holds only plain characters, otherwise in single
 * quotes (PowerShell's `&` runs a quoted path; a quote inside is doubled
 * there, and closed, escaped and reopened in a POSIX shell).
 */
function quoted(path: string, platform: Platform): string {
  const plain = platform === 'win32' ? /^[\w.:\\/-]+$/ : /^[\w@%+=:,./-]+$/
  if (plain.test(path)) return path
  if (platform === 'win32') return `& '${path.replace(/'/g, "''")}'`
  return `'${path.replace(/'/g, `'\\''`)}'`
}

/**
 * How to install `item` on this computer, step by step. Commands that use
 * Python name the Python of the settings, so that the packages go where
 * Stemma looks.
 */
export function installGuide(item: EnvironmentItem, report: Pick<EnvironmentReport, 'platform' | 'python' | 'texTool'>): GuideStep[] {
  const platform = platformOf(report.platform)
  const python = quoted(report.python ?? (platform === 'win32' ? 'python' : 'python3'), platform)
  const packages = PYTHON_PACKAGES[item]
  if (packages) {
    if (!report.python) return [{ text: 'needPython' }]
    return [
      { text: 'pip', command: `${python} -m pip install ${packages.join(' ')}` },
      { text: 'conda', command: `conda install ${packages.join(' ')}` },
      ...(platform === 'win32'
        ? []
        : [
            {
              text: 'venv',
              command: `python3 -m venv ~/.venvs/stemma && ~/.venvs/stemma/bin/pip install ipykernel jupyter_client sympy matplotlib numpy`
            },
            { text: 'venvSetting' }
          ])
    ]
  }
  switch (item) {
    case 'python':
      if (platform === 'darwin') {
        return [
          { text: 'brewPython', command: 'brew install python' },
          { text: 'pythonOrg', url: 'https://www.python.org/downloads/' },
          { text: 'miniconda', url: 'https://www.anaconda.com/docs/getting-started/miniconda/install' },
          { text: 'pickPython' }
        ]
      }
      if (platform === 'win32') {
        return [
          { text: 'wingetPython', command: 'winget install -e --id Python.Python.3.13' },
          { text: 'pythonOrgWindows', url: 'https://www.python.org/downloads/' },
          { text: 'miniconda', url: 'https://www.anaconda.com/docs/getting-started/miniconda/install' },
          { text: 'pickPython' }
        ]
      }
      return [{ text: 'aptPython', command: 'sudo apt install python3 python3-pip python3-venv' }, { text: 'pickPython' }]
    case 'nativeConsole':
    case 'cNotebook':
    case 'cppNotebook':
      return [
        { text: 'nativeKernel', command: 'conda create -n stemma-cc --override-channels -c conda-forge python=3.12 xeus-cpp jupyter_client jupyter_console' },
        { text: 'nativePython', command: 'conda run -n stemma-cc python -c "import sys; print(sys.executable)"' }
      ]
    case 'pyright':
      return [{ text: 'pyright' }]
    case 'black':
    case 'ruff':
      return report.python ? [{ text: 'pip', command: `${python} -m pip install ${item}` }, { text: 'selectFormatPython' }] : [{ text: 'needPython' }]
    case 'clangFormat':
      return [{ text: 'clangFormat', url: 'https://clang.llvm.org/docs/ClangFormat.html' }]
    case 'javaNotebook':
      return [{ text: 'javaNotebook', url: 'https://adoptium.net/temurin/releases/' }]
    case 'jdt':
      return [{ text: 'jdt' }]
    case 'java':
      return [{ text: 'jdk', url: 'https://adoptium.net/temurin/releases/' }]
    case 'cpp':
    case 'c':
      if (platform === 'darwin') return [{ text: 'xcode', command: 'xcode-select --install' }, { text: 'reopen' }]
      if (platform === 'win32') {
        return [
          { text: 'msys2', command: 'winget install -e --id MSYS2.MSYS2' },
          { text: 'msys2Gcc', command: 'pacman -S --needed mingw-w64-ucrt-x86_64-gcc' },
          { text: 'msys2Path', command: 'C:\\msys64\\ucrt64\\bin' },
          { text: 'reopen' }
        ]
      }
      return [{ text: 'aptCompiler', command: 'sudo apt install build-essential' }]
    case 'latex':
      if (report.texTool === 'tectonic') {
        if (platform === 'darwin') return [{ text: 'brewTectonic', command: 'brew install tectonic' }, { text: 'reopen' }]
        return [{ text: 'tectonicPage', url: 'https://tectonic-typesetting.github.io/en-US/install.html' }, { text: 'reopen' }]
      }
      if (platform === 'darwin') {
        return [
          { text: 'mactex', command: 'brew install --cask mactex-no-gui' },
          { text: 'mactexPage', url: 'https://www.tug.org/mactex/' },
          { text: 'reopen' }
        ]
      }
      if (platform === 'win32') {
        return [
          { text: 'miktex', command: 'winget install -e --id MiKTeX.MiKTeX' },
          { text: 'perl', command: 'winget install -e --id StrawberryPerl.StrawberryPerl' },
          { text: 'orTectonic' },
          { text: 'reopen' }
        ]
      }
      return [{ text: 'aptTex', command: 'sudo apt install texlive-latex-extra texlive-xetex texlive-lang-chinese latexmk' }, { text: 'orTectonic' }]
    case 'clangd':
      if (platform === 'darwin') return [{ text: 'xcodeClangd', command: 'xcode-select --install' }, { text: 'brewLlvm', command: 'brew install llvm' }]
      if (platform === 'win32') return [{ text: 'wingetLlvm', command: 'winget install -e --id LLVM.LLVM' }, { text: 'reopen' }]
      return [{ text: 'aptClangd', command: 'sudo apt install clangd' }]
    default:
      return []
  }
}
