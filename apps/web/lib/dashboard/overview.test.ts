import assert from "node:assert/strict"
import test from "node:test"
import { formatOverviewMoney, loadOverviewData } from "@/lib/dashboard/overview"
import { initialShamitiData } from "@/lib/shamiti/source-2026"
import { TRADING_STORAGE_KEY } from "@/lib/trading/storage"
import { LEDGER_STORAGE_KEY } from "@/lib/ledger/storage"

class MemoryStorage implements Storage {
  private values = new Map<string, string>()
  get length() { return this.values.size }
  clear() { this.values.clear() }
  getItem(key: string) { return this.values.get(key) ?? null }
  key(index: number) { return Array.from(this.values.keys())[index] ?? null }
  removeItem(key: string) { this.values.delete(key) }
  setItem(key: string, value: string) { this.values.set(key, value) }
}

test("overview starts at zero for trading and ledger with real Shamiti source totals", () => {
  const overview = loadOverviewData(new MemoryStorage(), initialShamitiData)
  assert.equal(overview.ledgerBalance, 0)
  assert.equal(overview.tradingSales, 0)
  assert.equal(overview.tradingPurchases, 0)
  assert.equal(overview.tradingCount, 0)
  assert.equal(overview.statuses.trading, "empty")
  assert.equal(overview.statuses.ledger, "empty")
  assert.equal(overview.activities.length, 0)
  assert.equal(overview.shamitiRecords, initialShamitiData.records.length)
})

test("overview aggregates saved trading and ledger data without mixing Shamiti", () => {
  const storage = new MemoryStorage()
  storage.setItem(TRADING_STORAGE_KEY, JSON.stringify({
    version: 1,
    data: {
      products: [],
      parties: [],
      purchases: [],
      sales: [{
        id: "sale-1",
        customerId: null,
        date: "2026-12-01",
        reference: "S-1",
        notes: "",
        items: [{ productId: "missing", quantity: 1, unitPrice: 5000 }],
        createdAt: "2026-12-01T10:00:00.000Z",
      }],
      expenses: [],
      payments: [],
    },
  }))
  storage.setItem(LEDGER_STORAGE_KEY, JSON.stringify({
    version: 1,
    entries: [
      {
        id: "ledger-1",
        date: "2026-12-01",
        description: "Cash received",
        category: "Sales",
        direction: "in",
        amount: 12500,
        notes: "",
        createdAt: "2026-12-01T11:00:00.000Z",
        updatedAt: "2026-12-01T11:00:00.000Z",
      },
    ],
  }))

  const overview = loadOverviewData(storage, initialShamitiData)
  assert.equal(overview.statuses.trading, "error")
  assert.equal(overview.statuses.ledger, "loaded")
  assert.equal(overview.ledgerBalance, 12500)
  assert.equal(overview.activities.some((item) => item.id === "ledger-ledger-1"), true)
})

test("overview formats real BDT values", () => {
  assert.equal(formatOverviewMoney(125050, "en"), "৳ 1,250.50")
  assert.equal(formatOverviewMoney(125050, "bn"), "৳ ১,২৫০.৫০")
})

test("overview money keeps the minus sign on a negative balance", () => {
  assert.equal(formatOverviewMoney(-15000, "en"), "−৳ 150.00")
})
