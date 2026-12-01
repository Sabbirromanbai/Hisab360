import assert from "node:assert/strict"
import test from "node:test"
import {
  calculateStock,
  summarizeTrading,
  transactionTotal,
} from "./calculations"
import { parseMoneyInput, parseQuantityInput } from "./money"
import {
  createEmptyTradingData,
  isValidTradingData,
  loadTradingData,
  saveTradingData,
  TRADING_STORAGE_KEY,
} from "./storage"
import type {
  Purchase,
  TradingData,
  TradingParty,
  TradingProduct,
  Sale,
} from "./types"

const createdAt = "2026-12-01T10:00:00.000Z"
const product: TradingProduct = {
  id: "product-1",
  name: "Rice",
  sku: "R-01",
  unit: "bag",
  openingStock: 10,
  reorderLevel: 2,
  purchasePrice: 12500,
  salePrice: 15000,
  active: true,
  createdAt,
  updatedAt: createdAt,
}
const supplier: TradingParty = {
  id: "supplier-1",
  kind: "supplier",
  name: "Local Supplier",
  phone: "",
  email: "",
  address: "",
  active: true,
  createdAt,
  updatedAt: createdAt,
}
const purchase: Purchase = {
  id: "purchase-1",
  supplierId: supplier.id,
  date: "2026-12-01",
  reference: "",
  notes: "",
  items: [{ productId: product.id, quantity: 5, unitPrice: 12000 }],
  createdAt,
}
const sale: Sale = {
  id: "sale-1",
  customerId: null,
  date: "2026-12-01",
  reference: "",
  notes: "",
  items: [{ productId: product.id, quantity: 3, unitPrice: 15000 }],
  createdAt,
}

function createData(): TradingData {
  return {
    ...createEmptyTradingData(),
    products: [product],
    parties: [supplier],
    purchases: [purchase],
    sales: [sale],
  }
}

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  }
}

test("parses money and quantities without floating-point values", () => {
  assert.equal(parseMoneyInput("1234.56"), 123456)
  assert.equal(parseQuantityInput("12"), 12)
  assert.throws(() => parseMoneyInput("1.234"), /invalid-amount/)
  assert.throws(() => parseQuantityInput("1.5"), /invalid-quantity/)
})

test("calculates transaction totals and stock from recorded movements", () => {
  const data = createData()
  assert.equal(transactionTotal(sale.items), 45000)
  assert.equal(calculateStock(data, product.id), 12)
})

test("summarizes only the selected month without claiming profit", () => {
  const data = createData()
  data.expenses.push({
    id: "expense-1",
    category: "Rent",
    amount: 10000,
    date: "2026-12-01",
    notes: "",
    createdAt,
  })
  const summary = summarizeTrading(data, "2026-12")
  assert.equal(summary.sales, 45000)
  assert.equal(summary.purchases, 60000)
  assert.equal(summary.expenses, 10000)
  assert.equal(summary.salesCount, 1)
  assert.equal(summary.lowStockProducts, 0)
})

test("rejects missing relationships, duplicate IDs, and oversold stock", () => {
  const missingSupplier = createData()
  missingSupplier.parties = []
  assert.equal(isValidTradingData(missingSupplier), false)

  const duplicateIds = createData()
  duplicateIds.parties[0] = { ...supplier, id: product.id }
  assert.equal(isValidTradingData(duplicateIds), false)

  const oversold = createData()
  oversold.sales[0] = {
    ...sale,
    items: [{ productId: product.id, quantity: 16, unitPrice: 15000 }],
  }
  assert.equal(isValidTradingData(oversold), false)
})

test("preserves separate records with duplicate contact names", () => {
  const data = createData()
  data.parties.push({
    ...supplier,
    id: "supplier-2",
  })
  assert.equal(isValidTradingData(data), true)
  assert.equal(data.parties.length, 2)
})

test("round-trips persisted data and rejects corrupt data without overwriting", () => {
  const storage = memoryStorage()
  const data = createData()
  saveTradingData(storage, data)
  assert.deepEqual(loadTradingData(storage), data)

  storage.setItem(TRADING_STORAGE_KEY, "{invalid")
  assert.throws(() => loadTradingData(storage), /invalid-json/)
  assert.equal(storage.getItem(TRADING_STORAGE_KEY), "{invalid")
})

test("starts with empty data and rejects unsupported versions", () => {
  const storage = memoryStorage()
  assert.deepEqual(loadTradingData(storage), createEmptyTradingData())
  storage.setItem(TRADING_STORAGE_KEY, JSON.stringify({ version: 2, data: {} }))
  assert.throws(() => loadTradingData(storage), /unsupported-version/)
})
