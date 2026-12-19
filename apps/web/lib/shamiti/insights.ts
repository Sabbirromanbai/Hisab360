import { moneyFromTaka, sumMoney } from "./money"
import type { MoneyMinor, ShamitiData, ShareRecord } from "./types"

/**
 * Monthly installment rate (per share, per month) — the single source.
 *
 * The workbook has no configured rate, so due is calculated with this
 * default (which matches the pattern in the records) unless the owner
 * saves a different rate in Settings. The saved value lives in
 * localStorage under this key, as a plain taka amount, e.g. "1500".
 */
export const SHAMITI_MONTHLY_RATE_STORAGE_KEY = "hisab360-shamiti-monthly-rate"
export const DEFAULT_SHAMITI_MONTHLY_RATE_TAKA = 1_500
export const DEFAULT_SHAMITI_MONTHLY_RATE: MoneyMinor = moneyFromTaka(
  DEFAULT_SHAMITI_MONTHLY_RATE_TAKA
)

export type MonthlyRateSource = "setting" | "inferred" | "default"

export type MonthlyRate = {
  /** Rate per share per month, in poisha. */
  amount: MoneyMinor
  source: MonthlyRateSource
}

/**
 * Read the owner-saved monthly rate (taka per share) from storage.
 * Returns null when nothing valid is saved, so callers can fall back
 * to the inferred/default rate. Never throws on a bad saved value.
 */
export function readSavedMonthlyRate(
  storage: { getItem: (key: string) => string | null } | null | undefined
): MoneyMinor | null {
  let raw: string | null
  try {
    raw = storage?.getItem(SHAMITI_MONTHLY_RATE_STORAGE_KEY) ?? null
  } catch {
    return null
  }
  if (raw === null || raw.trim() === "") return null
  let taka: unknown = Number(raw)
  if (!Number.isFinite(taka)) {
    try {
      const parsed: unknown = JSON.parse(raw)
      if (parsed !== null && typeof parsed === "object") {
        const record = parsed as Record<string, unknown>
        taka = record.amountTaka ?? record.taka ?? record.amount
      }
    } catch {
      return null
    }
  }
  if (typeof taka !== "number" || !Number.isFinite(taka) || taka <= 0) {
    return null
  }
  const poisha = Math.round(taka * 100)
  return Number.isSafeInteger(poisha) && poisha > 0 ? poisha : null
}

/** Saved setting wins, then the inferred pattern, then the default. */
export function resolveMonthlyRate(
  saved: MoneyMinor | null,
  inferred: ExpectedInstallment | null
): MonthlyRate {
  if (saved !== null && saved > 0) return { amount: saved, source: "setting" }
  if (inferred !== null) return { amount: inferred.amount, source: "inferred" }
  return { amount: DEFAULT_SHAMITI_MONTHLY_RATE, source: "default" }
}

/**
 * Read-only views over the existing share records.
 *
 * Nothing here merges, deletes or rewrites a record: people are grouped
 * in the UI by normalised name only, and every share keeps its own
 * installments / ACC / fines exactly as stored.
 */

/** Same person = same name after trimming, collapsing spaces, lower-casing. */
export function normalizePersonName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase()
}

export type ExpectedInstallment = {
  /** Most common positive monthly installment, in poisha. */
  amount: MoneyMinor
  /** How many monthly cells equal that amount. */
  sampleCount: number
  /** How many monthly cells have any positive installment. */
  totalPositive: number
}

/**
 * There is no configured monthly amount in the data, so infer it from
 * the installment pattern: the most common positive monthly value.
 * Returns null when no positive installment exists yet.
 */
