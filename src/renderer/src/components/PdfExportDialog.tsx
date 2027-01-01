import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'
import { Braces, GraduationCap, Palette, PanelTop, RectangleVertical, SeparatorHorizontal, Type } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  DEFAULT_PDF_EXPORT,
  HOMEWORK_COVERS,
  MARGIN_PRESETS,
  PAGE_BREAKS,
  PAGE_SIZES,
  PDF_FONTS,
  PDF_LIMITS,
  PROBLEM_SPLITS,
  normalizePdfExport,
  paperSize
} from '../../../shared/pdfExport'
import type { Margins, PdfExportOptions } from '../../../shared/pdfExport'
import { editorColors, exportColors, PAPER_APPEARANCES, paperLook } from '../../../shared/exportColors'
import type { PaperAppearance } from '../../../shared/exportColors'
import { baseName } from '../../../shared/paths'
import { describeError } from '../errors'
import { t, useLocale } from '../i18n'
import { getSettings, useSettings } from '../settings'
import { useDarkTheme } from '../theme'
import { loadPdfJs, PDFJS_DATA } from './FileViewers'
import { countText, SeverityIcon } from './ProblemsPanel'
import { countProblems, problemSources, warnsBeforeExport } from '../../../shared/problems'
import { useProblemsAt } from '../problems/store'
import { readHomeworkInfo } from '../../../shared/homework'
import type { HomeworkInfo, ProblemPages } from '../../../shared/homework'
import { ExportThemePicker, exportThemeName } from './ExportThemePicker'
import { ProblemPagesTable } from './ProblemPagesTable'

/** The preview is laid out again this long after the last change. */
const PREVIEW_DELAY_MS = 450
/** Pages beyond this are left out of the preview. */
const PREVIEW_PAGES = 24
/** How wide a page shows in the preview, in CSS pixels. */
const PREVIEW_WIDTH = 300

/** The sections of the dialog, one shown at a time beside the list of them. */
const SECTIONS = ['homework', 'colors', 'page', 'text', 'headerFooter', 'pageBreaks', 'css'] as const
type Section = (typeof SECTIONS)[number]

const SECTION_ICONS: Record<Section, LucideIcon> = {
  homework: GraduationCap,
  colors: Palette,
  page: RectangleVertical,
  text: Type,
  headerFooter: PanelTop,
  pageBreaks: SeparatorHorizontal,
  css: Braces
}

/** The section shown when the dialog opens: the one last looked at. */
let lastSection: Section = 'homework'

interface PdfExportDialogProps {
  /** The note to export. */
  path: string
  onCancel(): void
  /** Called with the choices once the user asks to export. */
  onExport(options: PdfExportOptions): void
  /** Closes the dialog and shows the problems the checks found in the note. */
  onShowProblems(): void
}

/**
 * Says, above the choices, that the checks found errors or warnings in the
 * note, with which checks found them, and offers to show them. The note
 * can still be exported.
 */
function ProblemWarning({ path, onShow }: { path: string; onShow(): void }) {
  const problems = useProblemsAt(path)
  if (!warnsBeforeExport(problems)) return null
  const count = countProblems(problems)
  const sources = problemSources(problems)
  const text = sources.length > 0
    ? t('problems.export', { problems: countText(count), sources: sources.join(t('problems.and')) })
    : t('problems.exportNoSource', { problems: countText(count) })
  return (
    <div className="pdf-export-problems" role="alert" data-severity={count.errors > 0 ? 'error' : 'warning'}>
      <SeverityIcon severity={count.errors > 0 ? 'error' : 'warning'} size={16} />
      <div className="pdf-export-problems-text">
        <span>{text}</span>
        <span className="muted">{t('problems.exportAnyway')}</span>
      </div>
      <button type="button" className="dialog-button" onClick={onShow}>
        {t('problems.exportShow')}
      </button>
    </div>
  )
}

