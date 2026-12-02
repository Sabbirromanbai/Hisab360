"use client"

import { useEffect, useState, type FormEvent } from "react"
import {
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
} from "lucide-react"
import LanguageSwitcher from "@/components/language-switcher"
import ThemeToggle from "@/components/theme-toggle"
import { useLanguage } from "@/components/language-provider"
import { signIn, signUp, useSession } from "@/lib/auth-client"
import { loadDisplayName } from "@/lib/settings/display-name"
import type { TranslationKey } from "@/lib/i18n/messages"

type Mode = "signin" | "signup"
type BootstrapState = "checking" | "setup" | "closed" | "unknown"

const inputClassName =
  "h-12 w-full rounded-xl border border-[#dce4ef] bg-white pl-11 pr-11 text-sm text-[#203049] outline-none transition-colors placeholder:text-[#94a1b5] focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/20 disabled:opacity-60 dark:border-[#33425b] dark:bg-[#101a2b] dark:text-white dark:placeholder:text-[#8492a8] dark:focus-visible:border-emerald-400"

const labelClassName =
  "mb-1.5 block text-xs font-medium text-[#51627a] dark:text-[#a7b3c8]"

function mapAuthError(
  error: { status?: number; message?: string } | null | undefined,
  mode: Mode,
  t: (key: TranslationKey) => string,
): string {
  if (!error) return t("auth.errorGeneric")
  const message = error.message ?? ""
  if (message.toLowerCase().includes("registration is closed")) {
    return t("auth.errorRegistrationClosed")
  }
  if (error.status === 401 || /invalid|incorrect/i.test(message)) {
    return t("auth.errorInvalidCredentials")
  }
  if (error.status === 403) {
    return mode === "signup"
      ? t("auth.errorRegistrationClosed")
      : t("auth.errorGeneric")
  }
  if (error.status === 400 || error.status === 422) {
    return t("auth.errorValidation")
  }
  return t("auth.errorGeneric")
}

