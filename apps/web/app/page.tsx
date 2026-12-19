"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Cpu,
  Landmark,
  LoaderCircle,
  Package,
  ReceiptText,
  UsersRound,
  Wallet,
  Wifi,
  type LucideIcon,
} from "lucide-react"
import CurrentDate from "@/components/current-date"
import DashboardGreeting from "@/components/dashboard-greeting"
import LanguageSwitcher from "@/components/language-switcher"
import PrimaryNavigation from "@/components/primary-navigation"
import ProfileIconButton from "@/components/profile-icon-button"
import ThemeToggle from "@/components/theme-toggle"
import { useLanguage } from "@/components/language-provider"
import {
  formatOverviewMoney,
  loadOverviewData,
  OVERVIEW_STORAGE_KEYS,
  type OverviewActivity,
  type OverviewData,
} from "@/lib/dashboard/overview"
import { initialShamitiData } from "@/lib/shamiti/source-2026"
import { ledgerNetState } from "@/lib/ledger/calculations"
import { SyncStatusLine } from "@/components/sync-provider"
import { monthMessageKeys, type TranslationKey } from "@/lib/i18n/messages"

const emptyOverview: OverviewData = {
  ledgerBalance: 0,
  ledgerMoneyIn: 0,
  ledgerMoneyOut: 0,
  ledgerCount: 0,
  shamitiCollection: 0,
  shamitiFine: 0,
  shamitiAcc: 0,
  shamitiRecords: 0,
  shamitiMonthly: Array(12).fill(0),
  tradingSales: 0,
  tradingPurchases: 0,
  tradingExpenses: 0,
  tradingPaymentsIn: 0,
  tradingPaymentsOut: 0,
  tradingActiveProducts: 0,
  tradingCount: 0,
  activities: [],
  statuses: { shamiti: "loaded", trading: "empty", ledger: "empty" },
  errors: {},
}

function Brand() {
  const { t } = useLanguage()
  return (
    <div className="flex items-center gap-3">
      <div className="flex size-10 items-center justify-center rounded-[15px] bg-emerald-600 text-white shadow-sm shadow-emerald-900/15">
        <Wallet aria-hidden="true" className="size-5" />
      </div>
      <div>
        <p className="text-[16px] leading-5 font-bold tracking-[-0.04em] text-[#172338] dark:text-white">
          HISAB<span className="text-emerald-600 dark:text-emerald-300">360</span>
        </p>
        <p className="mt-0.5 text-[9px] font-semibold tracking-[0.15em] text-[#8290a4] uppercase dark:text-[#92a0b6]">
          {t("dashboard.brand.tagline")}
        </p>
      </div>
    </div>
  )
}

function Sidebar() {
  const { t } = useLanguage()
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[#e0e7f1] bg-[#f7f9fd] px-5 py-7 dark:border-[#28364d] dark:bg-[#101a2b] xl:flex">
      <Brand />
      <p className="mb-3 mt-10 px-3 text-[10px] font-semibold tracking-[0.14em] text-[#8b98ac] uppercase dark:text-[#8593aa]">
        {t("common.workspace")}
      </p>
      <PrimaryNavigation active="Home" />
      <div className="mt-auto rounded-2xl border border-emerald-200/70 bg-emerald-50/70 p-4 dark:border-emerald-400/15 dark:bg-emerald-400/[0.06]">
        <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200">
          <span className="size-2 rounded-full bg-emerald-500" />
          <span className="text-xs font-semibold">{t("dashboard.liveWorkspace")}</span>
        </div>
        <p className="mt-2 text-xs leading-5 text-[#718098] dark:text-[#a7b3c8]">
          {t("dashboard.liveWorkspaceDescription")}
        </p>
        <SyncStatusLine className="mt-3 text-[#51627a] dark:text-[#bdc8d8]" />
      </div>
    </aside>
  )
}

