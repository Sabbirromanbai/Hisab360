"use client"

import { useEffect, useState } from "react"
import { useLanguage } from "@/components/language-provider"
import type { TranslationKey } from "@/lib/i18n/messages"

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
    <>
      {t(greetingKeys[period])}, Rana Bai
    </>
  )
}
