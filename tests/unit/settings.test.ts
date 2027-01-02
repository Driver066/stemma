import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyChange, createSettingsWriter, defaultSettings, loadSettings, renameWithRetry } from '../../src/main/settings'
import { DEFAULT_C_FLAGS, DEFAULT_SETTINGS, FONT_SIZE, NOTE_WIDTH, normalizeSettings, noteWidthCss } from '../../src/shared/settings'
import { DEFAULT_PDF_EXPORT } from '../../src/shared/pdfExport'
import { DEFAULT_TEX_PROFILES } from '../../src/shared/texProfiles'

describe('normalizeSettings', () => {
  it('gives the defaults for anything that is not an object', () => {
    for (const raw of [undefined, null, 'live', 42, []]) {
      expect(normalizeSettings(raw)).toEqual(DEFAULT_SETTINGS)
    }
  })

  it('keeps valid values', () => {
    const settings = {
      editingMode: 'source-highlight',
      notebookMode: 'read-source',
      language: 'zh-CN',
      theme: 'dark',
      sidebarIllustration: false,
      noteFooter: false,
      noteCornerMotion: false,
      noteCorner: false,
      sidebarMotion: false,
      noteFooterMotion: false,
      themeCallouts: false,
      themeTitle: false,
      themeHeadings: false,
      themePaper: false,
      themeTabs: false,
      themeOutline: false,
      themeDrafts: false,
      themeNotebook: false,
      themeCode: false,
      themeManual: false,
      themeWelcome: false,
      codeNavigator: false,
      colorTheme: 'glacier',
      darkColorTheme: 'catppuccin',
      styleColors: { light: { 'h1-color': '#123456' }, dark: {} },
      latexColors: { light: {}, dark: { 'latex-math-command': '#123456' } },
      fonts: { latin: 'inter', cjk: 'wenkai', heading: 'smiley', code: 'fira-code' },
      wenkaiBoldStroke: 0.032,
      fontSize: 18,
      noteWidth: 70,
      inlineTitle: false,
      mergeMatchingTitle: false,
      noteLineNumbers: true,
      updateLinks: false,
      openOnFileDrop: false,
      searchExclude: 'Attachments\n*.png',
      formatBar: false,
      headingPath: false,
      pairQuotes: true,
      focusMode: true,
      focusUnit: 'section',
      typewriterScroll: true,
      cjkSpacingOnSave: true,
      formatBarLayout: { markdown: ['math.greek.alpha', '|', 'md.bold'], latex: null },
      panelLayout: { left: ['files', 'formulas'], right: ['outline', 'links', 'constants', 'chemistry', 'functions', 'variables', 'problems', 'timer', 'tasks', 'web', 'samples', 'cards', 'tablet', 'draft-plot', 'draft-calculator', 'draft-chemistry', 'draft-code', 'draft-markdown', 'draft-drawing'], hidden: ['links'] },
      linkPreview: 'hover',
      matchColor: '#ffcc00',
      mathSnippets: false,
      checkSteps: false,
      mathMacros: '\\DeclareMathOperator{\\Hom}{Hom}',
      checkUnits: false,
      valueScope: 'file',
      equationNumbers: 'all',
      checkChemistry: false,
      spellCheck: false,
      grammarCheck: false,
      spellCheckCode: false,
      spellDialect: 'british',
      spellWords: ['Sylow', 'tikzcd'],
      grammarRulesOff: ['VeryUnique'],
      codeCompletion: false,
      languageServices: false,
      autoImport: false,
      builtInSnippets: false,
      autoFraction: false,
      autoEnlargeBrackets: false,
      tabout: false,
      matrixShortcuts: false,
      removeSnippetWhitespace: false,
      rainbowBrackets: false,
      nativeKernelPython: '/env/xeus/bin/python',
      pythonPath: '/opt/miniconda3/bin/python',
      pythonFormatter: 'black',
      formatOnSave: true,
      javaServerPath: '/opt/jdtls',
      javaRuntimeHome: '/opt/jdk25',
      javaHome: '/opt/jdk-21',
      javaClasspath: '/opt/course.jar',
      cppCompiler: 'g++-14',
      cppFlags: '-std=c++20 -O0 -g',
      cCompiler: 'gcc-14',
      cFlags: '-std=c11 -g',
      texTool: 'tectonic',
      texEngine: 'xelatex',
      texCommand: '/opt/bin/tectonic',
      texBuildOnSave: false,
      texExportProfiles: [{ ...DEFAULT_TEX_PROFILES[1], name: 'Mine', displayMath: 'equation*', headings: ['chapter'] }],
      texExportProfile: 'ctex',
      vectorNotation: 'bold',
      pdfExport: { ...DEFAULT_PDF_EXPORT, pageSize: 'Letter', footer: '{page}', customMargins: { ...DEFAULT_PDF_EXPORT.customMargins } },
      browserSearchEngine: 'bing',
      browserHomePage: 'https://example.org/',
      browserAdBlock: false,
      browserOpenLinks: false,
      calloutTypes: [{ id: 'proof-sketch', color: '#3366cc', icon: 'pencil' }],
      calloutManager: false,
      templatesFolder: 'Course/Templates',
      autoSave: true,
      fileHistory: false,
      historyKinds: ['markdown', 'code', 'notebook'],
      tabWidth: 'full',
      pdfInvertDark: true,
      drawingLightInDark: true,
      structureLightInDark: true,
      wordCount: false,
      wordCountSkip: ['math', 'references', 'footnotes'],
      readAloudRate: 1.5,
      readAloudVoice: 'Samantha',
      tableFormat: false,
      browserClipFolder: 'Reading/Web',
      browserClipImages: false,
      formulaOcrMode: 'mixed',
      formulaOcrEngine: 'pix2text',
      formulaOcrPython: '/opt/venvs/ocr/bin/python',
      motion: 'reduced',
      timerGarden: 'squares',
      quickCapture: false,
      quickCaptureKey: 'Alt+Shift+K'
    }
    expect(normalizeSettings(settings)).toEqual(settings)
  })

  it('keeps the WenKai stroke in thousandths of an em, including zero and older settings', () => {
    expect(normalizeSettings({ fonts: { cjk: 'wenkai' } }).wenkaiBoldStroke).toBe(0.025)
    expect(normalizeSettings({ wenkaiBoldStroke: 0 }).wenkaiBoldStroke).toBe(0)
    expect(normalizeSettings({ wenkaiBoldStroke: 0.0139 }).wenkaiBoldStroke).toBe(0.014)
    expect(normalizeSettings({ wenkaiBoldStroke: -1 }).wenkaiBoldStroke).toBe(0)
    expect(normalizeSettings({ wenkaiBoldStroke: 1 }).wenkaiBoldStroke).toBe(0.05)
    const current = { ...DEFAULT_SETTINGS, wenkaiBoldStroke: 0.016 }
    for (const wenkaiBoldStroke of [null, '0.02', NaN, Infinity]) {
      expect(applyChange(current, { wenkaiBoldStroke })).toEqual(current)
    }
  })

  it('keeps export profiles whole, with an id each, and one of them chosen', () => {
    const settings = normalizeSettings({
      texExportProfiles: [{ id: 'a', name: 'A', code: 'fortran', numbered: 'yes' }, { id: 'a', name: 'Again' }, 7, { name: 'B' }],
      texExportProfile: 'gone'
    })
    expect(settings.texExportProfiles.map((profile) => profile.name)).toEqual(['A', 'B'])
    expect(settings.texExportProfiles[0].code).toBe(DEFAULT_TEX_PROFILES[0].code)
    expect(settings.texExportProfiles[0].numbered).toBe(true)
    expect(settings.texExportProfiles[1].id).toBe('article')
    expect(settings.texExportProfile).toBe('a')
    expect(normalizeSettings({ texExportProfiles: [] }).texExportProfiles).toEqual(DEFAULT_TEX_PROFILES)
  })

  it('turns the unit check off with the step check for settings stored before it had its own switch', () => {
    expect(normalizeSettings({ checkSteps: false }).checkUnits).toBe(false)
    expect(normalizeSettings({ checkSteps: false, checkUnits: true }).checkUnits).toBe(true)
    expect(normalizeSettings({}).checkUnits).toBe(true)
  })

  it('takes values from a section unless the whole file is chosen', () => {
    expect(normalizeSettings({}).valueScope).toBe('section')
    expect(normalizeSettings({ valueScope: 'file' }).valueScope).toBe('file')
    expect(normalizeSettings({ valueScope: 'chapter' }).valueScope).toBe('section')
  })

  it('falls back to arrows for an unknown vector notation', () => {
    expect(normalizeSettings({ vectorNotation: 'hat' }).vectorNotation).toBe('arrow')
  })

  it('refuses commands that are not one line of text', () => {
    const settings = normalizeSettings({ pythonPath: 'python3\nrm', cppCompiler: 3, cppFlags: '', cCompiler: 'gcc\nrm', cFlags: 4 })
    expect(settings.pythonPath).toBe('')
    expect(settings.cppCompiler).toBe('')
    expect(settings.cppFlags).toBe('')
    expect(settings.cCompiler).toBe('')
    expect(settings.cFlags).toBe(DEFAULT_C_FLAGS)
  })

  it('replaces invalid values one by one and drops unknown keys', () => {
    expect(
      normalizeSettings({
        editingMode: 'wysiwyg',
        notebookMode: 'json',
        language: 'fr',
        fontSize: '18',
        inlineTitle: 'yes',
        mergeMatchingTitle: 'no',
        theme: 'sepia',
        colorScheme: 'dark'
      })
    ).toEqual(DEFAULT_SETTINGS)
    expect(normalizeSettings({ editingMode: 'source', fontSize: Number.NaN })).toEqual({
      ...DEFAULT_SETTINGS,
      editingMode: 'source'
    })
  })

  it('accepts a highlight color only as #rrggbb, or null for the default', () => {
    const custom = { ...DEFAULT_SETTINGS, matchColor: '#ffcc00' }
    expect(normalizeSettings({ matchColor: '#FFCC00' }).matchColor).toBe('#ffcc00')
    expect(normalizeSettings({ matchColor: null }, custom).matchColor).toBeNull()
    for (const bad of ['red', '#fc0', '#ffcc00ff', 'url(x)', '#ffcc00; color: red', 7]) {
      expect(normalizeSettings({ matchColor: bad }).matchColor).toBeNull()
      expect(normalizeSettings({ matchColor: bad }, custom).matchColor).toBe('#ffcc00')
    }
  })

  it('rounds the text size and keeps it within range', () => {
    expect(normalizeSettings({ fontSize: 17.6 }).fontSize).toBe(18)
    expect(normalizeSettings({ fontSize: 2 }).fontSize).toBe(FONT_SIZE.min)
    expect(normalizeSettings({ fontSize: 400 }).fontSize).toBe(FONT_SIZE.max)
  })

  it('takes a note width as readable or a whole percentage within range', () => {
    expect(normalizeSettings({ noteWidth: 'readable' }).noteWidth).toBe('readable')
    expect(normalizeSettings({ noteWidth: 72.4 }).noteWidth).toBe(72)
    expect(normalizeSettings({ noteWidth: 5 }).noteWidth).toBe(NOTE_WIDTH.min)
    expect(normalizeSettings({ noteWidth: 300 }).noteWidth).toBe(NOTE_WIDTH.max)
    for (const bad of ['full', '80%', null, Number.NaN]) {
      expect(normalizeSettings({ noteWidth: bad }).noteWidth).toBe('readable')
    }
    expect(noteWidthCss('readable')).toBe('46rem')
    expect(noteWidthCss(100)).toBe('100%')
  })
})