export default function LoginForm() {
  const { t } = useLanguage()
  const { data: session, isPending: sessionPending } = useSession()
  const [bootstrap, setBootstrap] = useState<BootstrapState>("checking")
  const [mode, setMode] = useState<Mode>("signin")
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Already signed in? Go straight to the dashboard.
  useEffect(() => {
    if (!sessionPending && session?.user) {
      window.location.assign("/")
    }
  }, [session, sessionPending])

  useEffect(() => {
    setName(loadDisplayName(window.localStorage))
    let cancelled = false
    ;(async () => {
      try {
        const response = await fetch("/api/auth/bootstrap", {
          headers: { accept: "application/json" },
        })
        if (!response.ok) throw new Error("bootstrap failed")
        const body: unknown = await response.json()
        if (cancelled) return
        const needsSetup =
          typeof body === "object" &&
          body !== null &&
          (body as { needsSetup?: unknown }).needsSetup === true
        setBootstrap(needsSetup ? "setup" : "closed")
        if (needsSetup) setMode("signup")
      } catch {
        if (!cancelled) setBootstrap("unknown")
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const isSignup = mode === "signup" && bootstrap === "setup"
  const checking = bootstrap === "checking" || sessionPending

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError(null)

    const trimmedEmail = email.trim()
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)
    if (!emailValid || password.length < 8) {
      setError(t("auth.errorValidation"))
      return
    }

    setBusy(true)
    try {
      if (isSignup) {
        const result = await signUp.email({
          email: trimmedEmail,
          password,
          name: name.trim() || trimmedEmail.split("@")[0] || "Owner",
        })
        if (result.error) {
          setError(mapAuthError(result.error, "signup", t))
          setBusy(false)
          return
        }
      } else {
        const result = await signIn.email({ email: trimmedEmail, password })
        if (result.error) {
          setError(mapAuthError(result.error, "signin", t))
          setBusy(false)
          return
        }
      }
      // Full navigation so the app (and cloud sync) starts with the new
      // session in place.
      window.location.assign("/")
    } catch {
      setError(t("auth.errorNetwork"))
      setBusy(false)
    }
  }

  return (
    <div className="min-h-svh bg-[#f1f5fb] text-[#172338] dark:bg-[#0b1321] dark:text-[#edf3ff]">
      <header className="mx-auto flex w-full max-w-[1100px] items-center justify-between px-4 pt-5 sm:px-7">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt=""
            aria-hidden="true"
            className="size-10 rounded-[15px] shadow-sm shadow-emerald-900/15"
          />
          <div>
            <p className="text-[16px] leading-5 font-bold tracking-[-0.04em] text-[#172338] dark:text-white">
              HISAB<span className="text-emerald-600 dark:text-emerald-300">360</span>
            </p>
            <p className="mt-0.5 text-[9px] font-semibold tracking-[0.15em] text-[#8290a4] uppercase dark:text-[#92a0b6]">
              {t("dashboard.brand.tagline")}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LanguageSwitcher />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1100px] items-center justify-center px-4 pb-16 pt-8 sm:px-7 lg:pt-14">
        <div className="grid w-full max-w-[880px] overflow-hidden rounded-[27px] border border-[#e1e8f2] bg-white shadow-[0_24px_60px_-32px_rgba(27,45,75,0.45)] dark:border-[#28364d] dark:bg-[#141f32] md:grid-cols-[1fr_1.1fr]">
          <section className="relative hidden flex-col justify-between overflow-hidden bg-[linear-gradient(150deg,#172e55_0%,#1d3f70_52%,#5540a3_100%)] p-7 text-white md:flex">
            <div
              aria-hidden="true"
              className="absolute -right-16 -top-20 size-64 rounded-full bg-violet-300/10 blur-2xl"
            />
            <div className="relative z-10">
              <p className="text-[10px] font-bold tracking-[0.16em] text-sky-100/70 uppercase">
                HISAB360
              </p>
              <h1 className="mt-3 text-[26px] font-bold leading-tight tracking-[-0.03em]">
                {t("dashboard.liveWorkspace")}
              </h1>
              <p className="mt-3 text-[13px] leading-6 text-sky-100/75">
                {t("dashboard.liveWorkspaceDescription")}
              </p>
            </div>
            <div className="relative z-10 flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-4">
              <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-emerald-300" />
              <p className="text-xs leading-5 text-sky-100/80">
                {t("auth.localNote")}
              </p>
            </div>
          </section>

          <section className="p-6 sm:p-8">
            <h2 className="text-[22px] font-bold tracking-[-0.03em] text-[#1b2a40] dark:text-white">
              {checking
                ? t("auth.signInTitle")
                : isSignup
                  ? t("auth.createOwnerTitle")
                  : t("auth.signInTitle")}
            </h2>
            <p className="mt-1.5 text-[13px] leading-5 text-[#718098] dark:text-[#a7b3c8]">
              {isSignup ? t("auth.createOwnerSubtitle") : t("auth.signInSubtitle")}
            </p>

            {bootstrap === "closed" ? (
              <p className="mt-4 rounded-xl border border-emerald-200/70 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-medium leading-5 text-emerald-900 dark:border-emerald-400/15 dark:bg-emerald-400/[0.06] dark:text-emerald-100">
                {t("auth.setupClosed")}
              </p>
            ) : null}

            {checking ? (
              <div className="mt-8 flex items-center gap-3 text-sm text-[#718098] dark:text-[#a7b3c8]">
                <Loader2 aria-hidden="true" className="size-5 animate-spin" />
                {t("dashboard.loading")}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
                {isSignup ? (
                  <div>
                    <label htmlFor="auth-name" className={labelClassName}>
                      {t("auth.name")}
                    </label>
                    <div className="relative">
                      <UserRound
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-[#94a1b5]"
                      />
                      <input
                        id="auth-name"
                        type="text"
                        autoComplete="name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder={t("auth.namePlaceholder")}
                        disabled={busy}
                        className={inputClassName}
                      />
                    </div>
                  </div>
                ) : null}

                <div>
                  <label htmlFor="auth-email" className={labelClassName}>
                    {t("auth.email")}
                  </label>
                  <div className="relative">
                    <Mail
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-[#94a1b5]"
                    />
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder={t("auth.emailPlaceholder")}
                      disabled={busy}
                      className={inputClassName}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-password" className={labelClassName}>
                    {t("auth.password")}
                  </label>
                  <div className="relative">
                    <LockKeyhole
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-[#94a1b5]"
                    />
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={isSignup ? "new-password" : "current-password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder={t("auth.passwordPlaceholder")}
                      disabled={busy}
                      className={inputClassName}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#94a1b5] transition-colors hover:text-[#51627a] dark:hover:text-[#dbe4f2]"
                    >
                      {showPassword ? (
                        <EyeOff aria-hidden="true" className="size-[18px]" />
                      ) : (
                        <Eye aria-hidden="true" className="size-[18px]" />
                      )}
                    </button>
                  </div>
                </div>

                {error ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium leading-5 text-rose-900 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-100"
                  >
                    {error}
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={busy}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {busy ? (
                    <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                  ) : null}
                  {busy
                    ? isSignup
                      ? t("auth.creatingAccount")
                      : t("auth.signingIn")
                    : isSignup
                      ? t("auth.createAccount")
                      : t("auth.signIn")}
                </button>

                {bootstrap === "setup" ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setMode(isSignup ? "signin" : "signup")
                      setError(null)
                    }}
                    className="w-full text-center text-xs font-semibold text-emerald-700 underline-offset-4 transition-colors hover:underline dark:text-emerald-300"
                  >
                    {isSignup ? t("auth.showSignIn") : t("auth.showSignUp")}
                  </button>
                ) : null}
              </form>
            )}

            <p className="mt-6 flex items-start gap-2 text-[11px] leading-4 text-[#8492a7] md:hidden dark:text-[#92a0b6]">
              <ShieldCheck aria-hidden="true" className="mt-px size-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
              {t("auth.localNote")}
            </p>
          </section>
        </div>
      </main>
    </div>
  )
}
