import assert from "node:assert/strict"
import test from "node:test"
import { applyEntry } from "./calculations"
import {
  accByMonth,
  allocateSplit,
  buildDueDashboard,
  findDuplicateInstallment,
  groupSharesByPerson,
  inferExpectedMonthlyInstallment,
  normalizePersonName,
  readSavedMonthlyRate,
  reconcileBankCash,
  resolveMonthlyRate,
  DEFAULT_SHAMITI_MONTHLY_RATE,
  SHAMITI_MONTHLY_RATE_STORAGE_KEY,
} from "./insights"
import { moneyFromTaka } from "./money"
import { initialShamitiData } from "./source-2026"
import { loadShamitiData, saveShamitiData } from "./storage"

test("infers the expected monthly installment from the pattern", () => {
  const expected = inferExpectedMonthlyInstallment(initialShamitiData.records)
  assert.ok(expected)
  assert.equal(expected.amount, moneyFromTaka(1_500))
  assert.equal(expected.sampleCount, 187)
  assert.equal(expected.totalPositive, 189)
})

test("groups multiple shares by person without merging records", () => {
  const people = groupSharesByPerson(
    initialShamitiData.records,
    moneyFromTaka(1_500),
    11
  )
  assert.equal(people.length, 9)
  assert.equal(
    people.reduce((sum, person) => sum + person.totalShares, 0),
    initialShamitiData.records.length
  )
  const biggest = people.reduce((a, b) =>
    b.totalShares > a.totalShares ? b : a
  )
  assert.equal(biggest.totalShares, 5)
  // Every original record still exists exactly once across the groups.
  const ids = people.flatMap((person) =>
    person.shares.map((share) => share.record.id)
  )
  assert.deepEqual(
    [...ids].sort(),
    initialShamitiData.records.map((record) => record.id).sort()
  )
  assert.equal(normalizePersonName("  Md.  Karim "), "md. karim")
})

test("due dashboard: December unpaid for everyone in the source data", () => {
  const dashboard = buildDueDashboard(initialShamitiData, 11)
  assert.equal(dashboard.notPaidThisMonth.length, 9)
  assert.equal(dashboard.totalCurrentMonthShortfall, moneyFromTaka(1_500 * 20))
  assert.ok(dashboard.totalDue >= dashboard.totalCurrentMonthShortfall)
  // Sorted by due, biggest first.
  const dues = dashboard.people.map((person) => person.totalDue)
  assert.deepEqual(
    dues,
    [...dues].sort((a, b) => b - a)
  )
})

test("split allocation always sums to the payment", () => {
  const targets = [
    { id: "a", due: moneyFromTaka(1_500) },
    { id: "b", due: moneyFromTaka(3_000) },
    { id: "c", due: 0 },
  ]
  const byDue = allocateSplit(moneyFromTaka(6_000), targets, "due")
  assert.deepEqual(
    byDue.map((item) => item.amount),
    [moneyFromTaka(3_000), moneyFromTaka(3_000), 0]
  )
  const equal = allocateSplit(100, targets, "equal")
  assert.equal(
    equal.reduce((sum, item) => sum + item.amount, 0),
    100
  )
})

test("duplicate installment warning uses existing cell and history", () => {
  const record = initialShamitiData.records[0]
  assert.ok(record)
  const warning = findDuplicateInstallment(
    initialShamitiData,
    record.id,
    0,
    moneyFromTaka(1_500),
    "2026-12-19"
  )
  assert.ok(warning)
  assert.equal(warning.existingAmount, record.installments[0])

  const updated = applyEntry(initialShamitiData, {
    id: "dup-1",
    kind: "installment",
    mode: "add",
    memberId: record.id,
    monthIndex: 11,
    value: moneyFromTaka(1_500),
    createdAt: "2026-12-19T00:00:00.000Z",
    paymentDate: "2026-12-19",
    method: "mobile",
    note: "test",
  })
  const again = findDuplicateInstallment(
    updated,
    record.id,
    11,
    moneyFromTaka(1_500),
    "2026-12-19"
  )
  assert.ok(again)
  assert.equal(again.sameDateSameAmount, true)
  assert.equal(updated.transactionHistory[0]?.method, "mobile")
  assert.equal(updated.transactionHistory[0]?.note, "test")
})

test("payment details and ACC month survive storage round-trip", () => {
  const record = initialShamitiData.records[0]
  assert.ok(record)
  const updated = applyEntry(initialShamitiData, {
    id: "acc-1",
    kind: "acc",
    mode: "add",
    memberId: record.id,
    monthIndex: 11,
    value: moneyFromTaka(2_000),
    createdAt: "2026-12-19T00:00:00.000Z",
    paymentDate: "2026-12-19",
    method: "cash",
  })
  let serialized: string | null = null
  const storage = {
    getItem: () => serialized,
    setItem: (_key: string, value: string) => {
      serialized = value
    },
  }
  saveShamitiData(storage, updated)
  const loaded = loadShamitiData(storage, initialShamitiData)
  assert.equal(loaded.transactionHistory[0]?.monthIndex, 11)
  assert.equal(loaded.transactionHistory[0]?.method, "cash")

  const acc = accByMonth(loaded, loaded.records[0]!)
  assert.equal(acc.months[11], moneyFromTaka(2_000))
  assert.equal(acc.total, moneyFromTaka(2_000))
  assert.equal(acc.unknownMonth, 0)
})

