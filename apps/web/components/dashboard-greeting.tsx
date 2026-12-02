"use client"

import { useEffect, useState } from "react"
import { MoonStar, Sunrise, Sun } from "lucide-react"
import { useLanguage } from "@/components/language-provider"
import type { TranslationKey } from "@/lib/i18n/messages"
import { loadDisplayName } from "@/lib/settings/display-name"

type GreetingPeriod = "morning" | "afternoon" | "evening"

const bangladeshTime = new Intl.DateTimeFormat("en", {
  hour: "numeric",
  hourCycle: "h23",
  timeZone: "Asia/Dhaka",
})

const greetingKeys: Record<GreetingPeriod, TranslationKey> = {
  morning: "greeting.morning",
  afternoon: "greeting.afternoon",
  evening: "greeting.evening",
}

function getGreetingPeriod(date: Date): GreetingPeriod {
  const hour = Number(
    bangladeshTime
      .formatToParts(date)
      .find((part) => part.type === "hour")?.value,
  )

  if (hour >= 5 && hour < 12) {
    return "morning"
  }

  if (hour >= 12 && hour < 17) {
    return "afternoon"
  }

  return "evening"
}

export default function DashboardGreeting() {
  const { t } = useLanguage()
  const [period, setPeriod] = useState<GreetingPeriod>("morning")
  const [displayName, setDisplayName] = useState("")

  useEffect(() => {
    setDisplayName(loadDisplayName(window.localStorage))
  }, [])

  useEffect(() => {
    function updateGreeting() {
      setPeriod(getGreetingPeriod(new Date()))
    }

    updateGreeting()

    const intervalId = window.setInterval(updateGreeting, 60_000)
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        updateGreeting()
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      window.clearInterval(intervalId)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [])

  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className="dashboard-greeting-icon flex size-9 shrink-0 items-center justify-center rounded-full border border-amber-200/70 bg-amber-50 text-amber-600 dark:border-amber-300/15 dark:bg-amber-300/10 dark:text-amber-200"
      >
        {period === "morning" ? (
          <Sunrise className="size-[18px]" />
        ) : period === "afternoon" ? (
          <Sun className="size-[18px]" />
        ) : (
          <MoonStar className="size-[18px]" />
        )}
      </span>
      <span className="dashboard-greeting-gradient">
        {t(greetingKeys[period])}
        {displayName ? `, ${displayName}` : ""}
      </span>
    </span>
  )
}
