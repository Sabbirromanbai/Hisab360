import type { Locale } from "./messages"

export const LANGUAGE_STORAGE_KEY = "hisab360:language"

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "bn"
}

export function readLanguagePreference(
  storage: Pick<Storage, "getItem">,
): Locale {
  const value = storage.getItem(LANGUAGE_STORAGE_KEY)
  return isLocale(value) ? value : "en"
}

export function saveLanguagePreference(
  storage: Pick<Storage, "setItem">,
  locale: Locale,
): void {
  storage.setItem(LANGUAGE_STORAGE_KEY, locale)
}
