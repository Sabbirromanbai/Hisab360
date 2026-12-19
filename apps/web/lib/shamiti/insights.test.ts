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
  reconcileBankCash,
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

test("reconciliation carries the bank balance month to month", () => {
  const recon = reconcileBankCash(initialShamitiData)
  assert.equal(recon.openingBank, moneyFromTaka(378_137))
  assert.equal(recon.totalCollection, moneyFromTaka(286_500))
  assert.equal(recon.totalBankDeposits, moneyFromTaka(99_000))
  assert.equal(recon.totalCashDeposits, moneyFromTaka(807_019))
  assert.equal(recon.totalWithdrawals, moneyFromTaka(950_000))
  assert.equal(
    recon.totalDifference,
    recon.totalCollection - recon.totalAccounted
  )
  for (let index = 1; index < 12; index += 1) {
    assert.equal(
      recon.months[index]?.bankOpening,
      recon.months[index - 1]?.bankClosing
    )
  }
  assert.equal(
    recon.closingBank,
    recon.openingBank + recon.totalBankDeposits - recon.totalWithdrawals
  )
  assert.equal(
    recon.cashInHand,
    recon.totalCollection +
      recon.totalCashDeposits -
      recon.totalBankDeposits -
      recon.totalWithdrawals
  )
})
