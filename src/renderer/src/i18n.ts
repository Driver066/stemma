import { createTranslator, pickLocale } from '../../shared/i18n'

/** The interface language, decided by the main process. */
export const locale = pickLocale(window.stemma.locale)

export const t = createTranslator(locale)
