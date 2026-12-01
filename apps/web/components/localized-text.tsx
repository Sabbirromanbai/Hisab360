"use client"

import { useLanguage } from "@/components/language-provider"
import type {
  TranslationKey,
  TranslationValues,
} from "@/lib/i18n/messages"

export default function LocalizedText({
  id,
  values,
}: {
  id: TranslationKey
  values?: TranslationValues
}) {
  const { t } = useLanguage()
  return t(id, values)
}