export function inferExpectedMonthlyInstallment(
  records: readonly ShareRecord[]
): ExpectedInstallment | null {
  const counts = new Map<MoneyMinor, number>()
  let totalPositive = 0
  for (const record of records) {
    for (const value of record.installments) {
      if (value !== null && value > 0) {
        counts.set(value, (counts.get(value) ?? 0) + 1)
        totalPositive += 1
      }
    }
  }
  let best: ExpectedInstallment | null = null
  for (const [amount, sampleCount] of counts) {
    if (
      best === null ||
      sampleCount > best.sampleCount ||
      (sampleCount === best.sampleCount && amount < best.amount)
    ) {
      best = { amount, sampleCount, totalPositive }
    }
  }
  return best
}

export type MonthDue = {
  monthIndex: number
  paid: MoneyMinor
  /** Expected minus paid for this single month (never below 0). */
  shortfall: MoneyMinor
}

/** How much of the selected month is paid: all, some, or none. */
export type MonthPaymentStatus = "paid" | "part-paid" | "unpaid"

export function monthPaymentStatus(
  paid: MoneyMinor,
  shortfall: MoneyMinor
): MonthPaymentStatus {
  if (shortfall <= 0) return "paid"
  return paid > 0 ? "part-paid" : "unpaid"
}

export type ShareDue = {
  record: ShareRecord
  /** Installments paid from January through `throughMonth`. */
  paidThrough: MoneyMinor
  /** Expected total from January through `throughMonth`. */
  expectedThrough: MoneyMinor
  /** Net due: expected minus paid, never below 0 (catch-ups count). */
  due: MoneyMinor
  /** Months (up to `throughMonth`) whose own cell is below expected. */
  unpaidMonths: MonthDue[]
  /** Amount still missing for `throughMonth` itself. */
  currentMonthShortfall: MoneyMinor
  currentMonthPaid: MoneyMinor
  currentMonthStatus: MonthPaymentStatus
}

export function shareDue(
  record: ShareRecord,
  expectedMonthly: MoneyMinor,
  throughMonth: number
): ShareDue {
  const month = Math.min(11, Math.max(0, throughMonth))
  let paidThrough = 0
  const unpaidMonths: MonthDue[] = []
  for (let monthIndex = 0; monthIndex <= month; monthIndex += 1) {
    const paid = record.installments[monthIndex] ?? 0
    paidThrough += paid
    if (paid < expectedMonthly) {
      unpaidMonths.push({
        monthIndex,
        paid,
        shortfall: expectedMonthly - paid,
      })
    }
  }
  const expectedThrough = expectedMonthly * (month + 1)
  const currentMonthPaid = record.installments[month] ?? 0
  return {
    record,
    paidThrough,
    expectedThrough,
    due: Math.max(0, expectedThrough - paidThrough),
    unpaidMonths,
    currentMonthShortfall: Math.max(0, expectedMonthly - currentMonthPaid),
    currentMonthPaid,
    currentMonthStatus: monthPaymentStatus(
      currentMonthPaid,
      Math.max(0, expectedMonthly - currentMonthPaid)
    ),
  }
}

export type PersonGroup = {
  /** Normalised name — the grouping key (UI only). */
  key: string
  /** Display name from the first share record. */
  name: string
  shares: ShareDue[]
  totalShares: number
  /** Installments + ACC + fines across all of the person's shares. */
  totalPaidAll: MoneyMinor
  /** Installments paid through the selected month, all shares. */
  paidThrough: MoneyMinor
  /** Net due through the selected month, all shares. */
  totalDue: MoneyMinor
  /** Still missing for the selected month itself, all shares. */
  currentMonthShortfall: MoneyMinor
  /** Paid for the selected month itself, all shares. */
  currentMonthPaid: MoneyMinor
  /** Expected for the selected month itself (rate × shares). */
  currentMonthExpected: MoneyMinor
  /** paid / part-paid (some shares or some money) / unpaid (nothing). */
  currentMonthStatus: MonthPaymentStatus
  totalAcc: MoneyMinor
  totalFine: MoneyMinor
}