/** What a section is set to, in a few words under its name in the list. */
function sectionSummary(section: Section, choices: PdfExportOptions): string {
  switch (section) {
    case 'homework':
      return choices.homework ? t('pdfDialog.on') : t('pdfDialog.off')
    case 'colors':
      return [
        t(`export.paper.${choices.paperAppearance}`),
        exportThemeName(choices.colorTheme, choices.paperAppearance)
      ].join(' · ')
    case 'page':
      return [
        choices.pageSize === 'custom' ? t('pdfDialog.pageSize.custom') : choices.pageSize,
        choices.landscape ? t('pdfDialog.landscape') : t('pdfDialog.portrait'),
        t('pdfDialog.marginSummary', { margin: t(`pdfDialog.margin.${choices.margin}`) })
      ].join(' · ')
    case 'text':
      return `${t(`pdfDialog.font.${choices.font}`)} · ${choices.fontSize} pt`
    case 'headerFooter': {
      const parts = [choices.header.trim() && t('pdfDialog.header'), choices.footer.trim() && t('pdfDialog.footer')].filter(Boolean)
      return parts.length > 0 ? parts.join(t('pdfDialog.and')) : t('pdfDialog.none')
    }
    case 'pageBreaks':
      return t(`pdfDialog.pageBreak.${choices.pageBreak}`)
    case 'css':
      return choices.css.trim() ? t('pdfDialog.set') : t('pdfDialog.none')
  }
}

/**
 * The choices for exporting a note to PDF, beside a preview of the pages
 * that updates as they change. It opens with the choices used last. The
 * choices are in sections, one shown at a time, listed down the left.
 */
