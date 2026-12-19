import { calculateSummary as calculateShamitiSummary } from "@/lib/shamiti/calculations"
import { loadShamitiData, SHAMITI_STORAGE_KEY } from "@/lib/shamiti/storage"
import type { ShamitiData } from "@/lib/shamiti/types"
import { summarizeTrading, saleTotal, purchaseTotal } from "@/lib/trading/calculations"
import { loadTradingData, TRADING_STORAGE_KEY } from "@/lib/trading/storage"
import type { TradingData } from "@/lib/trading/types"
import { summarizeLedger } from "@/lib/ledger/calculations"
import { loadLedgerData, LEDGER_STORAGE_KEY } from "@/lib/ledger/storage"
import type { LedgerData } from "@/lib/ledger/types"

export type OverviewModuleStatus = "loaded" | "empty" | "error"

export type OverviewActivity = {
  id: string
  module: "shamiti" | "trading" | "ledger"
  title: string
  detail: string
  amount: number
  direction: "in" | "out" | "neutral"
  timestamp: string
}

export type OverviewData = {
  ledgerBalance: number
  ledgerMoneyIn: number
  ledgerMoneyOut: number
  ledgerCount: number
  shamitiCollection: number
  shamitiFine: number
  shamitiAcc: number
  shamitiRecords: number
  shamitiMonthly: number[]
  tradingSales: number
  tradingPurchases: number
  tradingExpenses: number
  tradingPaymentsIn: number
  tradingPaymentsOut: number
  tradingActiveProducts: number
  tradingCount: number
  activities: OverviewActivity[]
  statuses: {
    shamiti: OverviewModuleStatus
    trading: OverviewModuleStatus
    ledger: OverviewModuleStatus
  }
  errors: Partial<Record<"shamiti" | "trading" | "ledger", string>>
}

export function formatOverviewMoney(amountMinor: number, locale: "en" | "bn"): string {
  const formatted = new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(amountMinor) / 100)
  // A negative balance (money out > money in) must show its minus sign.
  return amountMinor < 0 ? `−৳ ${formatted}` : `৳ ${formatted}`
}

