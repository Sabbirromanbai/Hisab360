"use client"

import { CircleUserRound } from "lucide-react"
import { useLanguage } from "@/components/language-provider"

export default function ProfileIconButton() {
  const { t } = useLanguage()

  return (
    <button
      type="button"
      aria-label={t("common.profile")}
      className="flex size-10 items-center justify-center rounded-full border border-[#e8ede9] bg-[#f8faf8] text-[#617168] transition-colors hover:bg-[#eef4ef] dark:border-white/10 dark:bg-white/[0.05] dark:text-[#c2cdc5] dark:hover:bg-white/10"
    >
      <CircleUserRound
        aria-hidden="true"
        className="size-[19px]"
        strokeWidth={1.8}
      />
    </button>
  )
}
