"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import {
  isLocale,
  LANGUAGE_STORAGE_KEY,
  readLanguagePreference,
  saveLanguagePreference,
} from "@/lib/i18n/locale"
import {
  translate,
  type Locale,
  type TranslationKey,
  type TranslationValues,
} from "@/lib/i18n/messages"

type Translate = (
  key: TranslationKey,
  values?: TranslationValues,
) => string

type LanguageContextValue = {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: Translate
  preferenceUnavailable: boolean
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setCurrentLocale] = useState<Locale>("en")
  const [preferenceUnavailable, setPreferenceUnavailable] = useState(false)

  useEffect(() => {
    try {
      setCurrentLocale(readLanguagePreference(window.localStorage))
    } catch {
      setPreferenceUnavailable(true)
    }

    function syncLanguage(event: StorageEvent) {
      if (event.key === LANGUAGE_STORAGE_KEY) {
        if (event.newValue === null) {
          setCurrentLocale("en")
        } else if (isLocale(event.newValue)) {
          setCurrentLocale(event.newValue)
        }
      } else if (event.key === null) {
        setCurrentLocale("en")
      }
    }

    window.addEventListener("storage", syncLanguage)
    return () => window.removeEventListener("storage", syncLanguage)
  }, [])

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  const setLocale = useCallback((nextLocale: Locale) => {
    setCurrentLocale(nextLocale)
    setPreferenceUnavailable(false)

    try {
      saveLanguagePreference(window.localStorage, nextLocale)
    } catch {
      setPreferenceUnavailable(true)
    }
  }, [])

  const t = useCallback<Translate>(
    (key, values) => translate(locale, key, values),
    [locale],
  )

  const contextValue = useMemo(
    () => ({ locale, setLocale, t, preferenceUnavailable }),
    [locale, setLocale, t, preferenceUnavailable],
  )

  return (
    <LanguageContext.Provider value={contextValue}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) {
    throw new Error("useLanguage must be used within a LanguageProvider.")
  }
  return context
}
