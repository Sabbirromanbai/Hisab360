"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { CalendarDays, CloudUpload, Languages, LogOut, Moon, RefreshCw, Sun, UserRound, UsersRound, Wallet } from "lucide-react"
import { useTheme } from "next-themes"
import CurrentDate from "@/components/current-date"
import LanguageSwitcher from "@/components/language-switcher"
import PrimaryNavigation from "@/components/primary-navigation"
import ThemeToggle from "@/components/theme-toggle"
import { useLanguage } from "@/components/language-provider"
import { SyncStatusLine, useSync } from "@/components/sync-provider"
import { useToast } from "@/components/toast-provider"
import { signOut } from "@/lib/auth-client"
import { translate } from "@/lib/i18n/messages"
import {
  DISPLAY_NAME_MAX_LENGTH,
  loadDisplayName,
  saveDisplayName,
} from "@/lib/settings/display-name"

/** Shamiti code reads this key; keep the name exactly as agreed. */
export const SHAMITI_MONTHLY_RATE_KEY = "hisab360-shamiti-monthly-rate"
export const SHAMITI_MONTHLY_RATE_DEFAULT = 1500

const surface = {
  page: "bg-[#f1f5fb] text-[#172338] dark:bg-[#0b1321] dark:text-[#edf3ff]",
  panel:
    "rounded-[24px] border border-[#e1e8f2] bg-white shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] dark:border-[#28364d] dark:bg-[#141f32]",
}

