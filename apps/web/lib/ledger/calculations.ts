import { formatMoney } from "@/lib/trading/money"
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
  // Use the same currency formatter as the rest of the app so whole-taka
  // amounts show as "৳ 0" / "৳ 1,500" (not "৳ 0.0") and poisha only when needed.
  return formatMoney(amountMinor, locale)
}