function BalanceCard({ balance, locale }: { balance: number; locale: "en" | "bn" }) {
  const { t } = useLanguage()
  const negative = balance < 0
  const display = `${negative ? "−" : ""}${formatOverviewMoney(Math.abs(balance), locale)}`

  return (
    <section
      aria-labelledby="balance-heading"
      className="relative min-h-[250px] overflow-hidden rounded-[27px] border border-[#2f496e] bg-[linear-gradient(135deg,#172e55_0%,#1d3f70_48%,#5540a3_100%)] p-5 text-white shadow-[0_22px_48px_-30px_rgba(20,52,104,0.95)] sm:p-7 lg:col-span-7"
    >
      <div aria-hidden="true" className="absolute -right-20 -top-24 size-72 rounded-full bg-violet-300/10 blur-2xl" />
      <div aria-hidden="true" className="absolute bottom-[-90px] left-[35%] size-64 rounded-full bg-sky-300/10 blur-2xl" />
      <div className="relative z-10 flex h-full flex-col justify-between gap-8">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold tracking-[0.16em] text-sky-100/70 uppercase">
              HISAB360
            </p>
            <h2 id="balance-heading" className="mt-2 text-sm font-semibold text-white">
              {t("dashboard.totalBalance")}
            </h2>
          </div>
          <Wifi aria-hidden="true" className="size-6 rotate-90 text-white/65" strokeWidth={1.5} />
        </div>

        <div>
          <div className="mb-5 flex items-center gap-3">
            <span className="grid size-10 grid-cols-2 gap-[2px] rounded-[9px] border border-amber-200/60 bg-[linear-gradient(135deg,#f8d79a,#b9873d)] p-1.5 shadow-inner">
              <span className="rounded-sm border border-amber-900/20 bg-amber-100/50" />
              <span className="rounded-sm border border-amber-900/20 bg-amber-100/50" />
              <span className="rounded-sm border border-amber-900/20 bg-amber-100/50" />
              <span className="rounded-sm border border-amber-900/20 bg-amber-100/50" />
            </span>
            <Cpu aria-hidden="true" className="size-5 text-white/45" />
          </div>
          <p className="break-words text-[32px] leading-none font-bold tracking-[-0.05em] tabular-nums sm:text-[38px] xl:text-[42px]">
            {display}
          </p>
          <p className="mt-3 text-sm font-bold text-sky-50">
            {ledgerNetState(balance) === "payable"
              ? t("ledger.payable")
              : ledgerNetState(balance) === "receivable"
                ? t("ledger.receivable")
                : t("ledger.settled")}
          </p>
          <p className="mt-1 text-[11px] font-medium text-sky-100/70">
            {t("dashboard.ledgerBalanceLabel")}
          </p>
        </div>

        <div className="flex items-end justify-between gap-3 border-t border-white/10 pt-4">
          <span className="text-[10px] font-bold tracking-[0.12em] text-white/65">BL LEDGER</span>
          <span className="text-[11px] font-semibold text-white/80">{t("dashboard.applicationBalance")}</span>
        </div>
      </div>
    </section>
  )
}

