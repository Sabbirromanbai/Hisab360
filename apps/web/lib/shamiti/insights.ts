import { sumMoney } from "./money"
import type { MoneyMinor, ShamitiData, ShareRecord } from "./types"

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
    group.totalAcc += record.acc ?? 0
    group.totalFine += sumMoney(record.fines)
  }
  return [...groups.values()]
}

export type DueDashboard = {
  expected: ExpectedInstallment | null
  throughMonth: number
  people: PersonGroup[]
  /** People who have not fully paid the selected month, biggest due first. */
  notPaidThisMonth: PersonGroup[]
  totalDue: MoneyMinor
  totalCurrentMonthShortfall: MoneyMinor
}

export function buildDueDashboard(
  data: ShamitiData,
  throughMonth: number
): DueDashboard {
  const expected = inferExpectedMonthlyInstallment(data.records)
  const people = groupSharesByPerson(
    data.records,
    expected?.amount ?? 0,
    throughMonth
  )
  const byDueDesc = (a: PersonGroup, b: PersonGroup) =>
    b.totalDue - a.totalDue || a.name.localeCompare(b.name)
  return {
    expected,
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
  /** Installments + fines collected this month. */
  collection: MoneyMinor
  bankDeposit: MoneyMinor
  cashDeposit: MoneyMinor
  withdrawal: MoneyMinor
  /** bank + cash + withdrawals — where the collection should have gone. */
  accounted: MoneyMinor
  /** collection − accounted. Non-zero needs checking. */
  difference: MoneyMinor
  bankOpening: MoneyMinor
  bankClosing: MoneyMinor
  /** Running cash in hand: collection + cash deposits − bank deposits − withdrawals. */
  cashInHand: MoneyMinor
}

export type Reconciliation = {
  /** Opening bank balance from the original ledger's first row (0 if none). */
  openingBank: MoneyMinor
  hasOpeningBank: boolean
  months: ReconciliationMonth[]
  totalCollection: MoneyMinor
  totalBankDeposits: MoneyMinor
  totalCashDeposits: MoneyMinor
  totalWithdrawals: MoneyMinor
  totalAccounted: MoneyMinor
  totalDifference: MoneyMinor
  closingBank: MoneyMinor
  cashInHand: MoneyMinor
}

/**
 * Bank/cash reconciliation with month-to-month carry-forward.
 * Bank closing = previous closing + bank deposit − cheque withdrawal.
 * The headline check is: collection = bank + cash + withdrawals;
 * any difference is returned (and highlighted in the UI), never hidden.
 */
export function reconcileBankCash(data: ShamitiData): Reconciliation {
  const openingBank = data.bankLedgerRows[0]?.openingBalance ?? 0
  const hasOpeningBank = data.bankLedgerRows[0]?.openingBalance != null

  let bankBalance = openingBank
  let cashInHand = 0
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
      const accounted = bankDeposit + cashDeposit + withdrawal
      const bankOpening = bankBalance
      bankBalance = bankOpening + bankDeposit - withdrawal
      cashInHand += collection + cashDeposit - bankDeposit - withdrawal
      return {
        monthIndex,
        collection,
        bankDeposit,
        cashDeposit,
        withdrawal,
        accounted,
        difference: collection - accounted,
        bankOpening,
        bankClosing: bankBalance,
        cashInHand,
      }
    }
  )

  const totalCollection = sumMoney(months.map((month) => month.collection))
  const totalBankDeposits = sumMoney(months.map((month) => month.bankDeposit))
  const totalCashDeposits = sumMoney(months.map((month) => month.cashDeposit))
  const totalWithdrawals = sumMoney(months.map((month) => month.withdrawal))
  const totalAccounted =
    totalBankDeposits + totalCashDeposits + totalWithdrawals

  return {
    openingBank,
    hasOpeningBank,
    months,
    totalCollection,
    totalBankDeposits,
    totalCashDeposits,
    totalWithdrawals,
    totalAccounted,
    totalDifference: totalCollection - totalAccounted,
    closingBank: bankBalance,
    cashInHand,
  }
}
