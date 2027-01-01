import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, launch, page, readFile, showPanel, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const file = 'words.md'
const panel = () => page.locator('.study-panel')
const button = (name: string) => panel().getByRole('button', { name, exact: true })
const field = (face: string) => panel().locator('[data-face="' + face + '"] textarea')
const section = (name: string) => panel().locator('[data-section="' + name + '"]').click()
const practice = (name: string) => panel().locator('[data-practice="' + name + '"]')
const grade = (n: number) => panel().locator('[data-grade="' + n + '"]')
const deck = () => panel().locator('.card-deck select')
async function select(text: string) {
  const line = editor(file).locator('.cm-line', { hasText: text }).first()
  await line.click()
  await page.keyboard.press('End')
  for (const _ of text) await page.keyboard.press('Shift+ArrowLeft')
  return line
}
async function create() {
  await button('Create card').click()
  await expect(panel().getByRole('status')).toContainText('Card created')
}
async function draft() {
  await showPanel('cards')
  await section('create')
}

test('collects back first, appends two selections and persists both Markdown faces across a restart', async () => {
  test.setTimeout(60000)
  const source = 'take temporarily\n\nborrow\n\nfrom someone\n'
  await fs.writeFile(path.join(workspace, file), source)
  await treeItem(file).click()
  const line = await select('take temporarily')
  await chooseFromNextMenu('Add selection to card back')
  await line.click({ button: 'right', position: { x: 12, y: 10 } })
  await expect(field('back')).toHaveValue('take temporarily')
  await expect(field('front')).toHaveValue('')
  await select('borrow')
  await page.locator('.quick-card').click()
  await expect(field('front')).toHaveValue('borrow')
  await select('from someone')
  await button('Add selection to card back').click()
  await expect(field('back')).toHaveValue('take temporarily\n\nfrom someone')
  await field('front').fill('**borrow** $x^2$')
  await field('back').fill('==take temporarily== $F=ma$')
  await button('Preview').click()
  await expect(panel().locator('.katex')).toHaveCount(2)
  await expect(panel().locator('mark')).toHaveText('take temporarily')
  await create()
  expect(await readFile(file)).toBe(source)
  await app.close()
  await launch()
  await showPanel('cards')
  await section('study')
  await practice('daily').click()
  await expect(panel().locator('.card-review .katex')).toHaveCount(1)
  await expect(panel().locator('.card-review')).not.toContainText('temporarily')
  await button('Show answer').click()
  await expect(panel().locator('.card-review .katex')).toHaveCount(2)
  await expect(panel().locator('.card-grades button')).toHaveCount(4)
  await grade(4).click()
  await button('Back to study').click()
  await expect(practice('daily')).toBeDisabled()
})

test('multiple blanks accept their own alternatives, flag errors, then clear them without rescheduling', async () => {
  await draft()
  await button('Fill blanks').click()
  await field('front').fill('I borrow, you lend.')
  for (const [start, end] of [[14, 18], [2, 8]]) {
    await field('front').evaluate((input: HTMLTextAreaElement, range) => {
      input.focus()
      input.setSelectionRange(range[0], range[1])
    }, [start, end])
    await button('Make blank').click()
  }
  await panel().locator('.card-gap input').last().fill('loan;give')
  await create()
  await section('study')
  await practice('free').click()
  await expect(panel().locator('.card-paper')).toContainText('I 〔1〕, you 〔2〕.')
  await panel().getByRole('textbox').nth(0).fill('lend')
  await panel().getByRole('textbox').nth(1).fill(' LOAN ')
  await button('Check answers').click()
  await expect(panel().locator('[data-correct=true]')).toHaveCount(1)
  await expect(panel().locator('[data-correct=false]')).toHaveCount(1)
  await grade(3).click()
  await button('Back to study').click()
  await practice('mistakes').click()
  await button('Show answer').click()
  await grade(3).click()
  await button('Back to study').click()
  await expect(practice('mistakes')).toBeDisabled()
  await expect(practice('daily')).toBeEnabled()
})

