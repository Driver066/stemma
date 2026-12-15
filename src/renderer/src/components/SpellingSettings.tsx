import { useEffect, useState } from 'react'
import { READ_ALOUD_RATES, SPELL_DIALECTS } from '../../../shared/settings'
import { voices, stopReading } from '../editor/readAloud'
import type { SpellDialect } from '../../../shared/settings'
import { wordsFromText } from '../../../shared/spell/prose'
import { t } from '../i18n'
import { updateSettings, useSettings } from '../settings'
import { Group, Setting, Switch } from './SettingsPanel'

/** A rule's name, as "VeryUnique", in words: "Very unique". */
function ruleName(rule: string): string {
  const words = rule.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
  return words.charAt(0) + words.slice(1).toLowerCase()
}

/** The user's dictionary: one word per line, kept once the field is left, so that typing a new line is not undone. */
function WordsSetting() {
  const { spellWords } = useSettings()
  const stored = spellWords.join('\n')
  const [text, setText] = useState(stored)
  const [editing, setEditing] = useState(false)
  // A word added from a mark shows up here unless the field is being edited.
  useEffect(() => {
    if (!editing) setText(stored)
  }, [stored, editing])
  return (
    <Setting label={t('settings.spellWords')} hint={t('settings.spellWords.hint')} stacked>
      <textarea
        className="settings-textarea"
        aria-label={t('settings.spellWords')}
        value={text}
        rows={4}
        placeholder={'Sylow\ntikzcd\nHartshorne'}
        spellCheck={false}
        onFocus={() => setEditing(true)}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          setEditing(false)
          void updateSettings({ spellWords: wordsFromText(text) })
        }}
      />
    </Setting>
  )
}

/** Reading notes aloud, to proofread them: how fast, and with which English voice. */
function ReadAloudSettings() {
  const settings = useSettings()
  const [english, setEnglish] = useState<SpeechSynthesisVoice[]>([])
  useEffect(() => {
    let live = true
    void voices().then((all) => {
      if (live) setEnglish(all.filter((voice) => /^en/i.test(voice.lang)))
    })
    return () => {
      live = false
    }
  }, [])
  const tryIt = (): void => {
    if (typeof speechSynthesis === 'undefined') return
    // A note being read stops for good, its marks too, not only its voice.
    stopReading()
    speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(t('settings.readAloudSample'))
    utterance.lang = 'en-US'
    const voice = english.find((each) => each.voiceURI === settings.readAloudVoice)
    if (voice) utterance.voice = voice
    utterance.rate = settings.readAloudRate
    speechSynthesis.speak(utterance)
  }
  return (
    <Group title={t('settings.group.readAloud')} hint={t('settings.group.readAloud.hint')}>
      <Setting label={t('settings.readAloudRate')} hint={t('settings.readAloudRate.hint')}>
        <select
          aria-label={t('settings.readAloudRate')}
          value={String(settings.readAloudRate)}
          onChange={(event) => void updateSettings({ readAloudRate: Number(event.target.value) })}
        >
          {READ_ALOUD_RATES.map((rate) => (
            <option key={rate} value={String(rate)}>
              {rate}×
            </option>
          ))}
        </select>
      </Setting>
      <Setting label={t('settings.readAloudVoice')} hint={t('settings.readAloudVoice.hint')}>
        <select
          aria-label={t('settings.readAloudVoice')}
          value={settings.readAloudVoice}
          onChange={(event) => void updateSettings({ readAloudVoice: event.target.value })}
        >
          <option value="">{t('settings.readAloudVoice.auto')}</option>
          {english.map((voice) => (
            <option key={voice.voiceURI} value={voice.voiceURI}>
              {voice.name} ({voice.lang})
            </option>
          ))}
        </select>
        <button type="button" className="settings-button" onClick={tryIt}>
          {t('settings.readAloudTry')}
        </button>
      </Setting>
    </Group>
  )
}

/** The settings of the English spelling and grammar check, and of reading aloud, on their own page. */
export function SpellingSettings() {
  return (
    <>
      <SpellingGroup />
      <ReadAloudSettings />
    </>
  )
}

function SpellingGroup() {
  const settings = useSettings()
  const off = settings.grammarRulesOff
  return (
    <Group title={t('settings.group.spelling')} hint={t('settings.group.spelling.hint')}>
      <Setting label={t('settings.spellCheck')} hint={t('settings.spellCheck.hint')}>
        <Switch label={t('settings.spellCheck')} checked={settings.spellCheck} onChange={(spellCheck) => void updateSettings({ spellCheck })} />
      </Setting>
      <Setting label={t('settings.grammarCheck')} hint={t('settings.grammarCheck.hint')}>
        <Switch
          label={t('settings.grammarCheck')}
          checked={settings.grammarCheck}
          onChange={(grammarCheck) => void updateSettings({ grammarCheck })}
        />
      </Setting>
      <Setting label={t('settings.spellCheckCode')} hint={t('settings.spellCheckCode.hint')}>
        <Switch
          label={t('settings.spellCheckCode')}
          checked={settings.spellCheckCode}
          onChange={(spellCheckCode) => void updateSettings({ spellCheckCode })}
        />
      </Setting>
      <Setting label={t('settings.spellDialect')} hint={t('settings.spellDialect.hint')}>
        <select
          aria-label={t('settings.spellDialect')}
          value={settings.spellDialect}
          onChange={(event) => void updateSettings({ spellDialect: event.target.value as SpellDialect })}
        >
          {SPELL_DIALECTS.map((dialect) => (
            <option key={dialect} value={dialect}>
              {t(`settings.spellDialect.${dialect}`)}
            </option>
          ))}
        </select>
      </Setting>
      <WordsSetting />
      <Setting label={t('settings.grammarRulesOff')} hint={t('settings.grammarRulesOff.hint')} stacked>
        {off.length === 0 ? (
          <span className="settings-hint">{t('settings.grammarRulesOff.none')}</span>
        ) : (
          <ul className="spell-rules-off">
            {off.map((rule) => (
              <li key={rule}>
                <span>{ruleName(rule)}</span>
                <button
                  type="button"
                  className="settings-button"
                  aria-label={t('settings.grammarRulesOff.restoreNamed', { rule: ruleName(rule) })}
                  onClick={() => void updateSettings({ grammarRulesOff: off.filter((each) => each !== rule) })}
                >
                  {t('settings.grammarRulesOff.restore')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Setting>
    </Group>
  )
}
