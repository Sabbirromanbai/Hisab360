import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpenText,
  CalendarDays,
  CircleUserRound,
  CreditCard,
  Plus,
  Settings2,
  ShoppingBag,
  Wallet,
  type LucideIcon,
} from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import CurrentDate from "@/components/current-date"
import DashboardGreeting from "@/components/dashboard-greeting"
import PrimaryNavigation from "@/components/primary-navigation"
import ThemeToggle from "@/components/theme-toggle"

const transactions = [
  {
    name: "Rafiq Hasan",
    detail: "Received · Today",
    amount: "+৳ 18,000",
    kind: "received",
    icon: ArrowDownLeft,
    initials: "RH",
  },
  {
    name: "Maya Boutique",
    detail: "Shopping · Today",
    amount: "−৳ 2,450",
    kind: "payment",
    icon: ShoppingBag,
    initials: "MB",
  },
  {
    name: "Office rent",
    detail: "Housing · 30 Nov",
    amount: "−৳ 12,000",
    kind: "payment",
    icon: CreditCard,
    initials: "OR",
  },
  {
    name: "Nusrat Jahan",
    detail: "Received · 29 Nov",
    amount: "+৳ 5,500",
    kind: "received",
    icon: ArrowDownLeft,
    initials: "NJ",
  },
  {
    name: "Corner Grocers",
    detail: "Groceries · 28 Nov",
    amount: "−৳ 1,280",
    kind: "payment",
    icon: ShoppingBag,
    initials: "CG",
  },
]

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <div className="flex size-10 items-center justify-center rounded-[14px] bg-[#155d43] text-white shadow-sm">
        <Wallet aria-hidden="true" className="size-5" strokeWidth={2.2} />
      </div>
      <div>
        <p className="text-[17px] leading-5 font-bold tracking-[-0.04em] text-[#15251c] dark:text-white">
          HISAB<span className="text-[#20865d]">360</span>
        </p>
        <p className="mt-0.5 text-[10px] font-medium tracking-[0.16em] text-[#7c8b81] uppercase">
          Your money, in balance
        </p>
      </div>
    </div>
  )
}

function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-svh flex-col border-r border-[#e8ede9] bg-white px-5 py-7 dark:border-white/10 dark:bg-[#151d18] lg:flex">
      <Brand />
      <p className="mb-3 mt-11 px-3 text-[10px] font-semibold tracking-[0.16em] text-[#9aa59e] uppercase">
        Workspace
      </p>
      <PrimaryNavigation active="Home" />
      <div className="mt-auto rounded-2xl border border-[#e8ede9] bg-[#f7faf7] p-4 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="flex items-center gap-2 text-[#176442] dark:text-[#8de0b0]">
          <span className="size-2 rounded-full bg-[#39a56f]" />
          <span className="text-xs font-semibold">Demo workspace</span>
        </div>
        <p className="mt-2 text-xs leading-5 text-[#7c8b81] dark:text-[#a0aca4]">
          Sample figures only. Your actual accounts are not connected.
        </p>
      </div>
    </aside>
  )
}

