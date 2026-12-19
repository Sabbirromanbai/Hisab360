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

/** Plain meaning of the net balance, for a clear payable/receivable label. */
export type LedgerNetState = "payable" | "receivable" | "settled"

export function ledgerNetState(net: number): LedgerNetState {
  // Money out > money in => net is negative => the owner still has to pay.
  if (net < 0) return "payable"
  if (net > 0) return "receivable"
  return "settled"
}

/** Signed money: a negative balance always shows its minus sign. */
export function formatSignedLedgerMoney(
  amountMinor: number,
  locale: "en" | "bn",
): string {
  return amountMinor < 0
    ? `−${formatLedgerMoney(Math.abs(amountMinor), locale)}`
    : formatLedgerMoney(amountMinor, locale)
}

export function isValidLedgerDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const value = new Date(`${date}T00:00:00Z`)
  return !Number.isNaN(value.getTime()) && value.toISOString().slice(0, 10) === date
}

/**
 * Imported records whose real date was unknown were given a start-of-year
 * placeholder (1 January, e.g. "2026-01-01"). No code in this repo writes
 * that value — it arrived with the imported data — so any 1 January date
 * is treated as a placeholder, not a real date. The stored value itself
 * is never changed automatically; only the owner can set the real date.
 */
export function isPlaceholderLedgerDate(date: string): boolean {
  const clean = date?.trim() ?? ""
  return isValidLedgerDate(clean) && /^\d{4}-01-01$/.test(clean)
}

/** A date the owner still needs to fix: empty/invalid, or an import placeholder. */
export function isMissingLedgerDate(date: string): boolean {
  return !isValidLedgerDate(date?.trim() ?? "") || isPlaceholderLedgerDate(date)
}

export type LedgerDataQuality = {
  missingDate: number
  missingCategory: number
  /** Entries with at least one problem (an entry can have both). */
  affectedEntries: number
}

/**
 * Count entries whose date/category is missing or unusable. This only
 * reports the problem — it never invents a date or category for real data.
 */
export function countLedgerDataQualityIssues(
  entries: LedgerEntry[],
): LedgerDataQuality {
  let missingDate = 0
  let missingCategory = 0
  let affectedEntries = 0
  for (const entry of entries) {
    const badDate = isMissingLedgerDate(entry.date ?? "")
    const badCategory = !(entry.category ?? "").trim()
    if (badDate) missingDate += 1
    if (badCategory) missingCategory += 1
    if (badDate || badCategory) affectedEntries += 1
  }
  return { missingDate, missingCategory, affectedEntries }
}