test('switches decks, checks a meaning and spelling, keeps dictation hidden and rates a one-sided card', async () => {
  test.setTimeout(60000)
  await draft()
  await button('New deck').click()
  await panel().getByLabel('Deck name').fill('English')
  await button('Save').click()
  await button('Recall meaning').click()
  await field('front').fill('colour')
  await field('back').fill('颜色')
  await panel().getByLabel('Other accepted meanings').fill('色彩')
  await panel().getByLabel('Other accepted spellings').fill('color')
  await create()
  await section('study')
  for (const [mode, answer] of [['free', '色彩'], ['spell', 'color'], ['listen', 'colour']]) {
    await practice(mode).click()
    if (mode === 'listen') {
      await expect(panel().locator('.card-paper')).not.toContainText('colour')
      await page.evaluate(() => {
        const synth = window.speechSynthesis
        Object.defineProperty(synth, 'getVoices', { value: () => [{ lang: 'en-US', localService: true }] })
        Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } })
        Object.defineProperty(synth, 'speak', { value: (speech: { text: string }) => document.title = speech.text })
      })
      await button('Play the word').click()
      await expect(page).toHaveTitle('colour')
    }
    await panel().getByRole('textbox').fill(answer)
    await button('Check answers').click()
    await expect(panel().locator('[data-correct=true]')).toHaveCount(1)
    await grade(3).click()
    await button('Back to study').click()
  }
  await deck().selectOption('default')
  await expect(panel()).toContainText('first card')
  await section('create')
  await button('One side').click()
  await field('front').fill('# One side')
  await create()
  await section('study')
  await practice('daily').click()
  await expect(panel().locator('h1')).toHaveText('One side')
  await grade(1).click()
  await button('Back to study').click()
  await expect(practice('mistakes')).toBeEnabled()
  await deck().selectOption({ label: 'English' })
  await expect(practice('mistakes')).toBeDisabled()
  await expect(practice('daily')).toBeEnabled()
})

test('English and Mandarin dictation produce non-silent audio with no installed system voices', async () => {
  test.setTimeout(60000)
  await draft()
  await page.evaluate(() => {
    Object.defineProperty(window, 'speechSynthesis', { value: undefined })
    const original = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      const clip = this.buffer
      if (clip && clip.duration > 0.12 && clip.getChannelData(0).some((value) => Math.abs(value) > 0.01)) {
        document.documentElement.dataset.played = 'true'
      }
      return original.apply(this, args)
    }
  })
  for (const term of ['borrow', '借用']) {
    await field('front').fill(term)
    await field('back').fill('definition')
    await create()
  }
  await section('study')
  await practice('listen').click()
  for (let index = 0; index < 2; index++) {
    await page.evaluate(() => { delete document.documentElement.dataset.played })
    await button('Play the word').click()
    await expect(page.locator('html')).toHaveAttribute('data-played', 'true', { timeout: 12000 })
    await button('Show answer').click()
    await grade(3).click()
  }
  await expect(button('Back to study')).toBeVisible()
})

test('changes card content, moves it into another deck and preserves its review state', async () => {
  test.setTimeout(60000)
  await draft()
  await field('front').fill('hello')
  await field('back').fill('greeting')
  await create()
  await section('study')
  await practice('daily').click()
  await page.getByRole('button', { name: 'Expand Study cards over the editor' }).click()
  await expect(page.locator('.body')).toHaveAttribute('data-expanded', 'true')
  await button('Show answer').click()
  await grade(4).click()
  await button('Back to study').click()
  await button('New deck').click()
  await panel().getByLabel('Deck name').fill('Greetings')
  await button('Save').click()
  await expect(deck()).not.toHaveValue('default')
  await deck().selectOption('default')
  await section('browse')
  await button('Edit').click()
  await field('back').fill('say hello')
  await panel().locator('.card-field select').selectOption({ label: 'Greetings' })
  await button('Save changes').click()
  await expect(panel().locator('.card-open')).toContainText('say hello')
  await section('study')
  await expect(practice('daily')).toBeDisabled()
  await expect(practice('free')).toBeEnabled()
  await section('browse')
  await button('Delete').click()
  await button('Confirm deletion').click()
  await expect(panel()).toContainText('No cards in this deck yet.')
})