export function groupSharesByPerson(
  records: readonly ShareRecord[],
  expectedMonthly: MoneyMinor,
  throughMonth: number
): PersonGroup[] {
  const groups = new Map<string, PersonGroup>()
  for (const record of records) {
    const key = normalizePersonName(record.name)
    const due = shareDue(record, expectedMonthly, throughMonth)
    let group = groups.get(key)
    if (!group) {
      group = {
        key,
        name: record.name.trim().replace(/\s+/g, " "),
        shares: [],
        totalShares: 0,
        totalPaidAll: 0,
        paidThrough: 0,
        totalDue: 0,
        currentMonthShortfall: 0,
        currentMonthPaid: 0,
        currentMonthExpected: 0,
        currentMonthStatus: "unpaid",
        totalAcc: 0,
        totalFine: 0,
      }
      groups.set(key, group)
    }
    group.shares.push(due)
    group.totalShares += 1
    group.totalPaidAll += sumMoney([
      ...record.installments,
      record.acc,
      ...record.fines,
    ])
    group.paidThrough += due.paidThrough
    group.totalDue += due.due
    group.currentMonthShortfall += due.currentMonthShortfall
    group.currentMonthPaid += due.currentMonthPaid
    group.currentMonthExpected += expectedMonthly
    group.currentMonthStatus = monthPaymentStatus(
      group.currentMonthPaid,
      group.currentMonthShortfall
    )
    group.totalAcc += record.acc ?? 0
    group.totalFine += sumMoney(record.fines)
  }
  return [...groups.values()]
}

export type DueDashboard = {
  /** Inferred pattern, kept so the UI can explain the assumption. */
  expected: ExpectedInstallment | null
  /** Rate actually used for every due figure below. */
  monthlyRate: MonthlyRate
  throughMonth: number
  people: PersonGroup[]
  /** People who have not fully paid the selected month, biggest due first. */
  notPaidThisMonth: PersonGroup[]
  totalDue: MoneyMinor
  totalCurrentMonthShortfall: MoneyMinor
}

export function buildDueDashboard(
  data: ShamitiData,
  throughMonth: number,
  savedMonthlyRate?: MoneyMinor | null
): DueDashboard {
  const expected = inferExpectedMonthlyInstallment(data.records)
  const monthlyRate = resolveMonthlyRate(savedMonthlyRate ?? null, expected)
  const people = groupSharesByPerson(
    data.records,
    monthlyRate.amount,
    throughMonth
  )
  const byDueDesc = (a: PersonGroup, b: PersonGroup) =>
    b.totalDue - a.totalDue || a.name.localeCompare(b.name)
  return {
    expected,
    monthlyRate,
    throughMonth,
    people: [...people].sort(byDueDesc),
    notPaidThisMonth: people
      .filter((person) => person.currentMonthShortfall > 0)
      .sort(
        (a, b) =>
          b.currentMonthShortfall - a.currentMonthShortfall || byDueDesc(a, b)
      ),
    totalDue: sumMoney(people.map((person) => person.totalDue)),
    totalCurrentMonthShortfall: sumMoney(
      people.map((person) => person.currentMonthShortfall)
    ),
  }
}

/**
 * Split one payment across a person's shares.
 * - "due": fill each share's due first (in share order); any extra goes
 *   to the first share so the total always matches the payment.
 * - "equal": divide evenly; leftover poisha go to the first shares.
 * The returned amounts always sum to `amount`.
 */
export function allocateSplit(
  amount: MoneyMinor,
  targets: readonly { id: string; due: MoneyMinor }[],
  mode: "due" | "equal"
): { id: string; amount: MoneyMinor }[] {
  if (targets.length === 0) return []
  if (mode === "equal") {
    const base = Math.floor(amount / targets.length)
    let remainder = amount - base * targets.length
    return targets.map((target) => {
      const extra = remainder > 0 ? 1 : 0
      remainder -= extra
      return { id: target.id, amount: base + extra }
    })
  }
  let remaining = amount
  const result = targets.map((target) => {
    const allocated = Math.min(Math.max(0, target.due), remaining)
    remaining -= allocated
    return { id: target.id, amount: allocated }
  })
  if (remaining > 0 && result[0]) {
    result[0] = { ...result[0], amount: result[0].amount + remaining }
  }
  return result
}

