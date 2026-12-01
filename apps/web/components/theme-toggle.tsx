"use client"

import { useEffect, useState } from "react"
import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { useLanguage } from "@/components/language-provider"
import { useToast } from "@/components/toast-provider"

export default function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const { t } = useLanguage()
  const toast = useToast()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const isDark = mounted && resolvedTheme === "dark"

  return (
    <button
      type="button"
      aria-label={mounted ? t(isDark ? "theme.switchToLight" : "theme.switchToDark") : t("theme.toggleColor")}
      onClick={() => {
        setTheme(isDark ? "light" : "dark")
        toast.success(t("toast.settingsSaved"))
      }}
      className="flex size-10 items-center justify-center rounded-full border border-[#e8ede9] bg-white text-[#617168] transition-colors hover:bg-[#f4f7f4] dark:border-white/10 dark:bg-white/[0.05] dark:text-[#c2cdc5] dark:hover:bg-white/10"
    >
      {isDark ? (
        <Sun aria-hidden="true" className="size-[18px]" strokeWidth={1.8} />
      ) : (
        <Moon aria-hidden="true" className="size-[18px]" strokeWidth={1.8} />
      )}
    </button>
  )
}