function MetricCard({
  icon: Icon,
  label,
  value,
  caption,
  tone,
}: {
  icon: LucideIcon
  label: string
  value: string
  caption: string
  tone: "emerald" | "violet" | "amber" | "sky"
}) {
  const styles = {
    emerald: "border-emerald-200/80 bg-emerald-50/80 dark:border-emerald-400/20 dark:bg-[#112a2c]",
    violet: "border-violet-200/80 bg-violet-50/80 dark:border-violet-400/20 dark:bg-[#211d36]",
    amber: "border-amber-200/80 bg-amber-50/80 dark:border-amber-400/20 dark:bg-[#2b241a]",
    sky: "border-sky-200/80 bg-sky-50/80 dark:border-sky-400/20 dark:bg-[#172942]",
  }[tone]
  const iconStyles = {
    emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
    violet: "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
    amber: "bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
    sky: "bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",
  }[tone]

  return (
    <article className={`min-w-0 rounded-[24px] border p-5 shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] ${styles}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#718098] dark:text-[#afbdd1]">{label}</p>
          <p className="mt-3 break-words text-[22px] leading-none font-bold tracking-[-0.04em] text-[#172338] dark:text-white sm:text-[26px]">
            {value}
          </p>
        </div>
        <div className={`flex size-10 shrink-0 items-center justify-center rounded-[14px] ${iconStyles}`}>
          <Icon aria-hidden="true" className="size-[18px]" />
        </div>
      </div>
      <p className="mt-3 text-[11px] leading-4 text-[#718098] dark:text-[#a7b3c8]">{caption}</p>
    </article>
  )
}

function MonthlyShamitiChart({ values }: { values: number[] }) {
  const { t, locale } = useLanguage()
  const max = Math.max(1, ...values)
  const hasData = values.some((value) => value > 0)
  const total = values.reduce((sum, value) => sum + value, 0)
  const bestIndex = values.indexOf(Math.max(...values))

  return (
    <section className="overflow-hidden rounded-[24px] border border-[#e1e8f2] bg-white shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] dark:border-[#28364d] dark:bg-[#141f32] lg:col-span-12">
      <div className="px-5 py-5 sm:px-6">
        <h2 className="text-lg font-bold text-[#1b2a40] dark:text-[#f1f5ff]">
          {t("dashboard.monthlyShamiti")}
        </h2>
        <p className="mt-1 text-sm text-[#718098] dark:text-[#a7b3c8]">
          {t("dashboard.monthlyShamitiDescription")}
        </p>
        {hasData ? (
          <>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="min-w-0 rounded-2xl bg-emerald-50 p-3.5 dark:bg-emerald-400/10">
                <p className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                  {t("dashboard.monthlyTotal")}
                </p>
                <p className="mt-1 text-xl font-bold break-words text-emerald-900 tabular-nums dark:text-emerald-100">
                  {formatOverviewMoney(total, locale)}
                </p>
              </div>
              <div className="min-w-0 rounded-2xl bg-slate-50 p-3.5 dark:bg-white/[0.04]">
                <p className="text-xs font-bold text-[#5d6e87] dark:text-[#b5c1d4]">
                  {t("dashboard.bestMonth")}
                </p>
                <p className="mt-1 text-xl font-bold break-words text-[#1b2a40] dark:text-white">
                  {t(monthMessageKeys[bestIndex] ?? "common.month.january")}
                </p>
                <p className="text-sm font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                  {formatOverviewMoney(values[bestIndex] ?? 0, locale)}
                </p>
              </div>
            </div>
            <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-[#42536c] dark:text-[#d4deed]">
              <span aria-hidden="true" className="h-3.5 w-8 shrink-0 rounded bg-[linear-gradient(90deg,#34d399,#15836a)]" />
              {t("dashboard.barLegend")}
            </p>
          </>
        ) : null}
      </div>

      {hasData ? (
        <ul className="grid gap-x-8 gap-y-3 px-5 pb-6 sm:grid-cols-2 sm:px-6">
          {values.map((value, index) => (
            <li key={monthMessageKeys[index]} className="min-w-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-base font-bold text-[#263750] dark:text-[#e6eefc]">
                  {t(monthMessageKeys[index] ?? "common.month.january")}
                </span>
                <span className="text-base font-bold whitespace-nowrap text-emerald-800 tabular-nums dark:text-emerald-200">
                  {formatOverviewMoney(value, locale)}
                </span>
              </div>
              <div
                className="mt-1.5 h-4 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]"
                role="img"
                aria-label={`${t(monthMessageKeys[index] ?? "common.month.january")}: ${formatOverviewMoney(value, locale)}`}
              >
                <div
                  className="h-full rounded-full bg-[linear-gradient(90deg,#34d399,#15836a)] transition-[width]"
                  style={{ width: `${value > 0 ? Math.max(4, Math.round((value / max) * 100)) : 0}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mx-5 mb-5 flex min-h-36 flex-col items-center justify-center rounded-2xl border border-dashed border-[#dfe6f0] text-center dark:border-[#293850]">
          <CalendarDays aria-hidden="true" className="size-6 text-[#94a3b8]" />
          <p className="mt-2 text-xs font-semibold text-[#718098] dark:text-[#a7b3c8]">
            {t("dashboard.noMonthlyData")}
          </p>
        </div>
      )}
    </section>
  )
}