export type DuplicateWarning = {
  /** Amount already recorded for this share + month. */
  existingAmount: MoneyMinor
  /** True when an identical amount was already entered on the same date. */
  sameDateSameAmount: boolean
}

/** Warn before recording a second installment for the same share + month. */
export function findDuplicateInstallment(
  data: ShamitiData,
  memberId: string,
  monthIndex: number,
  amount: MoneyMinor | null,
  paymentDate: string | null
): DuplicateWarning | null {
  const record = data.records.find((item) => item.id === memberId)
  if (!record) return null
  const existingAmount = record.installments[monthIndex] ?? 0
  const sameDateSameAmount =
    amount !== null &&
    paymentDate !== null &&
    data.transactionHistory.some(
      (entry) =>
        entry.kind === "installment" &&
        entry.memberId === memberId &&
        entry.monthIndex === monthIndex &&
        entry.paymentDate === paymentDate &&
        // History stores the new cell total; the entered amount is the delta.
        entry.value - (entry.previousValue ?? 0) === amount
    )
  if (existingAmount <= 0 && !sameDateSameAmount) return null
  return { existingAmount, sameDateSameAmount }
}

export type AccByMonth = {
  /** ACC added per month, from recorded ACC entries (delta per entry). */
  months: MoneyMinor[]
  /** ACC already in the record with no known month (e.g. workbook value). */
  unknownMonth: MoneyMinor
  total: MoneyMinor
}

/**
 * Month-wise ACC. The workbook only has one ACC total per share, so the
 * month split comes from ACC entries recorded in the app; anything else
 * is reported honestly as "month unknown" instead of being invented.
 */
export function accByMonth(data: ShamitiData, record: ShareRecord): AccByMonth {
  const months = Array.from({ length: 12 }, () => 0)
  let recorded = 0
  for (const entry of data.transactionHistory) {
    if (entry.kind !== "acc" || entry.memberId !== record.id) continue
    const delta = entry.value - (entry.previousValue ?? 0)
    recorded += delta
    const monthIndex =
      entry.monthIndex ??
      (entry.paymentDate ? Number(entry.paymentDate.slice(5, 7)) - 1 : null)
    if (monthIndex !== null && monthIndex >= 0 && monthIndex < 12) {
      months[monthIndex] = (months[monthIndex] ?? 0) + delta
    }
  }
  const total = record.acc ?? 0
  return { months, unknownMonth: total - recorded, total }
}

export type ReconciliationMonth = {
  monthIndex: number
  /** (+) Installments + fines collected this month. */
  collection: MoneyMinor
  /**
   * Bank deposit written in the separate bank table for this month.
   * Shown for reference only: the workbook's Net Balance formula does
   * not add it again, or the same money would be counted twice.
   */
  bankDeposit: MoneyMinor
  /** (+) Cash deposit: separate money in, outside the collection. */
  cashDeposit: MoneyMinor
  /** (−) Cheque withdrawal this month. */
  withdrawal: MoneyMinor
  /** collection + cashDeposit − withdrawal (this month's movement). */
  netChange: MoneyMinor
  /** আগের ব্যালেন্স: running net balance before this month. */
  previousNetBalance: MoneyMinor
  /** previousNetBalance + netChange. */
  runningNetBalance: MoneyMinor
}

export type BankLedgerSummary = {
  /** আগের ব্যালেন্স / Opening balance: first ledger row's BL. */
  opening: MoneyMinor
  hasOpening: boolean
  /** Withdrawals written in the bank ledger itself (not cheque row). */
  totalWithdrawals: MoneyMinor
  /** Deposits written in the bank ledger itself. */
  totalDeposits: MoneyMinor
  /** opening − withdrawals + deposits. */
  closing: MoneyMinor
  /** Last ledger row's running total (GT), as written in the workbook. */
  reportedClosing: MoneyMinor | null
}

