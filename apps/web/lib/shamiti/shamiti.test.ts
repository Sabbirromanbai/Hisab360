import assert from "node:assert/strict"
import test from "node:test"
import { applyEntry, calculateSummary, getWorkbookDiscrepancies } from "./calculations"
import {
  addMoney,
  formatMoney,
  moneyFromTaka,
  parseMoneyInput,
  sumMoney,
} from "./money"
import { initialShamitiData } from "./source-2026"
import { loadShamitiData, saveShamitiData } from "./storage"
import sourceSnapshot from "../../data/shamiti-2026-source.json"

test("parses decimal inputs to integer poisha", () => {
  assert.equal(parseMoneyInput("1234.50"), 123_450)
  assert.equal(parseMoneyInput("0.07"), 7)
  assert.equal(parseMoneyInput("9"), 900)
})

test("rejects invalid and unsafe money values", () => {
  assert.throws(() => parseMoneyInput("-1"))
  assert.throws(() => parseMoneyInput("1.234"))
  assert.throws(() => addMoney(Number.MAX_SAFE_INTEGER, 1))
})

test("preserves source totals, blank cells, and explicit zeros", () => {
  const summary = calculateSummary(initialShamitiData)

  assert.equal(initialShamitiData.records.length, 20)
  assert.equal(summary.totalRecords, 20)
  assert.equal(summary.totalInstallments, moneyFromTaka(286_500))
  assert.equal(summary.totalAcc, 0)
  assert.equal(summary.totalFine, 0)
  assert.equal(summary.grandTotal, moneyFromTaka(286_500))
  assert.equal(summary.totalDue, null)
  assert.equal(summary.bankDeposits, moneyFromTaka(99_000))
  assert.equal(summary.cashDeposits, moneyFromTaka(807_019))
  assert.equal(summary.chequeWithdrawals, moneyFromTaka(950_000))
  assert.equal(summary.netBalance, moneyFromTaka(143_519))
  assert.deepEqual(getWorkbookDiscrepancies(initialShamitiData, summary), [])

  const lastRecord = initialShamitiData.records.at(-1)
  assert.ok(lastRecord)
  assert.equal(lastRecord.installments[10], null)
  assert.equal(lastRecord.installments[11], 0)
  assert.equal(lastRecord.fines[8], 0)
  assert.equal(lastRecord.fines[9], null)
})

test("retains every row from the original 2026 worksheet snapshot", () => {
  assert.equal(sourceSnapshot.sheet, "2026")
  assert.deepEqual(
    sourceSnapshot.rows.map(({ row }) => row),
    Array.from({ length: 58 }, (_, index) => index + 3),
  )
})

test("keeps duplicate names as separate share records", () => {
  const names = new Map<string, Set<string>>()
  for (const record of initialShamitiData.records) {
    const ids = names.get(record.name) ?? new Set<string>()
    ids.add(record.id)
    names.set(record.name, ids)
  }

  const duplicate = [...names.entries()].find(([, ids]) => ids.size > 1)
  assert.ok(duplicate, "source workbook should contain duplicate names")
  assert.ok(duplicate[1].size > 1)

  const [first, second] = initialShamitiData.records.filter(
    (record) => record.name === duplicate[0],
  )
  assert.ok(first)
  assert.ok(second)
  const beforeSecond = second.installments[0]
  const edited = applyEntry(initialShamitiData, {
    id: "duplicate-record-edit",
    kind: "installment",
    mode: "add",
    memberId: first.id,
    monthIndex: 0,
    value: 100,
    createdAt: "2026-01-01T00:00:00.000Z",
  })

  assert.equal(edited.records.find((record) => record.id === second.id)?.installments[0], beforeSecond)
  assert.notEqual(edited.records.find((record) => record.id === first.id)?.installments[0], first.installments[0])
})

test("records manual installment edits and keeps ACC separate", () => {
  const record = initialShamitiData.records[0]
  assert.ok(record)

  const updated = applyEntry(initialShamitiData, {
    id: "test-installment",
    kind: "installment",
    mode: "add",
    memberId: record.id,
    monthIndex: 0,
    value: parseMoneyInput("25.50"),
    createdAt: "2026-01-01T00:00:00.000Z",
  })

  assert.equal(
    updated.records[0]?.installments[0],
    addMoney(record.installments[0] ?? 0, parseMoneyInput("25.50")),
  )
  assert.equal(updated.records[0]?.acc, record.acc)
  assert.equal(updated.transactionHistory[0]?.previousValue, record.installments[0])
  assert.equal(updated.transactionHistory[0]?.value, updated.records[0]?.installments[0])
})

test("editing a blank cell to zero preserves its original blank value", () => {
  const record = initialShamitiData.records.at(-1)
  assert.ok(record)
  assert.equal(record.installments[10], null)

  const edited = applyEntry(initialShamitiData, {
    id: "blank-to-zero",
    kind: "installment",
    mode: "replace",
    memberId: record.id,
    monthIndex: 10,
    value: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
  })

  assert.equal(edited.records.at(-1)?.installments[10], 0)
  assert.equal(edited.transactionHistory[0]?.previousValue, null)
  assert.equal(initialShamitiData.records.at(-1)?.installments[10], null)
})

test("adds manual fines without automatic calculation or compounding", () => {
  const record = initialShamitiData.records[0]
  assert.ok(record)
  const updated = applyEntry(initialShamitiData, {
    id: "manual-fine",
    kind: "fine",
    mode: "add",
    memberId: record.id,
    monthIndex: 0,
    value: moneyFromTaka(100),
    createdAt: "2026-01-01T00:00:00.000Z",
  })
  const summary = calculateSummary(updated)

  assert.equal(updated.records[0]?.fines[0], moneyFromTaka(100))
  assert.equal(summary.totalFine, moneyFromTaka(100))
  assert.equal(summary.grandTotal, moneyFromTaka(286_600))
  assert.equal(summary.totalDue, null)
})

test("formats zero and fractional currency without floating-point totals", () => {
  assert.equal(formatMoney(0), "৳ 0")
  assert.equal(formatMoney(parseMoneyInput("1234.05")), "৳ 1,234.05")
  assert.equal(sumMoney([moneyFromTaka(5), null, parseMoneyInput("0.25")]), 525)
  assert.equal(formatMoney(moneyFromTaka(-663_500)), "−৳ 663,500")
})

test("persists bank edits without changing workbook source values", () => {
  let serialized: string | null = null
  const storage = {
    getItem: () => serialized,
    setItem: (_key: string, value: string) => {
      serialized = value
    },
  }
  const sourceMonth = initialShamitiData.bankMonths[0]
  assert.ok(sourceMonth)
  const updated = applyEntry(initialShamitiData, {
    id: "test-bank-deposit",
    kind: "bank-deposit",
    mode: "replace",
    memberId: null,
    monthIndex: 0,
    value: moneyFromTaka(50),
    createdAt: "2026-01-01T00:00:00.000Z",
  })
  saveShamitiData(storage, updated)
  const loaded = loadShamitiData(storage, initialShamitiData)

  assert.equal(loaded.bankMonths[0]?.deposit, moneyFromTaka(50))
  assert.equal(loaded.bankMonths[0]?.reportedBalance, sourceMonth.reportedBalance)
  assert.equal(
    loaded.bankMonths[0]?.calculatedBalance,
    moneyFromTaka(50) -
      (sourceMonth.cashComponent ?? 0) -
      (sourceMonth.personalDeposit ?? 0),
  )
})