export default function SettingsWorkspace() {
  const { t, locale, setLocale } = useLanguage()
  const { resolvedTheme, setTheme } = useTheme()
  const toast = useToast()
  const sync = useSync()
  const [themeMounted, setThemeMounted] = useState(false)
  const [displayName, setDisplayName] = useState("")
  const [shamitiRate, setShamitiRate] = useState(String(SHAMITI_MONTHLY_RATE_DEFAULT))
  const [signingOut, setSigningOut] = useState(false)

  async function handleSyncNow() {
    const ok = await sync.syncNow()
    if (ok) toast.success(t("sync.synced"))
    else toast.error(t("sync.statusError"))
  }

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await signOut()
    } catch {
      // Even if the server call fails, return to the login page; the
      // session cookie will be re-checked there.
    }
    window.location.assign("/login")
  }

  useEffect(() => {
    setThemeMounted(true)
    setDisplayName(loadDisplayName(window.localStorage))
    const savedRate = Number(window.localStorage.getItem(SHAMITI_MONTHLY_RATE_KEY))
    if (Number.isFinite(savedRate) && savedRate > 0) setShamitiRate(String(savedRate))
  }, [])

  function saveDisplayNameSetting() {
    try {
      setDisplayName(saveDisplayName(window.localStorage, displayName))
      toast.success(t("toast.settingsSaved"))
    } catch {
      toast.error(t("toast.storageWriteFailed"))
    }
  }

  function saveShamitiRate() {
    const rate = Number(shamitiRate)
    if (!Number.isFinite(rate) || rate <= 0) {
      toast.error(locale === "bn" ? "সঠিক টাকার পরিমাণ দিন" : "Enter a valid amount")
      return
    }
    try {
      window.localStorage.setItem(SHAMITI_MONTHLY_RATE_KEY, String(Math.round(rate)))
      setShamitiRate(String(Math.round(rate)))
      toast.success(t("toast.settingsSaved"))
    } catch {
      toast.error(t("toast.storageWriteFailed"))
    }
  }

  const currentTheme = themeMounted ? resolvedTheme : "dark"

  return (
    <div className={`min-h-svh ${surface.page}`}>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[#e0e7f1] bg-[#f7f9fd] px-5 py-7 dark:border-[#28364d] dark:bg-[#101a2b] xl:flex">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-[15px] bg-emerald-600 text-white">
            <Wallet aria-hidden="true" className="size-5" />
          </div>
          <div>
            <p className="text-[16px] font-bold text-[#172338] dark:text-white">HISAB<span className="text-emerald-600 dark:text-emerald-300">360</span></p>
            <p className="mt-0.5 text-[9px] font-semibold tracking-[0.15em] text-[#8290a4] uppercase dark:text-[#92a0b6]">{t("settings.title")}</p>
          </div>
        </div>
        <p className="mb-3 mt-10 px-3 text-[10px] font-semibold tracking-[0.14em] text-[#8b98ac] uppercase dark:text-[#8593aa]">{t("common.workspace")}</p>
        <PrimaryNavigation active="Settings" />
        <div className="mt-auto rounded-2xl border border-emerald-200/70 bg-emerald-50/70 p-4 dark:border-emerald-400/15 dark:bg-emerald-400/[0.06]">
          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">{t("settings.title")}</p>
          <p className="mt-2 text-xs leading-5 text-[#718098] dark:text-[#a7b3c8]">{t("settings.subtitle")}</p>
        </div>
      </aside>

      <main className="min-h-svh pb-32 xl:ml-64 xl:pb-12">
        <div className="mx-auto w-full max-w-[1320px] px-4 pb-8 pt-4 sm:px-7 sm:pt-6 lg:px-10 lg:pt-8">
          <header className="mb-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 xl:hidden">
              <div className="flex size-10 items-center justify-center rounded-[15px] bg-emerald-600 text-white"><Wallet className="size-5" /></div>
              <p className="text-sm font-bold text-[#172338] dark:text-white">HISAB360</p>
            </div>
            <div className="hidden xl:block">
              <p className="text-[10px] font-bold tracking-[0.14em] text-[#8492a7] uppercase dark:text-[#8f9db3]">{t("common.workspace")}</p>
              <h1 className="mt-1 text-xl font-bold tracking-[-0.035em] text-[#1b2a40] dark:text-white">{t("settings.title")}</h1>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <div className="hidden items-center gap-2 rounded-full border border-[#e0e7f1] bg-white/80 px-3 py-2 text-[11px] font-semibold text-[#5d6e87] dark:border-[#293850] dark:bg-[#141f32] dark:text-[#b5c1d4] sm:flex">
                <CalendarDays aria-hidden="true" className="size-4" />
                <CurrentDate />
              </div>
              <ThemeToggle />
              <LanguageSwitcher />
            </div>
          </header>

          <section className="mb-5 rounded-[27px] border border-[#263c5a] bg-[#14253f] p-5 text-white shadow-[0_18px_42px_-28px_rgba(15,35,67,0.75)] sm:p-7">
            <p className="text-sm font-medium text-slate-300">{t("settings.title")}</p>
            <h2 className="mt-1 text-[24px] font-bold tracking-[-0.04em] sm:text-[30px]">{t("settings.subtitle")}</h2>
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className={`${surface.panel} p-5`}>
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-[14px] bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300"><Languages className="size-5" /></div>
                <div>
                  <h2 className="text-[15px] font-semibold text-[#1b2a40] dark:text-[#f1f5ff]">{t("settings.language")}</h2>
                  <p className="mt-1 text-xs text-[#718098] dark:text-[#a7b3c8]">{t("settings.languageDescription")}</p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2">
                {(["en", "bn"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={locale === value}
                    onClick={() => {
                      if (locale !== value) {
                        setLocale(value)
                        toast.success(translate(value, "toast.settingsSaved"))
                      }
                    }}
                    className={`min-h-12 rounded-xl border px-3 text-sm font-bold transition-colors ${
                      locale === value
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-200"
                        : "border-[#dce4ef] bg-white text-[#51627a] dark:border-[#33425b] dark:bg-[#101a2b] dark:text-[#bdc8d8]"
                    }`}
                  >
                    {value === "en" ? t("language.english") : t("language.bangla")}
                  </button>
                ))}
              </div>
            </section>

            <section className={`${surface.panel} p-5`}>
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-[14px] bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
                  {currentTheme === "dark" ? <Moon className="size-5" /> : <Sun className="size-5" />}
                </div>
                <div>
                  <h2 className="text-[15px] font-semibold text-[#1b2a40] dark:text-[#f1f5ff]">{t("settings.appearance")}</h2>
                  <p className="mt-1 text-xs text-[#718098] dark:text-[#a7b3c8]">{t("settings.themeDescription")}</p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button type="button" aria-pressed={currentTheme === "dark"} onClick={() => { if (currentTheme !== "dark") { setTheme("dark"); toast.success(t("toast.settingsSaved")) } }} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-bold ${currentTheme === "dark" ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-200" : "border-[#dce4ef] bg-white text-[#51627a] dark:border-[#33425b] dark:bg-[#101a2b] dark:text-[#bdc8d8]"}`}>
                  <Moon className="size-4" /> {t("settings.darkTheme")}
                </button>
                <button type="button" aria-pressed={currentTheme === "light"} onClick={() => { if (currentTheme !== "light") { setTheme("light"); toast.success(t("toast.settingsSaved")) } }} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-bold ${currentTheme === "light" ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-200" : "border-[#dce4ef] bg-white text-[#51627a] dark:border-[#33425b] dark:bg-[#101a2b] dark:text-[#bdc8d8]"}`}>
                  <Sun className="size-4" /> {t("settings.lightTheme")}
                </button>
              </div>
            </section>

            <section className={`${surface.panel} p-5`}>
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-[14px] bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"><UserRound className="size-5" /></div>
                <div>
                  <h2 className="text-[15px] font-semibold text-[#1b2a40] dark:text-[#f1f5ff]">{t("settings.profile")}</h2>
                  <p className="mt-1 text-xs text-[#718098] dark:text-[#a7b3c8]">{t("settings.displayNameDescription")}</p>
                </div>
              </div>
              <label className="mt-5 block">
                <span className="mb-1.5 block text-xs font-medium text-[#51627a] dark:text-[#a7b3c8]">{t("settings.displayName")}</span>
                <input
                  type="text"
                  value={displayName}
                  maxLength={DISPLAY_NAME_MAX_LENGTH}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder={t("settings.displayNamePlaceholder")}
                  className="h-12 w-full rounded-xl border border-[#dce4ef] bg-white px-3 text-sm text-[#203049] outline-none transition-colors placeholder:text-[#94a1b5] focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/20 dark:border-[#33425b] dark:bg-[#101a2b] dark:text-white dark:placeholder:text-[#8492a8] dark:focus-visible:border-emerald-400"
                />
              </label>
              <button type="button" onClick={saveDisplayNameSetting} className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-600 px-3 text-sm font-bold text-white transition-colors hover:bg-emerald-700">
                {t("settings.saveDisplayName")}
              </button>
            </section>

            <section className={`${surface.panel} p-5`}>
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-[14px] bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"><UsersRound className="size-5" /></div>
                <div>
                  <h2 className="text-[15px] font-semibold text-[#1b2a40] dark:text-[#f1f5ff]">সমিতি: প্রতি শেয়ার মাসিক টাকা</h2>
                  <p className="mt-1 text-xs text-[#718098] dark:text-[#a7b3c8]">{locale === "bn" ? "প্রতি মাসে এক শেয়ারের জন্য কত টাকা দিতে হয়" : "Monthly amount for one Shamiti share"}</p>
                </div>
              </div>
              <label className="mt-5 block">
                <span className="mb-1.5 block text-xs font-medium text-[#51627a] dark:text-[#a7b3c8]">সমিতি: প্রতি শেয়ার মাসিক টাকা (৳)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={shamitiRate}
                  onChange={(event) => setShamitiRate(event.target.value)}
                  className="h-12 w-full rounded-xl border border-[#dce4ef] bg-white px-3 text-base font-bold text-[#203049] outline-none transition-colors focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/20 dark:border-[#33425b] dark:bg-[#101a2b] dark:text-white dark:focus-visible:border-emerald-400"
                />
              </label>
              <button type="button" onClick={saveShamitiRate} className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-600 px-3 text-sm font-bold text-white transition-colors hover:bg-emerald-700">
                {locale === "bn" ? "সেভ করুন" : "Save"}
              </button>
            </section>

            <section className={`${surface.panel} p-5`}>
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-[14px] bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300"><CloudUpload className="size-5" /></div>
                <div>
                  <h2 className="text-[15px] font-semibold text-[#1b2a40] dark:text-[#f1f5ff]">{t("sync.title")}</h2>
                  <p className="mt-1 text-xs text-[#718098] dark:text-[#a7b3c8]">{t("sync.description")}</p>
                </div>
              </div>
              {sync.userEmail ? (
                <>
                  <p className="mt-5 text-sm font-semibold text-[#203049] dark:text-[#edf3ff]">
                    {t("sync.signedInAs", { email: sync.userEmail })}
                  </p>
                  <SyncStatusLine className="mt-2 text-[#51627a] dark:text-[#bdc8d8]" />
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleSyncNow}
                      disabled={sync.syncing}
                      className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 text-base font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-70"
                    >
                      <RefreshCw className={`size-4 ${sync.syncing ? "animate-spin" : ""}`} />
                      {sync.syncing ? t("sync.syncing") : t("sync.syncNow")}
                    </button>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      disabled={signingOut}
                      className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#dce4ef] bg-white px-3 text-sm font-bold text-[#51627a] transition-colors hover:border-rose-300 hover:text-rose-700 disabled:opacity-70 dark:border-[#33425b] dark:bg-[#101a2b] dark:text-[#bdc8d8] dark:hover:border-rose-400/40 dark:hover:text-rose-300"
                    >
                      <LogOut className="size-4" />
                      {t("sync.signOut")}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <SyncStatusLine className="mt-5 text-[#51627a] dark:text-[#bdc8d8]" />
                  <p className="mt-2 text-sm leading-6 text-[#51627a] dark:text-[#bdc8d8]">
                    {t("sync.notSignedIn")}
                  </p>
                  <Link
                    href="/login"
                    className="mt-4 flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-600 px-3 text-sm font-bold text-white transition-colors hover:bg-emerald-700"
                  >
                    {t("sync.goToSignIn")}
                  </Link>
                </>
              )}
            </section>
          </div>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#dfe6f0] bg-[#f7f9fd]/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-22px_rgba(15,35,67,0.6)] backdrop-blur dark:border-[#28364d] dark:bg-[#101a2b]/95 xl:hidden">
        <PrimaryNavigation active="Settings" mobile />
      </div>
    </div>
  )
}
