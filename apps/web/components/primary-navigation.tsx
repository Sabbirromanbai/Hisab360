import Link from "next/link"
import {
  BookOpenText,
  ChartNoAxesCombined,
  House,
  Settings2,
  UsersRound,
  type LucideIcon,
} from "lucide-react"

const navigationItems: {
  label: string
  icon: LucideIcon
  href: string | null
}[] = [
  { label: "Home", icon: House, href: "/" },
  { label: "Shamiti", icon: UsersRound, href: "/shamiti" },
  { label: "Trading", icon: ChartNoAxesCombined, href: null },
  { label: "Ledger", icon: BookOpenText, href: null },
  { label: "Settings", icon: Settings2, href: null },
]

export default function PrimaryNavigation({
  active,
  mobile = false,
}: {
  active: "Home" | "Shamiti"
  mobile?: boolean
}) {
  return (
    <nav aria-label="Primary navigation">
      <ul
        className={
          mobile
            ? "flex items-stretch justify-around"
            : "flex flex-col gap-1"
        }
      >
        {navigationItems.map(({ label, icon: Icon, href }) => {
          const isActive = label === active
          const className = mobile
            ? `flex min-h-16 w-full flex-col items-center justify-center gap-1 rounded-2xl text-[10px] font-semibold transition-colors ${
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
            <li key={label} className={mobile ? "flex-1" : undefined}>
              {href ? (
                <Link
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  className={className}
                >
                  <Icon
                    aria-hidden="true"
                    className="size-5"
                    strokeWidth={1.8}
                  />
                  <span>{label}</span>
                </Link>
              ) : (
                <button type="button" className={className}>
                  <Icon
                    aria-hidden="true"
                    className="size-5"
                    strokeWidth={1.8}
                  />
                  <span>{label}</span>
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