export function PdfExportDialog({ path, onCancel, onExport, onShowProblems }: PdfExportDialogProps) {
  useLocale()
  const [choices, setChoices] = useState<PdfExportOptions>(() => normalizePdfExport(getSettings().pdfExport))
  const change = (patch: Partial<PdfExportOptions>): void =>
    setChoices((current) => normalizePdfExport({ ...current, ...patch }))
  const [section, setSection] = useState<Section>(lastSection)
  const show = (next: Section): void => {
    lastSection = next
    setSection(next)
  }
  const dialog = useRef<HTMLDivElement>(null)

  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus()
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCancel()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  const onNavKey = (event: ReactKeyboardEvent): void => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (step === 0) return
    event.preventDefault()
    const next = SECTIONS[(SECTIONS.indexOf(section) + step + SECTIONS.length) % SECTIONS.length]
    show(next)
    dialog.current?.querySelector<HTMLElement>(`#pdf-export-tab-${next}`)?.focus()
  }

  const paper = paperSize(choices)
  const sides: (keyof Margins)[] = ['top', 'bottom', 'left', 'right']
  const panel = (name: Section, description: ReactNode, children: ReactNode) => (
    <div
      className="pdf-export-panel"
      role="tabpanel"
      id={`pdf-export-panel-${name}`}
      aria-labelledby={`pdf-export-tab-${name}`}
      hidden={section !== name}
    >
      <h3 className="pdf-export-panel-title">{t(`pdfDialog.section.${name}`)}</h3>
      {description && <p className="pdf-export-panel-description muted">{description}</p>}
      {children}
    </div>
  )

  return (
    <div className="pdf-export-layer" onMouseDown={(event) => event.target === event.currentTarget && onCancel()}>
      <div
        className="pdf-export-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t('pdfDialog.title')}
        ref={dialog}
      >
        <div className="pdf-export-body">
          <nav className="pdf-export-nav">
            <header className="pdf-export-header">
              <h2>{t('pdfDialog.title')}</h2>
              <span className="muted" title={baseName(path)}>
                {baseName(path)}
              </span>
            </header>
            <div role="tablist" aria-orientation="vertical" aria-label={t('pdfDialog.sections')} onKeyDown={onNavKey}>
              {SECTIONS.map((name) => {
                const Icon = SECTION_ICONS[name]
                const selected = section === name
                return (
                  <button
                    key={name}
                    type="button"
                    role="tab"
                    id={`pdf-export-tab-${name}`}
                    aria-controls={`pdf-export-panel-${name}`}
                    aria-selected={selected}
                    aria-label={t(`pdfDialog.section.${name}`)}
                    tabIndex={selected ? 0 : -1}
                    className="pdf-export-tab"
                    data-on={name === 'homework' && choices.homework ? 'true' : undefined}
                    onClick={() => show(name)}
                  >
                    <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span className="pdf-export-tab-text">
                      <span className="pdf-export-tab-name">{t(`pdfDialog.section.${name}`)}</span>
                      <span className="pdf-export-tab-summary">{sectionSummary(name, choices)}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </nav>
          <form
            className="pdf-export-form"
            onSubmit={(event) => {
              event.preventDefault()
              onExport(choices)
            }}
          >
            <ProblemWarning path={path} onShow={onShowProblems} />

            {panel('homework', null, <HomeworkSection path={path} choices={choices} change={change} />)}

            {panel(
              'colors',
              t(`export.paper.${choices.paperAppearance}.hint`),
              <ColorSection choices={choices} change={change} />
            )}

            {panel(
              'page',
              t('pdfDialog.section.page.description'),
              <>
                <Card>
                  <Row label={t('pdfDialog.pageSize')}>
                    <span className="muted pdf-export-paper">
                      {round(paper.width)} × {round(paper.height)} mm
                    </span>
                    <select
                      name="pageSize"
                      value={choices.pageSize}
                      onChange={(event) => change({ pageSize: event.target.value as PdfExportOptions['pageSize'] })}
                    >
                      {PAGE_SIZES.map((size) => (
                        <option key={size} value={size}>
                          {size === 'custom' ? t('pdfDialog.pageSize.custom') : size}
                        </option>
                      ))}
                    </select>
                  </Row>
                  {choices.pageSize === 'custom' && (
                    <Row label="">
                      <NumberField
                        name="customWidth"
                        label={t('pdfDialog.width')}
                        unit="mm"
                        value={choices.customWidth}
                        limits={PDF_LIMITS.paper}
                        onChange={(value) => change({ customWidth: value })}
                      />
                      <NumberField
                        name="customHeight"
                        label={t('pdfDialog.height')}
                        unit="mm"
                        value={choices.customHeight}
                        limits={PDF_LIMITS.paper}
                        onChange={(value) => change({ customHeight: value })}
                      />
                    </Row>
                  )}
                  <Row label={t('pdfDialog.orientation')}>
                    <Segmented
                      name="orientation"
                      value={choices.landscape ? 'landscape' : 'portrait'}
                      options={[
                        ['portrait', t('pdfDialog.portrait')],
                        ['landscape', t('pdfDialog.landscape')]
                      ]}
                      onChange={(value) => change({ landscape: value === 'landscape' })}
                    />
                  </Row>
                  <Row label={t('pdfDialog.scale')}>
                    <NumberField
                      name="scale"
                      unit="%"
                      value={choices.scale}
                      limits={PDF_LIMITS.scale}
                      step={5}
                      onChange={(value) => change({ scale: value })}
                    />
                  </Row>
                </Card>
                <Card title={t('pdfDialog.margins')}>
                  <Row label="" wide>
                    <Segmented
                      name="margin"
                      value={choices.margin}
                      options={MARGIN_PRESETS.map((preset) => [preset, t(`pdfDialog.margin.${preset}`)])}
                      onChange={(value) => change({ margin: value as PdfExportOptions['margin'] })}
                    />
                  </Row>
                  {choices.margin === 'custom' && (
                    <Row label="" wide>
                      <div className="pdf-export-margins">
                        {sides.map((side) => (
                          <NumberField
                            key={side}
                            name={`margin-${side}`}
                            label={t(`pdfDialog.${side}`)}
                            unit="mm"
                            value={choices.customMargins[side]}
                            limits={PDF_LIMITS.margin}
                            onChange={(value) => change({ customMargins: { ...choices.customMargins, [side]: value } })}
                          />
                        ))}
                      </div>
                    </Row>
                  )}
                </Card>
              </>
            )}

            {panel(
              'text',
              t('pdfDialog.section.text.description'),
              <>
                <Card>
                  <Row label={t('pdfDialog.font')}>
                    <Segmented
                      name="font"
                      value={choices.font}
                      options={PDF_FONTS.map((font) => [font, t(`pdfDialog.font.${font}`)])}
                      onChange={(value) => change({ font: value as PdfExportOptions['font'] })}
                    />
                  </Row>
                  <Row label={t('pdfDialog.fontSize')}>
                    <NumberField
                      name="fontSize"
                      unit="pt"
                      value={choices.fontSize}
                      limits={PDF_LIMITS.fontSize}
                      step={0.5}
                      onChange={(value) => change({ fontSize: value })}
                    />
                  </Row>
                  <Row label={t('pdfDialog.lineHeight')}>
                    <NumberField
                      name="lineHeight"
                      value={choices.lineHeight}
                      limits={PDF_LIMITS.lineHeight}
                      step={0.1}
                      onChange={(value) => change({ lineHeight: value })}
                    />
                  </Row>
                </Card>
                <Card title={t('pdfDialog.content')}>
                  <Switch name="title" checked={choices.title} onChange={(title) => change({ title })}>
                    {t('pdfDialog.showTitle')}
                  </Switch>
                  {choices.title && (
                    <Switch
                      name="mergeMatchingTitle"
                      checked={choices.mergeMatchingTitle}
                      onChange={(mergeMatchingTitle) => change({ mergeMatchingTitle })}
                    >
                      {t('settings.mergeMatchingTitle')}
                    </Switch>
                  )}
                  <Switch name="properties" checked={choices.properties} onChange={(properties) => change({ properties })}>
                    {t('pdfDialog.showProperties')}
                  </Switch>
                  <Switch name="endnotes" checked={choices.endnotes} onChange={(endnotes) => change({ endnotes })}>
                    {t('pdfDialog.endnotes')}
                  </Switch>
                  <Switch name="outline" checked={choices.outline} onChange={(outline) => change({ outline })}>
                    {t('pdfDialog.outline')}
                  </Switch>
                  <Switch
                    name="englishLabels"
                    checked={choices.englishLabels}
                    detail={t('pdfDialog.englishLabels.detail')}
                    onChange={(englishLabels) => change({ englishLabels })}
                  >
                    {t('pdfDialog.englishLabels')}
                  </Switch>
                </Card>
              </>
            )}

            {panel(
              'headerFooter',
              t('pdfDialog.section.headerFooter.description'),
              <>
                <Card>
                  <Row label={t('pdfDialog.header')} wide>
                    <TextField name="header" value={choices.header} onChange={(header) => change({ header })} />
                  </Row>
                  <Row label={t('pdfDialog.footer')} wide>
                    <TextField name="footer" value={choices.footer} onChange={(footer) => change({ footer })} />
                  </Row>
                </Card>
                <Hint text={t('pdfDialog.headerHint')} />
              </>
            )}

            {panel(
              'pageBreaks',
              t('pdfDialog.section.pageBreaks.description'),
              <>
                <Card>
                  <Row label={t('pdfDialog.pageBreak.label')}>
                    <select
                      name="pageBreak"
                      value={choices.pageBreak}
                      onChange={(event) => change({ pageBreak: event.target.value as PdfExportOptions['pageBreak'] })}
                    >
                      {PAGE_BREAKS.map((choice) => (
                        <option key={choice} value={choice}>
                          {t(`pdfDialog.pageBreak.${choice}`)}
                        </option>
                      ))}
                    </select>
                  </Row>
                  <Switch name="ruleBreaks" checked={choices.ruleBreaks} onChange={(ruleBreaks) => change({ ruleBreaks })}>
                    {t('pdfDialog.ruleBreaks')}
                  </Switch>
                </Card>
                <Hint text={t('pdfDialog.breakHint')} />
              </>
            )}

            {panel(
              'css',
              t('pdfDialog.cssHint'),
              <Card>
                <div className="pdf-export-card-body">
                  <CssField value={choices.css} onChange={(css) => change({ css })} />
                </div>
              </Card>
            )}
            {/* Enter in a field exports. */}
            <button type="submit" hidden />
          </form>
          <Preview path={path} choices={choices} />
        </div>
        <footer className="pdf-export-footer">
          <Check name="openAfter" checked={choices.openAfter} onChange={(openAfter) => change({ openAfter })}>
            {t('pdfDialog.openAfter')}
          </Check>
          <span className="pdf-export-spacer" />
          <button
            type="button"
            className="dialog-button"
            onClick={() => setChoices({ ...DEFAULT_PDF_EXPORT, customMargins: { ...DEFAULT_PDF_EXPORT.customMargins } })}
          >
            {t('pdfDialog.reset')}
          </button>
          <button type="button" className="dialog-button" onClick={onCancel}>
            {t('pdfDialog.cancel')}
          </button>
          <button type="button" className="dialog-button" data-primary="true" onClick={() => onExport(choices)}>
            {t('pdfDialog.export')}
          </button>
        </footer>
      </div>
    </div>
  )
}

/** The fields the note's front matter gives for the cover, in the dialog's words. */
function useHomeworkInfo(path: string): HomeworkInfo | null {
  const [info, setInfo] = useState<HomeworkInfo | null>(null)
  useEffect(() => {
    let current = true
    window.stemma.fs
      .read(path)
      .then((file) => current && setInfo(readHomeworkInfo(file.content)))
      .catch(() => current && setInfo({}))
    return () => {
      current = false
    }
  }, [path])
  return info
}

/**
 * Homework mode: each problem on a page of its own, and the name, course
 * and assignment from the front matter on the first page.
 */
function HomeworkSection({
  path,
  choices,
  change
}: {
  path: string
  choices: PdfExportOptions
  change(patch: Partial<PdfExportOptions>): void
}) {
  const info = useHomeworkInfo(path)
  const found = info ? (['name', 'course', 'assignment', 'date'] as const).filter((field) => info[field]) : []
  return (
    <>
      <label className="pdf-export-hero" data-on={choices.homework}>
        <span className="pdf-export-hero-icon" aria-hidden="true">
          <GraduationCap size={20} strokeWidth={1.75} />
        </span>
        <span className="pdf-export-hero-text">
          <span className="pdf-export-hero-title">{t('pdfDialog.homework.on')}</span>
          <span className="muted">{t('pdfDialog.homework.description')}</span>
        </span>
        <input
          type="checkbox"
          className="settings-switch"
          name="homework"
          checked={choices.homework}
          onChange={(event) => change({ homework: event.target.checked })}
        />
      </label>
      {choices.homework && (
        <>
          <Card>
            <Row label={t('pdfDialog.homework.split')}>
              <select
                name="problemSplit"
                value={choices.problemSplit}
                onChange={(event) => change({ problemSplit: event.target.value as PdfExportOptions['problemSplit'] })}
              >
                {PROBLEM_SPLITS.map((split) => (
                  <option key={split} value={split}>
                    {t(`pdfDialog.homework.split.${split}`)}
                  </option>
                ))}
              </select>
            </Row>
            <Row label={t('pdfDialog.homework.cover')}>
              <Segmented
                name="cover"
                value={choices.cover}
                options={HOMEWORK_COVERS.map((cover) => [cover, t(`pdfDialog.homework.cover.${cover}`)])}
                onChange={(value) => change({ cover: value as PdfExportOptions['cover'] })}
              />
            </Row>
            {choices.cover !== 'none' && (
              <Row label={t('pdfDialog.homework.name')}>
                {info?.name ? (
                  <span className="pdf-export-value">{info.name}</span>
                ) : (
                  <input
                    type="text"
                    className="pdf-export-text pdf-export-name"
                    name="studentName"
                    value={choices.studentName}
                    maxLength={PDF_LIMITS.name}
                    spellCheck={false}
                    placeholder={t('pdfDialog.homework.namePlaceholder')}
                    onChange={(event) => change({ studentName: event.target.value })}
                  />
                )}
              </Row>
            )}
          </Card>
          {choices.cover !== 'none' && (
            <Card title={t('pdfDialog.homework.fromProperties')}>
              <div className="pdf-export-card-body" data-testid="homework-found">
                {found.length > 0 ? (
                  <div className="pdf-export-chips">
                    {found.map((field) => (
                      <span key={field} className="pdf-export-chip">
                        <span className="pdf-export-chip-key">{t(`pdfDialog.homework.field.${field}`)}</span>
                        <span className="pdf-export-chip-value">{info?.[field]}</span>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="pdf-export-empty muted">{t('pdfDialog.homework.none')}</p>
                )}
              </div>
            </Card>
          )}
          <Hint text={t('pdfDialog.homework.keys')} />
        </>
      )}
    </>
  )
}

function round(value: number): string {
  return String(Math.round(value * 10) / 10)
}

/** A hint whose `quoted` parts show as code. */
function Hint({ text }: { text: string }) {
  return (
    <p className="pdf-export-hint muted">
      {text.split('`').map((part, index) => (index % 2 === 1 ? <code key={index}>{part}</code> : part))}
    </p>
  )
}

function ColorSection({ choices, change }: { choices: PdfExportOptions; change(patch: Partial<PdfExportOptions>): void }) {
  const editor = editorColors(useSettings(), useDarkTheme())
  const { colorTheme, paperAppearance, paperPattern } = choices
  const colors = exportColors(colorTheme, editor, paperAppearance)
  return (
    <>
      <Card>
        <Row label={t('export.paper')}>
          <Segmented
            name="paperAppearance"
            value={paperAppearance}
            options={PAPER_APPEARANCES.map((paper) => [paper, t(`export.paper.${paper}`)])}
            onChange={(value) => change({ paperAppearance: value as PaperAppearance })}
          />
        </Row>
      </Card>
      <ExportThemePicker value={colorTheme} paper={paperAppearance} onChange={(colorTheme) => change({ colorTheme })} />
      {colors?.pattern && (
        <Card>
          <Switch name="paperPattern" checked={paperPattern} onChange={(value) => change({ paperPattern: value })}>
            {t('export.paper.pattern')}
          </Switch>
        </Card>
      )}
    </>
  )
}

/** A rounded box of rows, with an optional small heading above it. */
function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="pdf-export-card-group">
      {title && <h4 className="pdf-export-card-title">{title}</h4>}
      <div className="pdf-export-card">{children}</div>
    </section>
  )
}

/** A row of a card: the name on the left, the control on the right. */
function Row({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className="pdf-export-row" data-wide={wide ? 'true' : undefined}>
      {label && <span className="pdf-export-label">{label}</span>}
      <div className="pdf-export-control">{children}</div>
    </div>
  )
}

/** A row of a card that turns something on or off. */
function Switch(props: {
  name: string
  checked: boolean
  detail?: string
  onChange(checked: boolean): void
  children: ReactNode
}) {
  return (
    <label className="pdf-export-row pdf-export-switch-row">
      <span className="pdf-export-switch-text">
        <span>{props.children}</span>
        {props.detail && <span className="pdf-export-switch-detail muted">{props.detail}</span>}
      </span>
      <input
        type="checkbox"
        className="settings-switch"
        name={props.name}
        checked={props.checked}
        onChange={(event) => props.onChange(event.target.checked)}
      />
    </label>
  )
}

function Check(props: { name: string; checked: boolean; onChange(checked: boolean): void; children: ReactNode }) {
  return (
    <label className="pdf-export-check">
      <input
        type="checkbox"
        name={props.name}
        checked={props.checked}
        onChange={(event) => props.onChange(event.target.checked)}
      />
      {props.children}
    </label>
  )
}

function Segmented(props: {
  name: string
  value: string
  options: [string, string][]
  onChange(value: string): void
}) {
  return (
    <div className="settings-segmented pdf-export-segmented" role="radiogroup">
      {props.options.map(([value, label]) => (
        <label key={value} data-checked={props.value === value}>
          <input
            type="radio"
            name={props.name}
            value={value}
            checked={props.value === value}
            onChange={() => props.onChange(value)}
          />
          {label}
        </label>
      ))}
    </div>
  )
}

/**
 * A number that is taken once it is valid; what is typed in between stays
 * as typed, and leaving the field shows the number taken.
 */
function NumberField(props: {
  name: string
  label?: string
  unit?: string
  value: number
  limits: { min: number; max: number }
  step?: number
  onChange(value: number): void
}) {
  const [text, setText] = useState(String(props.value))
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    if (!editing) setText(String(props.value))
  }, [props.value, editing])
  return (
    <label className="pdf-export-number">
      {props.label && <span>{props.label}</span>}
      <input
        type="number"
        name={props.name}
        value={text}
        min={props.limits.min}
        max={props.limits.max}
        step={props.step ?? 1}
        onFocus={() => setEditing(true)}
        onBlur={() => setEditing(false)}
        onChange={(event) => {
          setText(event.target.value)
          const value = Number(event.target.value)
          if (event.target.value.trim() !== '' && Number.isFinite(value)) {
            if (value >= props.limits.min && value <= props.limits.max) props.onChange(value)
          }
        }}
      />
      {props.unit && <span className="muted">{props.unit}</span>}
    </label>
  )
}

function TextField(props: { name: string; value: string; onChange(value: string): void }) {
  return (
    <input
      type="text"
      className="pdf-export-text"
      name={props.name}
      value={props.value}
      maxLength={PDF_LIMITS.template}
      spellCheck={false}
      onChange={(event) => props.onChange(event.target.value)}
    />
  )
}

function CssField(props: { value: string; onChange(value: string): void }) {
  return (
    <textarea
      className="pdf-export-css"
      name="css"
      value={props.value}
      maxLength={PDF_LIMITS.css}
      spellCheck={false}
      rows={4}
      placeholder=".print-note h2 { color: #2f6fd0; }"
      onChange={(event) => props.onChange(event.target.value)}
    />
  )
}

type PreviewState =
  | { kind: 'rendering' }
  | { kind: 'done'; pages: number; problems: ProblemPages[] | null }
  | { kind: 'failed'; reason: string }

/** The pages as they will print, laid out again a moment after each change. */
function Preview({ path, choices }: { path: string; choices: PdfExportOptions }) {
  const pagesRef = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<PreviewState>({ kind: 'rendering' })
  const key = JSON.stringify(choices)
  // The theme can change in another window or when the system switches looks.
  const editor = editorColors(useSettings(), useDarkTheme())
  const palette = choices.colorTheme === 'current'
    ? JSON.stringify([editor.theme, editor.styleColors[paperLook(choices.paperAppearance)]])
    : null

  useEffect(() => {
    let cancelled = false
    setState({ kind: 'rendering' })
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const [{ data, problems }, { lib }] = await Promise.all([window.stemma.pdf.preview(path, JSON.parse(key)), loadPdfJs()])
          if (cancelled) return
          const task = lib.getDocument({
            data,
            cMapUrl: PDFJS_DATA + 'cmaps/',
            cMapPacked: true,
            standardFontDataUrl: PDFJS_DATA + 'standard_fonts/',
            wasmUrl: PDFJS_DATA + 'wasm/',
            iccUrl: PDFJS_DATA + 'iccs/'
          })
          try {
            const document = await task.promise
            const canvases: HTMLCanvasElement[] = []
            const ratio = window.devicePixelRatio || 1
            for (let number = 1; number <= Math.min(document.numPages, PREVIEW_PAGES); number++) {
              const page = await document.getPage(number)
              const base = page.getViewport({ scale: 1 })
              const viewport = page.getViewport({ scale: (PREVIEW_WIDTH / base.width) * ratio })
              const canvas = window.document.createElement('canvas')
              canvas.width = Math.ceil(viewport.width)
              canvas.height = Math.ceil(viewport.height)
              canvas.style.width = `${PREVIEW_WIDTH}px`
              canvas.style.aspectRatio = `${base.width} / ${base.height}`
              canvas.dataset.page = String(number)
              await page.render({ canvas, viewport }).promise
              if (cancelled) return
              canvases.push(canvas)
            }
            if (cancelled) return
            pagesRef.current?.replaceChildren(...canvases)
            setState({ kind: 'done', pages: document.numPages, problems })
          } finally {
            void task.destroy()
          }
        } catch (error) {
          if (!cancelled) setState({ kind: 'failed', reason: describeError(error) })
        }
      })()
    }, PREVIEW_DELAY_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [path, key, palette])

  return (
    <section className="pdf-export-preview" aria-label={t('pdfDialog.preview')} data-state={state.kind}>
      <div className="pdf-export-preview-head">
        <span className="pdf-export-preview-title">{t('pdfDialog.preview')}</span>
        <span className="pdf-export-preview-status">
          {state.kind === 'rendering'
            ? t('pdfDialog.rendering')
            : state.kind === 'failed'
              ? t('pdfDialog.previewFailed', { reason: state.reason })
              : state.pages === 1
                ? t('pdfDialog.onePage')
                : t('pdfDialog.pages', { count: String(state.pages) })}
        </span>
      </div>
      {state.kind === 'done' && state.problems && (
        <div className="pdf-export-problem-pages">
          <ProblemPagesTable problems={state.problems} />
        </div>
      )}
      <div className="pdf-export-pages" ref={pagesRef} />
    </section>
  )
}
