import assert from "node:assert/strict"
import test from "node:test"
import { summarizeLedger, formatLedgerMoney, formatSignedLedgerMoney, ledgerNetState, countLedgerDataQualityIssues, isMissingLedgerDate, isPlaceholderLedgerDate } from "@/lib/ledger/calculations"
import { LEDGER_STORAGE_KEY, createEmptyLedgerData, parseLedgerData, saveLedgerData } from "@/lib/ledger/storage"
import type { LedgerEntry } from "@/lib/ledger/types"

class MemoryStorage implements Storage {
  private values = new Map<string, string>()
  get length() { return this.values.size }
  clear() { this.values.clear() }
  getItem(key: string) { return this.values.get(key) ?? null }
  key(index: number) { return Array.from(this.values.keys())[index] ?? null }
  removeItem(key: string) { this.values.delete(key) }
  setItem(key: string, value: string) { this.values.set(key, value) }
}

function entry(overrides: Partial<LedgerEntry> = {}): LedgerEntry {
  return {
    id: "ledger-1",
    date: "2026-12-01",
    description: "Office sale",
    category: "Sales",
    direction: "in",
    amount: 125000,
    notes: "",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  }
}

test("ledger summary separates money in and money out", () => {
  const summary = summarizeLedger([
    entry(),
    entry({ id: "ledger-2", direction: "out", amount: 25000 }),
  ])
  assert.deepEqual(summary, { moneyIn: 125000, moneyOut: 25000, net: 100000, count: 2 })
})

test("ledger money formatting is in BDT", () => {
  assert.equal(formatLedgerMoney(125050, "en"), "৳ 1,250.50")
  assert.equal(formatLedgerMoney(125050, "bn"), "৳ ১,২৫০.৫০")
  // Whole-taka amounts match the rest of the app: no trailing fraction.
  assert.equal(formatLedgerMoney(0, "en"), "৳ 0")
  assert.equal(formatLedgerMoney(150000, "en"), "৳ 1,500")
})

test("ledger storage round trip preserves entries and identities", () => {
  const storage = new MemoryStorage()
  const data = { version: 1 as const, entries: [entry()] }
  saveLedgerData(storage, data)
  assert.deepEqual(parseLedgerData(storage.getItem(LEDGER_STORAGE_KEY)!), data)
  assert.equal(storage.length, 1)
})

test("ledger storage rejects malformed and duplicate records", () => {
  assert.throws(() => parseLedgerData("{"))
  assert.throws(() => parseLedgerData(JSON.stringify({ version: 2, entries: [] })))
  assert.throws(() => parseLedgerData(JSON.stringify({
    version: 1,
    entries: [entry(), entry()],
  })))
})

test("invalid amount values are rejected", () => {
  assert.throws(() => parseLedgerData(JSON.stringify({
    version: 1,
    entries: [entry({ amount: -1 })],
  })))
  assert.throws(() => parseLedgerData(JSON.stringify({
    version: 1,
    entries: [entry({ amount: 1.5 })],
  })))
})

test("empty ledger storage starts empty", () => {
  assert.deepEqual(createEmptyLedgerData(), { version: 1, entries: [] })
})

test("net balance is negative and payable when money out exceeds money in", () => {
  const summary = summarizeLedger([
    entry({ amount: 10000 }),
    entry({ id: "ledger-2", direction: "out", amount: 25000 }),
  ])
  assert.equal(summary.net, -15000)
  assert.equal(ledgerNetState(summary.net), "payable")
  assert.equal(ledgerNetState(15000), "receivable")
  assert.equal(ledgerNetState(0), "settled")
  assert.equal(formatSignedLedgerMoney(-15000, "en"), "−৳ 150")
  assert.equal(formatSignedLedgerMoney(15000, "en"), "৳ 150")
})

test("data-quality count flags missing date/category without inventing values", () => {
  const entries = [
    entry(),
    entry({ id: "a", date: "" }),
    entry({ id: "b", category: "  " }),
    entry({ id: "c", date: "2026-99-99", category: "" }),
  ]
  assert.deepEqual(countLedgerDataQualityIssues(entries), {
    missingDate: 2,
    missingCategory: 2,
    affectedEntries: 3,
  })
  // An entry with a missing (empty) date still loads, unchanged.
  const parsed = parseLedgerData(JSON.stringify({ version: 1, entries: [entry({ date: "" })] }))
  assert.equal(parsed.entries[0]?.date, "")
})

test("start-of-year import placeholder dates count as missing date", () => {
  assert.equal(isPlaceholderLedgerDate("2026-01-01"), true)
  assert.equal(isPlaceholderLedgerDate("2025-01-01"), true)
  assert.equal(isPlaceholderLedgerDate("2026-01-02"), false)
  assert.equal(isPlaceholderLedgerDate(""), false)
  assert.equal(isMissingLedgerDate("2026-01-01"), true)
  assert.equal(isMissingLedgerDate("2026-12-01"), false)

  const entries = [
    entry(),
    entry({ id: "p1", date: "2026-01-01" }),
    entry({ id: "p2", date: "2025-01-01", category: "" }),
    entry({ id: "real", date: "2026-01-02" }),
  ]
  assert.deepEqual(countLedgerDataQualityIssues(entries), {
    missingDate: 2,
    missingCategory: 1,
    affectedEntries: 2,
  })
  // Counting never rewrites the stored placeholder date.
  assert.equal(entries[1]?.date, "2026-01-01")
  const parsed = parseLedgerData(JSON.stringify({ version: 1, entries: [entry({ date: "2026-01-01" })] }))
  assert.equal(parsed.entries[0]?.date, "2026-01-01")
})
