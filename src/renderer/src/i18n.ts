import { useSyncExternalStore } from 'react'
import { createTranslator, pickLocale } from '../../shared/i18n'
import type { Locale, MessageKey, Translate } from '../../shared/i18n'

/**
 * The interface language, decided by the main process. It can change while
 * the app runs, when another language is picked in the settings: React
 * components follow it through `useLocale`, and elements built outside React
 * through `translate`.
 */

let locale: Locale = pickLocale(window.stemma.locale)
let translator = createTranslator(locale)
const listeners = new Set<() => void>()

/** Looks up text in the current interface language. */
export const t: Translate = (key, params) => translator(key, params)

export function getLocale(): Locale {
  return locale
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * The current interface language. Call it in a component that shows
 * translated text, so that the component shows it again in another language.
 */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, getLocale)
}

/** Subscribes to changes of the interface language. Returns an unsubscribe function. */
export function onLocaleChange(listener: () => void): () => void {
  return subscribe(listener)
}

type Translated = 'text' | 'title' | 'aria-label' | 'placeholder'

const ATTRIBUTE = 'data-i18n'

function apply(node: Element, keys: Partial<Record<Translated, MessageKey>>): void {
  for (const [name, key] of Object.entries(keys) as [Translated, MessageKey][]) {
    if (name === 'text') node.textContent = t(key)
    else node.setAttribute(name, t(key))
  }
}

/**
 * Puts translated text on an element built outside React, and keeps it in
 * the interface language when that changes.
 */
export function translate<T extends Element>(node: T, keys: Partial<Record<Translated, MessageKey>>): T {
  node.setAttribute(ATTRIBUTE, JSON.stringify(keys))
  apply(node, keys)
  return node
}

/**
 * Puts the elements under `root` that `translate` labeled into the current
 * language. The page's own elements are done when the language changes; an
 * element that is not in the page then, such as the editor of a tab in the
 * background, must be done by its owner.
 */
export function retranslate(root: ParentNode): void {
  for (const node of root.querySelectorAll(`[${ATTRIBUTE}]`)) {
    try {
      apply(node, JSON.parse(node.getAttribute(ATTRIBUTE) ?? '{}') as Partial<Record<Translated, MessageKey>>)
    } catch {
      // Not ours.
    }
  }
}

export function setLocale(next: string): void {
  const picked = pickLocale(next)
  if (picked === locale) return
  locale = picked
  translator = createTranslator(locale)
  document.documentElement.lang = locale
  retranslate(document)
  for (const listener of [...listeners]) listener()
}

window.stemma.onLocaleChange(setLocale)