describe('applyChange', () => {
  const current = { ...DEFAULT_SETTINGS, editingMode: 'source' as const, fontSize: 20 }

  it('changes only what was asked for', () => {
    expect(applyChange(current, { inlineTitle: false })).toEqual({
      ...current,
      inlineTitle: false
    })
  })

  it('keeps the current value when the new one is invalid', () => {
    expect(applyChange(current, { editingMode: 'nonsense', fontSize: 'big' })).toEqual(current)
    expect(applyChange(current, null)).toEqual(current)
    expect(applyChange(current, 'source')).toEqual(current)
  })
})

describe('settings file', () => {
  let dir: string
  let file: string

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-settings-'))
    // In a folder that does not exist yet, as on the first start.
    file = path.join(dir, 'user-data', 'settings.json')
  })

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true })
  })

  it('gives the defaults when there is no file or it cannot be read', async () => {
    expect(await loadSettings(file)).toEqual(DEFAULT_SETTINGS)
    await fs.mkdir(path.dirname(file), { recursive: true })
    await fs.writeFile(file, '{ not json')
    expect(await loadSettings(file)).toEqual(DEFAULT_SETTINGS)
  })

  it('starts from the defaults that STEMMA_DEFAULT_SETTINGS gives, as the end-to-end tests do', async () => {
    const base = defaultSettings({ STEMMA_DEFAULT_SETTINGS: '{"autoSave":true}' })
    expect(base).toEqual({ ...DEFAULT_SETTINGS, autoSave: true })
    expect(defaultSettings({ STEMMA_DEFAULT_SETTINGS: 'not json' })).toEqual(DEFAULT_SETTINGS)
    expect(await loadSettings(file, base)).toEqual(base)
    await fs.mkdir(path.dirname(file), { recursive: true })
    // A setting stored wins; those not stored come from the defaults given.
    await fs.writeFile(file, JSON.stringify({ fontSize: 14 }))
    expect(await loadSettings(file, base)).toEqual({ ...base, fontSize: 14 })
  })

  it('reads back what was stored', async () => {
    const settings = { ...DEFAULT_SETTINGS, editingMode: 'live-marks' as const, fontSize: 14 }
    await createSettingsWriter(file)(settings)
    expect(await loadSettings(file)).toEqual(settings)
    expect(await fs.readdir(path.dirname(file))).toEqual(['settings.json'])
  })

  it('ends with the last of a quick series of changes on disk', async () => {
    const store = createSettingsWriter(file)
    const writes = []
    for (let size = FONT_SIZE.min; size <= FONT_SIZE.max; size++) {
      writes.push(store({ ...DEFAULT_SETTINGS, fontSize: size }))
    }
    await Promise.all(writes)
    expect((await loadSettings(file)).fontSize).toBe(FONT_SIZE.max)
    expect(await fs.readdir(path.dirname(file))).toEqual(['settings.json'])
  })

  it('keeps storing after a write has failed', async () => {
    const store = createSettingsWriter(file)
    // A file where the folder should be makes the first write fail.
    await fs.writeFile(path.dirname(file), 'in the way')
    await expect(store(DEFAULT_SETTINGS)).rejects.toThrow()
    await fs.rm(path.dirname(file))
    const settings = { ...DEFAULT_SETTINGS, inlineTitle: false }
    await store(settings)
    expect(await loadSettings(file)).toEqual(settings)
  })

  it('waits while another program holds the file open', async () => {
    // Windows refuses the rename with EPERM until the other program lets go.
    const rename = fs.rename.bind(fs)
    let refusals = 3
    const spy = vi.spyOn(fs, 'rename').mockImplementation(async (from, to) => {
      if (refusals-- > 0) throw Object.assign(new Error('operation not permitted'), { code: 'EPERM' })
      return rename(from, to)
    })
    try {
      const settings = { ...DEFAULT_SETTINGS, fontSize: 15 }
      await createSettingsWriter(file)(settings)
      expect(spy).toHaveBeenCalledTimes(4)
      expect(await loadSettings(file)).toEqual(settings)
    } finally {
      spy.mockRestore()
    }
  })

  it('gives up on a rename that keeps failing or cannot succeed', async () => {
    await expect(renameWithRetry(path.join(path.dirname(file), 'missing'), file)).rejects.toMatchObject({ code: 'ENOENT' })
    const spy = vi.spyOn(fs, 'rename').mockRejectedValue(Object.assign(new Error('busy'), { code: 'EBUSY' }))
    try {
      await expect(renameWithRetry('a', 'b', 3)).rejects.toMatchObject({ code: 'EBUSY' })
      expect(spy).toHaveBeenCalledTimes(3)
    } finally {
      spy.mockRestore()
    }
  })
})

describe('equation numbering setting', () => {
  it('numbers as LaTeX does at first, and keeps only known choices', () => {
    expect(normalizeSettings({}).equationNumbers).toBe('latex')
    expect(normalizeSettings({ equationNumbers: 'off' }).equationNumbers).toBe('off')
    expect(normalizeSettings({ equationNumbers: 'some' }).equationNumbers).toBe('latex')
  })
})
