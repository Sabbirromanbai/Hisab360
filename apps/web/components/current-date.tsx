"use client"

import { useEffect, useState } from "react"
import { useLanguage } from "@/components/language-provider"

export default function CurrentDate({ compact = false }: { compact?: boolean }) {
  const { locale, t } = useLanguage()
  const [currentDate, setCurrentDate] = useState<Date | null>(null)

  useEffect(() => {
    setCurrentDate(new Date())
  }, [])

  const formattedDate = currentDate
    ? new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-BD", {
        day: "numeric",
        month: compact ? "short" : "long",
        timeZone: "Asia/Dhaka",
        weekday: compact ? "short" : "long",
        ...(compact ? {} : { year: "numeric" }),
      }).format(currentDate)
    : t("common.today")

  return <time className={compact ? "whitespace-nowrap" : undefined}>{formattedDate}</time>
}