export type Reconciliation = {
  months: ReconciliationMonth[]
  totalCollection: MoneyMinor
  /** Separate bank-table deposits; not part of the net formula. */
  totalBankDeposits: MoneyMinor
  totalCashDeposits: MoneyMinor
  totalWithdrawals: MoneyMinor
  /**
   * collection − withdrawals. Negative simply means withdrawals were
   * bigger than this period's collection; the cash deposits / earlier
   * money cover the rest. It is not an error by itself.
   */
  balanceBeforeCash: MoneyMinor
  /** balanceBeforeCash + cash deposits = the workbook Net Balance. */
  netBalance: MoneyMinor
  bankLedger: BankLedgerSummary
}

/**
 * Bank/cash reconciliation, following the workbook's own arithmetic
 * line by line (no amounts are changed or invented):
 *
 *   Net Balance = collection (installments + fines)
 *               + cash deposits        (separate money in)
 *               − cheque withdrawals
 *
 * Cash deposits and cheque withdrawals are much larger than one year's
 * collection because they also move earlier/previous money — that is
 * why "collection = bank + cash + withdrawals" was wrong and showed a
 * huge false difference. Bank-table deposits are not added on top
 * (double count), and the bank ledger is reconciled separately:
 *
 *   Bank closing = opening balance (আগের ব্যালেন্স)
 *                − ledger withdrawals + ledger deposits
 */
export function reconcileBankCash(data: ShamitiData): Reconciliation {
  let runningNetBalance = 0
  const months: ReconciliationMonth[] = Array.from(
    { length: 12 },
    (_, monthIndex) => {
      const collection = sumMoney([
        ...data.records.map(
          (record) => record.installments[monthIndex] ?? null
        ),
        ...data.records.map((record) => record.fines[monthIndex] ?? null),
      ])
      const bankDeposit = data.bankMonths[monthIndex]?.deposit ?? 0
      const cashDeposit = data.cashDeposits[monthIndex] ?? 0
      const withdrawal = data.chequeWithdrawals[monthIndex] ?? 0
      const netChange = collection + cashDeposit - withdrawal
      const previousNetBalance = runningNetBalance
      runningNetBalance = previousNetBalance + netChange
      return {
        monthIndex,
        collection,
        bankDeposit,
        cashDeposit,
        withdrawal,
        netChange,
        previousNetBalance,
        runningNetBalance,
      }
    }
  )

  const totalCollection = sumMoney(months.map((month) => month.collection))
  const totalBankDeposits = sumMoney(months.map((month) => month.bankDeposit))
  const totalCashDeposits = sumMoney(months.map((month) => month.cashDeposit))
  const totalWithdrawals = sumMoney(months.map((month) => month.withdrawal))
  const balanceBeforeCash = totalCollection - totalWithdrawals

  const opening = data.bankLedgerRows[0]?.openingBalance ?? 0
  const ledgerWithdrawals = sumMoney(
    data.bankLedgerRows.map((row) => row.withdrawal)
  )
  const ledgerDeposits = sumMoney(data.bankLedgerRows.map((row) => row.deposit))
  const lastLedgerRow = data.bankLedgerRows[data.bankLedgerRows.length - 1]

  return {
    months,
    totalCollection,
    totalBankDeposits,
    totalCashDeposits,
    totalWithdrawals,
    balanceBeforeCash,
    netBalance: balanceBeforeCash + totalCashDeposits,
    bankLedger: {
      opening,
      hasOpening: data.bankLedgerRows[0]?.openingBalance != null,
      totalWithdrawals: ledgerWithdrawals,
      totalDeposits: ledgerDeposits,
      closing: opening - ledgerWithdrawals + ledgerDeposits,
      reportedClosing: lastLedgerRow?.runningTotal ?? null,
    },
  }
}