function activityLabel(activity: OverviewActivity, t: (key: TranslationKey) => string) {
  const modules: Record<OverviewActivity["module"], TranslationKey> = {
    shamiti: "navigation.shamiti",
    trading: "navigation.trading",
    ledger: "navigation.ledger",
  }
  return t(modules[activity.module])
}

function activityKindLabel(activity: OverviewActivity, t: (key: TranslationKey) => string) {
  if (activity.module === "shamiti") {
    const keys: Record<string, TranslationKey> = {
      installment: "shamiti.kind.installment",
      acc: "shamiti.kind.acc",
      fine: "shamiti.kind.fine",
      "bank-deposit": "shamiti.kind.bankDeposit",
      "cash-deposit": "shamiti.kind.cashDeposit",
      "cheque-withdrawal": "shamiti.kind.chequeWithdrawal",
    }
    return t(keys[activity.detail] ?? "shamiti.kind.installment")
  }
  return activity.detail || t("dashboard.savedActivity")
}

function RecentActivities({ activities }: { activities: OverviewActivity[] }) {
  const { t, locale } = useLanguage()
  return (
    <section className="overflow-hidden rounded-[24px] border border-[#e1e8f2] bg-white shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] dark:border-[#28364d] dark:bg-[#141f32] lg:col-span-12">
      <div className="flex items-center justify-between gap-4 px-5 py-5 sm:px-6">
        <div>
          <h2 className="text-[15px] font-semibold text-[#1b2a40] dark:text-[#f1f5ff]">
            {t("dashboard.recentTransactions")}
          </h2>
          <p className="mt-1 text-xs text-[#718098] dark:text-[#a7b3c8]">
            {t("dashboard.recentSavedEntries")}
          </p>
        </div>
      </div>

      {activities.length === 0 ? (
        <div className="mx-5 mb-5 flex min-h-44 flex-col items-center justify-center rounded-2xl border border-dashed border-[#dfe6f0] text-center dark:border-[#293850]">
          <ReceiptText aria-hidden="true" className="size-7 text-[#94a3b8]" />
          <p className="mt-3 text-sm font-semibold text-[#51627a] dark:text-[#bdc8d8]">
            {t("dashboard.noActivities")}
          </p>
          <p className="mt-1 max-w-sm text-xs leading-5 text-[#8492a7] dark:text-[#92a0b6]">
            {t("dashboard.noActivitiesDescription")}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#edf1f6] dark:divide-[#293850]/70">
          {activities.map((activity) => {
            const isIn = activity.direction === "in"
            return (
              <li key={activity.id} className="flex items-center gap-3 px-5 py-4 sm:px-6">
                <div className={`flex size-10 shrink-0 items-center justify-center rounded-[14px] ${isIn ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300" : activity.direction === "out" ? "bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300" : "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300"}`}>
                  {activity.module === "shamiti" ? <UsersRound className="size-[18px]" /> : activity.module === "trading" ? <Package className="size-[18px]" /> : <Landmark className="size-[18px]" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-[#203049] dark:text-[#edf3ff]">
                    {activity.title}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-[#718098] dark:text-[#a7b3c8]">
                    {activityLabel(activity, t)} · {activityKindLabel(activity, t)}
                  </p>
                </div>
                <p className={`shrink-0 text-right text-[13px] font-bold tabular-nums ${isIn ? "text-emerald-700 dark:text-emerald-300" : activity.direction === "out" ? "text-rose-700 dark:text-rose-300" : "text-[#203049] dark:text-[#edf3ff]"}`}>
                  {activity.direction === "in" ? "+" : activity.direction === "out" ? "−" : ""}{formatOverviewMoney(activity.amount, locale)}
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export default function Page() {
  const { t, locale } = useLanguage()
  const [data, setData] = useState<OverviewData>(emptyOverview)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    function refresh() {
      setData(loadOverviewData(window.localStorage, initialShamitiData))
      setLoaded(true)
    }
    refresh()

    function handleStorage(event: StorageEvent) {
      if (event.key === null || OVERVIEW_STORAGE_KEYS.includes(event.key as (typeof OVERVIEW_STORAGE_KEYS)[number])) {
        refresh()
      }
    }
    window.addEventListener("storage", handleStorage)
    return () => window.removeEventListener("storage", handleStorage)
  }, [])

  const errors = useMemo(
    () => Object.entries(data.errors).filter(([, message]) => Boolean(message)),
    [data.errors],
  )

  const actions: { href: string; label: string; detail: string; icon: LucideIcon; tone: string }[] = [
    { href: "/shamiti", label: t("navigation.shamiti"), detail: t("dashboard.openShamiti"), icon: UsersRound, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300" },
    { href: "/trading", label: t("navigation.trading"), detail: t("dashboard.openTrading"), icon: Package, tone: "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300" },
    { href: "/ledger", label: t("navigation.ledger"), detail: t("dashboard.openLedger"), icon: Landmark, tone: "bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300" },
  ]

  return (
    <div className="min-h-svh bg-[#f1f5fb] text-[#172338] dark:bg-[#0b1321] dark:text-[#edf3ff] xl:pl-64">
      <Sidebar />
      <main className="min-h-svh pb-32 xl:pb-12">
        <div className="mx-auto w-full max-w-[1320px] px-4 pb-8 pt-4 sm:px-7 sm:pt-6 lg:px-10 lg:pt-8">
          <header className="mb-6 flex items-center justify-between gap-3">
            <div className="xl:hidden"><Brand /></div>
            <div className="hidden xl:block">
              <p className="text-[10px] font-bold tracking-[0.14em] text-[#8492a7] uppercase dark:text-[#8f9db3]">{t("dashboard.overview")}</p>
              <h1 className="mt-1 text-xl font-bold tracking-[-0.035em] text-[#1b2a40] dark:text-white">HISAB360</h1>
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

          <section className="mb-5">
            <p className="mb-1.5 text-xs font-medium text-[#718098] dark:text-[#a7b3c8]">{t("dashboard.overview")}</p>
            <h1 className="text-[25px] leading-tight font-bold tracking-[-0.045em] text-[#1b2a40] dark:text-white sm:text-[30px]">
              <DashboardGreeting />
            </h1>
            <p className="mt-2 text-[13px] text-[#718098] dark:text-[#a7b3c8]">{t("dashboard.summary")}</p>
            <SyncStatusLine className="mt-3 text-[#51627a] dark:text-[#bdc8d8]" />
          </section>

          {!loaded ? (
            <div role="status" aria-busy="true" aria-label={t("dashboard.loading")}>
              <p className="mb-4 flex items-center gap-3 text-base font-semibold text-[#51627a] dark:text-[#bdc8d8]">
                <LoaderCircle aria-hidden="true" className="size-6 animate-spin" />
                {t("dashboard.loading")}
              </p>
              <div aria-hidden="true" className="grid animate-pulse gap-4 sm:gap-5 lg:grid-cols-12">
                <div className="min-h-[250px] rounded-[27px] bg-slate-200/80 dark:bg-white/[0.07] lg:col-span-7" />
                <div className="min-h-[250px] rounded-[24px] bg-slate-200/80 dark:bg-white/[0.07] lg:col-span-5" />
                <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:col-span-12 xl:grid-cols-4">
                  {[0, 1, 2, 3].map((item) => (
                    <div key={item} className="min-h-[128px] rounded-[24px] bg-slate-200/80 dark:bg-white/[0.07]" />
                  ))}
                </div>
                <div className="min-h-[220px] rounded-[24px] bg-slate-200/80 dark:bg-white/[0.07] lg:col-span-12" />
              </div>
            </div>
          ) : (
            <>
          {errors.length > 0 ? (
            <div role="alert" className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-100">
              {t("dashboard.storageWarning")}
            </div>
          ) : null}

          <div className="grid gap-4 sm:gap-5 lg:grid-cols-12">
            <BalanceCard balance={data.ledgerBalance} locale={locale} />

            <section className="rounded-[24px] border border-[#e1e8f2] bg-white p-5 shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] dark:border-[#28364d] dark:bg-[#141f32] sm:p-6 lg:col-span-5">
              <h2 className="text-[15px] font-semibold text-[#1b2a40] dark:text-[#f1f5ff]">{t("dashboard.quickActions")}</h2>
              <p className="mt-1 text-xs text-[#718098] dark:text-[#a7b3c8]">{t("dashboard.openModuleDescription")}</p>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
                {actions.map(({ href, label, detail, icon: Icon, tone }) => (
                  <Link key={href} href={href} className="flex min-h-16 items-center gap-3 rounded-xl border border-[#dce4ef] bg-white px-3 transition-colors hover:border-emerald-300 hover:bg-emerald-50/50 dark:border-[#33425b] dark:bg-[#101a2b] dark:hover:border-emerald-400/30">
                    <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon className="size-[18px]" /></span>
                    <span className="min-w-0">
                      <span className="block truncate text-base font-bold text-[#203049] dark:text-[#edf3ff]">{label}</span>
                      <span className="mt-0.5 block truncate text-xs text-[#718098] dark:text-[#a7b3c8]">{detail}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>

            <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:col-span-12 xl:grid-cols-4">
              <MetricCard
                icon={UsersRound}
                label={t("dashboard.shamitiCollection")}
                value={formatOverviewMoney(data.shamitiCollection, locale)}
                caption={`${data.shamitiRecords} ${t("dashboard.shareRecords")}`}
                tone="emerald"
              />
              <MetricCard
                icon={ArrowDownLeft}
                label={t("dashboard.tradingSales")}
                value={formatOverviewMoney(data.tradingSales, locale)}
                caption={t("dashboard.recordedTradingSales")}
                tone="violet"
              />
              <MetricCard
                icon={ArrowUpRight}
                label={t("dashboard.tradingPurchases")}
                value={formatOverviewMoney(data.tradingPurchases, locale)}
                caption={t("dashboard.recordedTradingPurchases")}
                tone="amber"
              />
              <MetricCard
                icon={Landmark}
                label={t("dashboard.ledgerNet")}
                value={formatOverviewMoney(data.ledgerBalance, locale)}
                caption={`${ledgerNetState(data.ledgerBalance) === "payable" ? t("ledger.payable") : ledgerNetState(data.ledgerBalance) === "receivable" ? t("ledger.receivable") : t("ledger.settled")} · ${data.ledgerCount} ${t("dashboard.ledgerEntries")}`}
                tone="sky"
              />
            </div>

            <MonthlyShamitiChart values={data.shamitiMonthly} />
            <RecentActivities activities={data.activities} />
          </div>
            </>
          )}
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#dfe6f0] bg-[#f7f9fd]/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-22px_rgba(15,35,67,0.6)] backdrop-blur dark:border-[#28364d] dark:bg-[#101a2b]/95 xl:hidden">
        <PrimaryNavigation active="Home" mobile />
      </div>
    </div>
  )
}
