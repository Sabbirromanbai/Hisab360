import type { LedgerEntry } from "@/lib/ledger/types"

export function summarizeLedger(entries: LedgerEntry[]) {
  let moneyIn = 0
  let moneyOut = 0

  for (const entry of entries) {
    if (entry.direction === "in") {
      moneyIn += entry.amount
    } else {
      moneyOut += entry.amount
    }
  }

  return {
    moneyIn,
    moneyOut,
    net: moneyIn - moneyOut,
    count: entries.length,
  }
}

export function formatLedgerMoney(amountMinor: number, locale: "en" | "bn"): string {
  const amount = amountMinor / 100
  return `৳ ${new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`
}
