"use client"

import { useLanguage } from "@/components/language-provider"
import { useToast } from "@/components/toast-provider"
import { translate, type Locale } from "@/lib/i18n/messages"

export default function LanguageSwitcher() {
  const { locale, setLocale, t, preferenceUnavailable } = useLanguage()
  const toast = useToast()
  const nextLanguageKey =
    locale === "en" ? "language.bangla" : "language.english"
  const nextLanguage = t(nextLanguageKey)

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={t("language.switchTo", { language: nextLanguage })}
        title={t("language.switchTo", { language: nextLanguage })}
        aria-pressed={locale === "bn"}
        onClick={() => {
          const nextLocale: Locale = locale === "en" ? "bn" : "en"
          setLocale(nextLocale)
          toast.success(translate(nextLocale, "toast.settingsSaved"))
        }}
        className="flex h-10 min-w-10 items-center justify-center rounded-full border border-[#e8ede9] bg-white px-2.5 text-[10px] font-bold text-emerald-900 transition-colors hover:bg-emerald-50 dark:border-white/10 dark:bg-white/[0.05] dark:text-emerald-100 dark:hover:bg-white/10 sm:hidden"
      >
        {locale === "en" ? "EN" : "বাংলা"}
      </button>
      <div
        role="group"
        aria-label={t("language.group")}
        className="hidden h-10 items-center rounded-full border border-[#e8ede9] bg-white p-0.5 text-[10px] font-bold dark:border-white/10 dark:bg-white/[0.05] sm:flex"
      >
        <button
          type="button"
          aria-label={t("language.english")}
          aria-pressed={locale === "en"}
          onClick={() => {
            setLocale("en")
            if (locale !== "en") toast.success(translate("en", "toast.settingsSaved"))
          }}
          className={`min-h-8 rounded-full px-1.5 transition-colors ${
            locale === "en"
              ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-400/20 dark:text-emerald-100"
              : "text-[#617168] hover:bg-[#f4f7f4] dark:text-[#c2cdc5] dark:hover:bg-white/10"
          }`}
        >
          EN
        </button>
        <button
          type="button"
          aria-label={t("language.bangla")}
          aria-pressed={locale === "bn"}
          onClick={() => {
            setLocale("bn")
            if (locale !== "bn") toast.success(translate("bn", "toast.settingsSaved"))
          }}
          className={`min-h-8 rounded-full px-1.5 transition-colors ${
            locale === "bn"
              ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-400/20 dark:text-emerald-100"
              : "text-[#617168] hover:bg-[#f4f7f4] dark:text-[#c2cdc5] dark:hover:bg-white/10"
          }`}
        >
          বাংলা
        </button>
      </div>
      {preferenceUnavailable ? (
        <span
          role="status"
          className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950 shadow-lg dark:border-amber-400/20 dark:bg-[#2b241a] dark:text-amber-100"
        >
          {t("language.preferenceUnavailable")}
        </span>
      ) : null}
    </div>
  )
}
