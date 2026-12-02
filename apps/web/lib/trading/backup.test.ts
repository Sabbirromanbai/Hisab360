import assert from "node:assert/strict"
import test from "node:test"
import {
  parseTradingBackup,
  restoreTradingBackup,
  serializeTradingBackup,
  TRADING_BACKUP_FORMAT,
} from "./backup"
import {
  createEmptyTradingData,
  loadTradingData,
  saveTradingData,
  TRADING_STORAGE_KEY,
} from "./storage"
import type {
  Purchase,
  Sale,
  TradingData,
  TradingParty,
  TradingProduct,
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

function makeStorage(initialValue: string | null = null) {
  let value = initialValue
  let failNextWrite = false
  return {
    getItem: (key: string) => (key === TRADING_STORAGE_KEY ? value : null),
    setItem: (key: string, nextValue: string) => {
      if (key !== TRADING_STORAGE_KEY) return
      if (failNextWrite) {
        failNextWrite = false
        throw new Error("Simulated storage write failure.")
      }
      value = nextValue
    },
    removeItem: (key: string) => {
      if (key === TRADING_STORAGE_KEY) value = null
    },
    read: () => value,
    failNextWrite: () => {
      failNextWrite = true
    },
  }
}

test("trading backup serialization round-trips the complete data", () => {
  const data = createData()
  const serialized = serializeTradingBackup(data, "2026-12-01T12:00:00.000Z")
  const payload = JSON.parse(serialized) as Record<string, unknown>

  assert.equal(payload.format, TRADING_BACKUP_FORMAT)
  assert.equal(payload.module, "Jahangir Trading")
  assert.deepEqual(parseTradingBackup(serialized), data)
})

test("trading backup validation rejects other modules and invalid data", () => {
  const valid = JSON.parse(
    serializeTradingBackup(createData(), "2026-12-01T12:00:00.000Z"),
  ) as Record<string, unknown>

  assert.throws(() => parseTradingBackup("{not json"), /valid JSON/)
  assert.throws(
    () =>
      parseTradingBackup(
        JSON.stringify({ ...valid, format: "hisab360.shamiti.backup" }),
      ),
    /not a HISAB360 Trading backup/,
  )
  assert.throws(
    () =>
      parseTradingBackup(
        JSON.stringify({ ...valid, format: "hisab360.ledger.backup" }),
      ),
    /not a HISAB360 Trading backup/,
  )
  assert.throws(
    () => parseTradingBackup(JSON.stringify({ ...valid, version: 99 })),
    /version is not supported/,
  )

  const invalidData = structuredClone(valid)
  ;(invalidData.data as TradingData).sales[0]!.items[0]!.quantity = 999
  assert.throws(
    () => parseTradingBackup(JSON.stringify(invalidData)),
    /backup data is invalid/,
  )
})

test("trading restore replaces saved data and preserves it on failure", () => {
  const storage = makeStorage()
  saveTradingData(storage, createEmptyTradingData())
  const backup = serializeTradingBackup(
    createData(),
    "2026-12-01T12:00:00.000Z",
  )

  const restored = restoreTradingBackup(storage, backup, storage.read())
  assert.deepEqual(restored, createData())
  assert.deepEqual(loadTradingData(storage), createData())

  const previous = storage.read()
  storage.failNextWrite()
  assert.throws(
    () =>
      restoreTradingBackup(
        storage,
        serializeTradingBackup(
          createEmptyTradingData(),
          "2026-12-01T13:00:00.000Z",
        ),
        previous,
      ),
    /previous saved data was preserved/,
  )
  assert.equal(storage.read(), previous)
})

test("trading restore cancels if storage changes after confirmation", () => {
  const storage = makeStorage()
  saveTradingData(storage, createData())
  const expected = storage.read()
  storage.setItem(TRADING_STORAGE_KEY, "newer value")

  assert.throws(
    () =>
      restoreTradingBackup(
        storage,
        serializeTradingBackup(
          createEmptyTradingData(),
          "2026-12-01T12:00:00.000Z",
        ),
        expected,
      ),
    /changed during confirmation/,
  )
  assert.equal(storage.read(), "newer value")
})