function BalanceCard() {
  return (
    <section
      aria-labelledby="balance-heading"
      className="relative min-h-[250px] overflow-hidden rounded-[26px] bg-[#123e2e] p-6 text-white shadow-[0_18px_42px_-26px_rgba(13,61,42,0.7)] sm:p-8 lg:col-span-7"
    >
      <div
        aria-hidden="true"
        className="absolute -right-16 -top-32 size-80 rounded-full border border-white/[0.08]"
      />
      <div
        aria-hidden="true"
        className="absolute -right-4 -top-20 size-56 rounded-full border border-white/[0.08]"
      />
      <div className="relative z-10 flex h-full flex-col justify-between gap-10">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-white/75">
            <Wallet aria-hidden="true" className="size-4" />
            <h2 id="balance-heading" className="font-medium">
              Total balance
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-2.5 py-1 text-[10px] font-semibold tracking-[0.08em] text-[#b8f0cd] uppercase">
            <span className="size-1.5 rounded-full bg-[#7fe0a8]" />
            Demo data
          </span>
        </div>

        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="whitespace-nowrap text-[32px] leading-none font-semibold tracking-[-0.055em] sm:text-[38px] xl:text-[42px]">
              ৳ 248,500
            </p>
            <p className="mt-3 text-xs text-white/60">
              Illustrative balance <span className="px-1">·</span> BDT
            </p>
          </div>
          <svg
            aria-hidden="true"
            viewBox="0 0 160 60"
            className="hidden h-16 w-36 shrink-0 text-[#9be6b7] xl:block"
            fill="none"
          >
            <path
              d="M2 45.5C13 42 17 26 28 29s12 16 24 11 15-23 27-19 13 14 25 8 16-17 26-11 13 11 28 1"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.5"
            />
            <path
              d="M2 58h156"
              stroke="currentColor"
              strokeDasharray="3 5"
              strokeOpacity=".25"
            />
          </svg>
        </div>
      </div>
    </section>
  )
}

function MetricCard({
  icon: Icon,
  label,
  amount,
  caption,
  tone,
}: {
  icon: LucideIcon
  label: string
  amount: string
  caption: string
  tone: "green" | "amber"
}) {
  const toneClasses =
    tone === "green"
      ? "bg-[#eaf5ee] text-[#21794f] dark:bg-[#20392b] dark:text-[#8de0b0]"
      : "bg-[#fff4e5] text-[#b87920] dark:bg-[#3b3020] dark:text-[#f2c77f]"

  return (
    <article className="rounded-[22px] border border-[#e8ede9] bg-white p-5 dark:border-white/10 dark:bg-[#151d18] sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#75837a] dark:text-[#a0aca4]">
            {label}
          </p>
          <p className="mt-3 text-[23px] leading-none font-semibold tracking-[-0.04em] text-[#1a2a20] dark:text-white sm:text-[26px]">
            {amount}
          </p>
        </div>
        <div
          className={`flex size-10 shrink-0 items-center justify-center rounded-[14px] ${toneClasses}`}
        >
          <Icon aria-hidden="true" className="size-[18px]" strokeWidth={1.9} />
        </div>
      </div>
      <p className="mt-3 text-[11px] text-[#96a199] dark:text-[#8f9c93]">
        {caption}
      </p>
    </article>
  )
}

function QuickActions() {
  const actions: { label: string; detail: string; icon: LucideIcon }[] = [
    { label: "Receive", detail: "Record money in", icon: ArrowDownLeft },
    { label: "Payment", detail: "Record money out", icon: ArrowUpRight },
    { label: "Add transaction", detail: "Add a new entry", icon: Plus },
  ]

  return (
    <section
      aria-labelledby="quick-actions-heading"
      className="rounded-[22px] border border-[#e8ede9] bg-white p-5 dark:border-white/10 dark:bg-[#151d18] sm:p-6 lg:col-span-5"
    >
      <div className="mb-4">
        <h2
          id="quick-actions-heading"
          className="text-[15px] font-semibold tracking-[-0.02em]"
        >
          Quick actions
        </h2>
        <p className="mt-1 text-xs text-[#87938b] dark:text-[#9aa89f]">
          Keep your records up to date
        </p>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
        {actions.map(({ label, detail, icon: Icon }, index) => (
          <Button
            key={label}
            type="button"
            variant="outline"
            className={`h-auto min-h-[58px] justify-start gap-3 rounded-2xl border-[#edf0ed] bg-white px-3 text-left shadow-none transition-colors hover:border-[#d7e6dc] hover:bg-[#f8fbf8] dark:border-white/10 dark:bg-transparent dark:hover:border-white/20 dark:hover:bg-white/[0.04] sm:flex-col sm:items-start sm:justify-center sm:gap-2 sm:py-3 lg:min-h-[56px] lg:flex-row lg:items-center lg:gap-3 lg:py-2 ${
              index === 2 ? "sm:col-span-3 lg:col-span-1" : ""
            }`}
          >
            <span
              className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${
                index === 0
                  ? "bg-[#eaf5ee] text-[#21794f] dark:bg-[#20392b] dark:text-[#8de0b0]"
                  : index === 1
                    ? "bg-[#fff4e5] text-[#b87920] dark:bg-[#3b3020] dark:text-[#f2c77f]"
                    : "bg-[#eef0ff] text-[#6267b1] dark:bg-[#292b43] dark:text-[#b6b9ff]"
              }`}
            >
              <Icon aria-hidden="true" className="size-[18px]" strokeWidth={2} />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-[#24352a] dark:text-[#edf4ef]">
                {label}
              </span>
              <span className="mt-0.5 block text-[10px] font-normal text-[#8b978f] dark:text-[#9aa89f]">
                {detail}
              </span>
            </span>
          </Button>
        ))}
      </div>
    </section>
  )
}

function RecentTransactions() {
  return (
    <section
      aria-labelledby="transactions-heading"
      className="overflow-hidden rounded-[22px] border border-[#e8ede9] bg-white dark:border-white/10 dark:bg-[#151d18] lg:col-span-12"
    >
      <div className="flex items-center justify-between gap-4 px-5 py-5 sm:px-6">
        <div>
          <h2
            id="transactions-heading"
            className="text-[15px] font-semibold tracking-[-0.02em]"
          >
            Recent transactions
          </h2>
          <p className="mt-1 text-xs text-[#87938b] dark:text-[#9aa89f]">
            Recent entries from your demo ledger
          </p>
        </div>
        <div className="hidden items-center gap-1.5 text-xs font-medium text-[#7a887f] sm:flex dark:text-[#9aa89f]">
          <CalendarDays aria-hidden="true" className="size-4" />
          Latest
        </div>
      </div>

      <ul className="divide-y divide-[#eff2ef] dark:divide-white/[0.07]">
        {transactions.map(
          ({ name, detail, amount, kind, icon: Icon, initials }) => {
            const isReceived = kind === "received"

            return (
              <li
                key={`${name}-${detail}`}
                className="flex items-center gap-3 px-5 py-4 sm:gap-4 sm:px-6"
              >
                <div
                  aria-hidden="true"
                  className={`flex size-10 shrink-0 items-center justify-center rounded-[14px] text-[11px] font-semibold ${
                    isReceived
                      ? "bg-[#eaf5ee] text-[#21794f] dark:bg-[#20392b] dark:text-[#8de0b0]"
                      : "bg-[#f2f4f2] text-[#68776d] dark:bg-white/[0.07] dark:text-[#b0bbb3]"
                  }`}
                >
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-[#25352b] dark:text-[#edf4ef]">
                    {name}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-[11px] text-[#8b978f] dark:text-[#9aa89f]">
                    <Icon aria-hidden="true" className="size-3.5" />
                    {detail}
                  </p>
                </div>
                <p
                  className={`shrink-0 text-right text-[13px] font-semibold tabular-nums ${
                    isReceived
                      ? "text-[#21794f] dark:text-[#8de0b0]"
                      : "text-[#2b382f] dark:text-[#e5ece7]"
                  }`}
                >
                  {amount}
                </p>
              </li>
            )
          },
        )}
      </ul>
      <div className="border-t border-[#eff2ef] px-5 py-3.5 dark:border-white/[0.07] sm:px-6">
        <p className="text-[10px] text-[#97a29a] dark:text-[#89968d]">
          Illustrative demo data only · Amounts shown in BDT
        </p>
      </div>
    </section>
  )
}

export default function Page() {
  return (
    <div className="mx-auto min-h-svh max-w-[1680px] bg-[#f7f9f7] dark:bg-[#101512] lg:grid lg:grid-cols-[244px_minmax(0,1fr)]">
      <Sidebar />

      <div className="min-w-0">
        <header className="flex min-h-[76px] items-center justify-between gap-4 border-b border-[#e8ede9] bg-white/90 px-4 backdrop-blur-sm dark:border-white/10 dark:bg-[#151d18]/90 sm:px-7 lg:px-10">
          <div className="lg:hidden">
            <Brand />
          </div>
          <div className="hidden items-center gap-2 text-xs font-medium text-[#7f8c83] lg:flex dark:text-[#a0aca4]">
            <CalendarDays aria-hidden="true" className="size-4" />
            <CurrentDate />
          </div>
          <div className="ml-auto flex items-center gap-2.5">
            <div className="lg:hidden">
              <CurrentDate compact />
            </div>
            <ThemeToggle />
            <button
              type="button"
              aria-label="Profile"
              className="flex size-10 items-center justify-center rounded-full border border-[#e8ede9] bg-[#f8faf8] text-[#617168] transition-colors hover:bg-[#eef4ef] dark:border-white/10 dark:bg-white/[0.05] dark:text-[#c2cdc5] dark:hover:bg-white/10"
            >
              <CircleUserRound
                aria-hidden="true"
                className="size-[19px]"
                strokeWidth={1.8}
              />
            </button>
          </div>
        </header>

        <main
          id="home"
          className="mx-auto max-w-[1320px] px-4 pb-28 pt-6 sm:px-7 sm:pt-8 lg:px-10 lg:py-9"
        >
          <div className="mb-6 flex items-end justify-between gap-4 sm:mb-8">
            <div>
              <p className="mb-1.5 text-xs font-medium text-[#87938b] dark:text-[#9aa89f]">
                Your overview
              </p>
              <h1 className="text-[25px] leading-tight font-semibold tracking-[-0.045em] text-[#1b2b21] dark:text-white sm:text-[30px]">
                <DashboardGreeting />
              </h1>
              <p className="mt-2 text-[13px] text-[#7d8b81] dark:text-[#a0aca4]">
                A clear view of your finances, all in one place.
              </p>
            </div>
            <div className="hidden items-center gap-1.5 rounded-full border border-[#e8ede9] bg-white px-3 py-2 text-[11px] font-medium text-[#718078] sm:flex dark:border-white/10 dark:bg-[#151d18] dark:text-[#a0aca4]">
              <span className="size-1.5 rounded-full bg-[#42a977]" />
              Demo workspace
            </div>
          </div>

          <div className="grid gap-4 sm:gap-5 lg:grid-cols-12">
            <BalanceCard />
            <QuickActions />
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:col-span-12">
              <MetricCard
                icon={ArrowDownLeft}
                label="Total received"
                amount="৳ 82,450"
                caption="Sample inflows · Demo data"
                tone="green"
              />
              <MetricCard
                icon={ArrowUpRight}
                label="Total expense"
                amount="৳ 31,280"
                caption="Sample outflows · Demo data"
                tone="amber"
              />
            </div>
            <RecentTransactions />
          </div>

          <p className="mt-6 text-center text-[10px] text-[#9aa59e] dark:text-[#819087]">
            HISAB360 · A simple home for your finances
          </p>
        </main>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#e8ede9] bg-white/95 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-1.5 backdrop-blur-md dark:border-white/10 dark:bg-[#151d18]/95 lg:hidden">
        <PrimaryNavigation active="Home" mobile />
      </div>
    </div>
  )
}
