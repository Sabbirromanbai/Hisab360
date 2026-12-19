"use client"

import Link from "next/link"
import {
  BookOpenText,
  ChartNoAxesCombined,
  House,
  Settings2,
  UsersRound,
  type LucideIcon,
} from "lucide-react"
import { useLanguage } from "@/components/language-provider"
import type { TranslationKey } from "@/lib/i18n/messages"

const navigationItems: {
  label: TranslationKey
  icon: LucideIcon
  href: string | null
}[] = [
  { label: "navigation.home", icon: House, href: "/" },
  { label: "navigation.shamiti", icon: UsersRound, href: "/shamiti" },
  { label: "navigation.trading", icon: ChartNoAxesCombined, href: "/trading" },
  { label: "navigation.ledger", icon: BookOpenText, href: "/ledger" },
  { label: "navigation.settings", icon: Settings2, href: "/settings" },
]

export default function PrimaryNavigation({
  active,
  mobile = false,
}: {
  active: "Home" | "Shamiti" | "Trading" | "Ledger" | "Settings"
  mobile?: boolean
}) {
  const { t } = useLanguage()

  return (
    <nav aria-label={t("navigation.primary")}>
      <ul
        className={
          mobile
            ? "flex items-stretch justify-around"
            : "flex flex-col gap-1"
        }
      >
        {navigationItems.map(({ label, icon: Icon, href }) => {
          const isActive =
            (label === "navigation.home" && active === "Home") ||
            (label === "navigation.shamiti" && active === "Shamiti") ||
            (label === "navigation.trading" && active === "Trading") ||
            (label === "navigation.ledger" && active === "Ledger") ||
            (label === "navigation.settings" && active === "Settings")
          const className = mobile
            ? `relative flex min-h-16 w-full min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-0.5 text-xs leading-tight font-bold transition-colors focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none ${
                isActive
                  ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200"
                  : "text-[#77869c] hover:bg-slate-100 hover:text-[#344761] dark:text-[#9aa8be] dark:hover:bg-white/[0.05] dark:hover:text-white"
              }`
            : `flex min-h-12 items-center gap-3 rounded-xl px-3 text-[13px] font-semibold transition-colors ${
                isActive
                  ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80 dark:bg-emerald-400/10 dark:text-emerald-200 dark:ring-emerald-300/15"
                  : "text-[#718098] hover:bg-slate-100 hover:text-[#233852] dark:text-[#9aa8be] dark:hover:bg-white/[0.05] dark:hover:text-white"
              }`

          return (
            <li key={label} className={mobile ? "min-w-0 flex-1" : undefined}>
              {href ? (
                <Link
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  className={className}
                >
                  {mobile && isActive ? (
                    <span aria-hidden="true" className="absolute top-1 h-1 w-8 rounded-full bg-emerald-500" />
                  ) : null}
                  <Icon
                    aria-hidden="true"
                    className="size-6 shrink-0"
                    strokeWidth={1.8}
                  />
                  <span className="max-w-full truncate">{t(label)}</span>
                </Link>
              ) : (
                <button type="button" className={className}>
                  <Icon
                    aria-hidden="true"
                    className="size-6 shrink-0"
                    strokeWidth={1.8}
                  />
                  <span className="max-w-full truncate">{t(label)}</span>
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