export function loadOverviewData(
  storage: Storage,
  shamitiSource: ShamitiData,
): OverviewData {
  let shamiti: ShamitiData = shamitiSource
  let trading: TradingData = {
    products: [],
    parties: [],
    purchases: [],
    sales: [],
    expenses: [],
    payments: [],
  }
  let ledger: LedgerData = { version: 1, entries: [] }
  const statuses: OverviewData["statuses"] = {
    shamiti: "loaded",
    trading: "empty",
    ledger: "empty",
  }
  const errors: OverviewData["errors"] = {}

  try {
    shamiti = loadShamitiData(storage, shamitiSource)
  } catch (error) {
    statuses.shamiti = "error"
    errors.shamiti =
      error instanceof Error ? error.message : "Saved Shamiti data could not be loaded."
  }

  try {
    trading = loadTradingData(storage)
    const tradingCount =
      trading.purchases.length +
      trading.sales.length +
      trading.expenses.length +
      trading.payments.length
    statuses.trading =
      tradingCount > 0 || trading.products.length > 0 || trading.parties.length > 0
        ? "loaded"
        : "empty"
  } catch (error) {
    statuses.trading = "error"
    errors.trading =
      error instanceof Error ? error.message : "Saved JAHANGIR data could not be loaded."
  }

  try {
    ledger = loadLedgerData(storage)
    statuses.ledger = ledger.entries.length > 0 ? "loaded" : "empty"
  } catch (error) {
    statuses.ledger = "error"
    errors.ledger =
      error instanceof Error ? error.message : "Saved Ledger data could not be loaded."
  }

  const shamitiSummary =
    statuses.shamiti === "error" ? null : calculateShamitiSummary(shamiti)
  const tradingSummary =
    statuses.trading === "error" ? null : summarizeTrading(trading)
  const ledgerSummary =
    statuses.ledger === "error" ? null : summarizeLedger(ledger.entries)

  const activities: OverviewActivity[] = []

  if (statuses.shamiti !== "error") {
    for (const entry of shamiti.transactionHistory) {
      const record = entry.memberId
        ? shamiti.records.find((item) => item.id === entry.memberId)
        : null
      activities.push({
        id: `shamiti-${entry.id}`,
        module: "shamiti",
        title: record?.name ?? "Shamiti",
        detail: entry.kind,
        amount: entry.value,
        direction:
          entry.kind === "cheque-withdrawal" ? "out" : "in",
        timestamp: entry.createdAt,
      })
    }
  }

  if (statuses.trading !== "error") {
    for (const purchase of trading.purchases) {
      activities.push({
        id: `trading-purchase-${purchase.id}`,
        module: "trading",
        title: "Purchase",
        detail: purchase.reference || purchase.notes,
        amount: purchaseTotal(purchase),
        direction: "out",
        timestamp: purchase.createdAt,
      })
    }
    for (const sale of trading.sales) {
      activities.push({
        id: `trading-sale-${sale.id}`,
        module: "trading",
        title: "Sale",
        detail: sale.reference || sale.notes,
        amount: saleTotal(sale),
        direction: "in",
        timestamp: sale.createdAt,
      })
    }
    for (const expense of trading.expenses) {
      activities.push({
        id: `trading-expense-${expense.id}`,
        module: "trading",
        title: expense.category,
        detail: expense.notes,
        amount: expense.amount,
        direction: "out",
        timestamp: expense.createdAt,
      })
    }
    for (const payment of trading.payments) {
      activities.push({
        id: `trading-payment-${payment.id}`,
        module: "trading",
        title: "Payment",
        detail: payment.reference || payment.notes,
        amount: payment.amount,
        direction: payment.direction,
        timestamp: payment.createdAt,
      })
    }
  }

  if (statuses.ledger !== "error") {
    for (const entry of ledger.entries) {
      activities.push({
        id: `ledger-${entry.id}`,
        module: "ledger",
        title: entry.description,
        detail: entry.category,
        amount: entry.amount,
        direction: entry.direction,
        timestamp: entry.createdAt,
      })
    }
  }

  activities.sort((left, right) => {
    const timeDifference =
      Date.parse(right.timestamp) - Date.parse(left.timestamp)
    return Number.isNaN(timeDifference) ? right.timestamp.localeCompare(left.timestamp) : timeDifference
  })

  return {
    ledgerBalance: ledgerSummary?.net ?? 0,
    ledgerMoneyIn: ledgerSummary?.moneyIn ?? 0,
    ledgerMoneyOut: ledgerSummary?.moneyOut ?? 0,
    ledgerCount: ledgerSummary?.count ?? 0,
    shamitiCollection: shamitiSummary?.grandTotal ?? 0,
    shamitiFine: shamitiSummary?.totalFine ?? 0,
    shamitiAcc: shamitiSummary?.totalAcc ?? 0,
    shamitiRecords: shamitiSummary?.totalRecords ?? shamiti.records.length,
    shamitiMonthly: shamitiSummary?.months.map((month) => month.total) ?? [],
    tradingSales: tradingSummary?.sales ?? 0,
    tradingPurchases: tradingSummary?.purchases ?? 0,
    tradingExpenses: tradingSummary?.expenses ?? 0,
    tradingPaymentsIn: tradingSummary?.paymentsIn ?? 0,
    tradingPaymentsOut: tradingSummary?.paymentsOut ?? 0,
    tradingActiveProducts: tradingSummary?.activeProducts ?? 0,
    tradingCount:
      trading.purchases.length +
      trading.sales.length +
      trading.expenses.length +
      trading.payments.length,
    activities: activities.slice(0, 8),
    statuses,
    errors,
  }
}

export const OVERVIEW_STORAGE_KEYS = [
  SHAMITI_STORAGE_KEY,
  TRADING_STORAGE_KEY,
  LEDGER_STORAGE_KEY,
] as const
