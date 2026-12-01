"use client"

import { useEffect, useState } from "react"

export default function CurrentDate({ compact = false }: { compact?: boolean }) {
  const [currentDate, setCurrentDate] = useState<Date | null>(null)

  useEffect(() => {
    setCurrentDate(new Date())
  }, [])

  const formattedDate = currentDate
    ? new Intl.DateTimeFormat("en-BD", {
        day: "numeric",
        month: compact ? "short" : "long",
        timeZone: "Asia/Dhaka",
        weekday: compact ? "short" : "long",
        ...(compact ? {} : { year: "numeric" }),
      }).format(currentDate)
    : "Today"

  return <time className={compact ? "whitespace-nowrap" : undefined}>{formattedDate}</time>
}