test("reconciliation follows the workbook net-balance formula", () => {
  const recon = reconcileBankCash(initialShamitiData)
  assert.equal(recon.totalCollection, moneyFromTaka(286_500))
  assert.equal(recon.totalBankDeposits, moneyFromTaka(99_000))
  assert.equal(recon.totalCashDeposits, moneyFromTaka(807_019))
  assert.equal(recon.totalWithdrawals, moneyFromTaka(950_000))
  // Workbook: collection - withdrawals, then + cash deposits = net.
  assert.equal(recon.balanceBeforeCash, moneyFromTaka(-663_500))
  assert.equal(
    recon.balanceBeforeCash,
    initialShamitiData.sourceReportedBalanceBeforeCash
  )
  assert.equal(recon.netBalance, moneyFromTaka(143_519))
  assert.equal(recon.netBalance, initialShamitiData.sourceReportedNetBalance)
  assert.equal(
    recon.netBalance,
    recon.totalCollection + recon.totalCashDeposits - recon.totalWithdrawals
  )
  // Bank-table deposits are separate and never added into the net.
  assert.notEqual(
    recon.netBalance,
    recon.totalCollection +
      recon.totalCashDeposits +
      recon.totalBankDeposits -
      recon.totalWithdrawals
  )
  // Month to month: previous balance + change = running net.
  for (let index = 0; index < 12; index += 1) {
    const month = recon.months[index]
    assert.ok(month)
    assert.equal(
      month.netChange,
      month.collection + month.cashDeposit - month.withdrawal
    )
    assert.equal(
      month.runningNetBalance,
      month.previousNetBalance + month.netChange
    )
    if (index > 0) {
      assert.equal(
        month.previousNetBalance,
        recon.months[index - 1]?.runningNetBalance
      )
    }
  }
  assert.equal(recon.months[11]?.runningNetBalance, recon.netBalance)
})

test("bank ledger reconciles from its opening (previous) balance", () => {
  const { bankLedger } = reconcileBankCash(initialShamitiData)
  assert.equal(bankLedger.opening, moneyFromTaka(378_137))
  assert.equal(bankLedger.hasOpening, true)
  assert.equal(bankLedger.totalWithdrawals, moneyFromTaka(400_000))
  assert.equal(bankLedger.totalDeposits, moneyFromTaka(225_000))
  assert.equal(bankLedger.closing, moneyFromTaka(203_137))
  assert.equal(bankLedger.closing, bankLedger.reportedClosing)
})

test("current month distinguishes part-paid from not paid at all", () => {
  const record = initialShamitiData.records[0]
  assert.ok(record)
  const partPaidData = {
    ...initialShamitiData,
    records: initialShamitiData.records.map((item, index) =>
      index === 0
        ? {
            ...item,
            installments: item.installments.map((value, month) =>
              month === 11 ? moneyFromTaka(500) : value
            ),
          }
        : item
    ),
  }
  const dashboard = buildDueDashboard(partPaidData, 11)
  const person = dashboard.notPaidThisMonth.find((item) =>
    item.shares.some((share) => share.record.id === record.id)
  )
  assert.ok(person)
  assert.equal(person.currentMonthStatus, "part-paid")
  assert.equal(person.currentMonthPaid, moneyFromTaka(500))
  assert.equal(
    person.currentMonthShortfall,
    person.currentMonthExpected - moneyFromTaka(500)
  )
  // Everyone else paid nothing in December in the source data.
  const unpaid = dashboard.notPaidThisMonth.filter(
    (item) => item.currentMonthStatus === "unpaid"
  )
  assert.ok(unpaid.length > 0)
  assert.ok(unpaid.every((item) => item.currentMonthPaid === 0))
})

test("monthly rate: saved setting wins over inferred and default", () => {
  const storage = {
    getItem: (key: string) =>
      key === SHAMITI_MONTHLY_RATE_STORAGE_KEY ? "2000" : null,
  }
  assert.equal(readSavedMonthlyRate(storage), moneyFromTaka(2_000))
  assert.equal(readSavedMonthlyRate({ getItem: () => null }), null)
  assert.equal(readSavedMonthlyRate({ getItem: () => "abc" }), null)
  assert.equal(readSavedMonthlyRate({ getItem: () => "-5" }), null)
  assert.equal(readSavedMonthlyRate(null), null)

  const inferred = inferExpectedMonthlyInstallment(initialShamitiData.records)
  assert.deepEqual(resolveMonthlyRate(moneyFromTaka(2_000), inferred), {
    amount: moneyFromTaka(2_000),
    source: "setting",
  })
  assert.equal(resolveMonthlyRate(null, inferred).source, "inferred")
  assert.deepEqual(resolveMonthlyRate(null, null), {
    amount: DEFAULT_SHAMITI_MONTHLY_RATE,
    source: "default",
  })
  assert.equal(DEFAULT_SHAMITI_MONTHLY_RATE, moneyFromTaka(1_500))

  // A saved rate actually drives the due figures.
  const dashboard = buildDueDashboard(
    initialShamitiData,
    11,
    moneyFromTaka(2_000)
  )
  assert.equal(dashboard.monthlyRate.source, "setting")
  assert.equal(dashboard.totalCurrentMonthShortfall, moneyFromTaka(2_000 * 20))
})
