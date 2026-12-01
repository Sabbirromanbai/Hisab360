import { transactionTotal } from "./calculations"
import { TradingError } from "./errors"
import { multiplyMoney } from "./money"
import type { TradingData, TradingLine, TradingPartyKind } from "./types"

export const TRADING_STORAGE_KEY = "hisab360:jahangir:v1"

type StoragePort = Pick<Storage, "getItem" | "setItem">
type StoredEnvelope = { version: 1; data: TradingData }

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isText(value: unknown): value is string {
  return typeof value === "string"
}

function isNonEmptyText(value: unknown): value is string {
  return isText(value) && value.trim().length > 0
}

function isDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`))
  )
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value))
}

function hasUniqueId(value: unknown, ids: Set<string>): value is string {
  if (!isNonEmptyText(value) || ids.has(value)) {
    return false
  }
  ids.add(value)
  return true
}

function isLine(
  value: unknown,
  productIds: Set<string>,
): value is TradingLine {
  if (!isObject(value)) {
    return false
  }
  try {
    if (
      typeof value.productId !== "string" ||
      !productIds.has(value.productId) ||
      !Number.isSafeInteger(value.quantity) ||
      (value.quantity as number) <= 0 ||
      !Number.isSafeInteger(value.unitPrice) ||
      (value.unitPrice as number) < 0
    ) {
      return false
    }
    multiplyMoney(value.unitPrice as number, value.quantity as number)
    return true
  } catch {
    return false
  }
}

function isTransaction(
  value: unknown,
  ids: Set<string>,
  productIds: Set<string>,
): value is Record<string, unknown> {
  if (
    !isObject(value) ||
    !hasUniqueId(value.id, ids) ||
    !isDate(value.date) ||
    !isText(value.reference) ||
    !isText(value.notes) ||
    !isTimestamp(value.createdAt) ||
    !Array.isArray(value.items) ||
    value.items.length === 0 ||
    !value.items.every((item) => isLine(item, productIds))
  ) {
    return false
  }
  try {
    transactionTotal(value.items)
    return true
  } catch {
    return false
  }
}

function hasNonNegativeStock(
  products: unknown[],
  purchases: unknown[],
  sales: unknown[],
): boolean {
  const stock = new Map<string, number>()

  for (const value of products) {
    if (
      !isObject(value) ||
      typeof value.id !== "string" ||
      typeof value.openingStock !== "number"
    ) {
      return false
    }
    stock.set(value.id, value.openingStock)
  }

  function applyTransactions(
    transactions: unknown[],
    direction: 1 | -1,
  ): boolean {
    for (const value of transactions) {
      if (!isObject(value) || !Array.isArray(value.items)) {
        return false
      }
      for (const line of value.items) {
        if (
          !isObject(line) ||
          typeof line.productId !== "string" ||
          typeof line.quantity !== "number"
        ) {
          return false
        }
        const current = stock.get(line.productId)
        if (current === undefined) {
          return false
        }
        const next = current + direction * line.quantity
        if (!Number.isSafeInteger(next) || next < 0) {
          return false
        }
        stock.set(line.productId, next)
      }
    }
    return true
  }

  return (
    applyTransactions(purchases, 1) &&
    applyTransactions(sales, -1) &&
    [...stock.values()].every((quantity) => quantity >= 0)
  )
}

export function createEmptyTradingData(): TradingData {
  return {
    products: [],
    parties: [],
    purchases: [],
    sales: [],
    expenses: [],
    payments: [],
  }
}

export function isValidTradingData(value: unknown): value is TradingData {
  if (
    !isObject(value) ||
    !Array.isArray(value.products) ||
    !Array.isArray(value.parties) ||
    !Array.isArray(value.purchases) ||
    !Array.isArray(value.sales) ||
    !Array.isArray(value.expenses) ||
    !Array.isArray(value.payments)
  ) {
    return false
  }

  const ids = new Set<string>()
  const products = new Map<string, Record<string, unknown>>()
  for (const product of value.products) {
    if (
      !isObject(product) ||
      !hasUniqueId(product.id, ids) ||
      !isNonEmptyText(product.name) ||
      !isText(product.sku) ||
      !isNonEmptyText(product.unit) ||
      !Number.isSafeInteger(product.openingStock) ||
      (product.openingStock as number) < 0 ||
      !Number.isSafeInteger(product.reorderLevel) ||
      (product.reorderLevel as number) < 0 ||
      !Number.isSafeInteger(product.purchasePrice) ||
      (product.purchasePrice as number) < 0 ||
      !Number.isSafeInteger(product.salePrice) ||
      (product.salePrice as number) < 0 ||
      typeof product.active !== "boolean" ||
      !isTimestamp(product.createdAt) ||
      !isTimestamp(product.updatedAt)
    ) {
      return false
    }
    products.set(product.id as string, product)
  }

  const parties = new Map<string, TradingPartyKind>()
  for (const party of value.parties) {
    if (
      !isObject(party) ||
      !hasUniqueId(party.id, ids) ||
      (party.kind !== "customer" && party.kind !== "supplier") ||
      !isNonEmptyText(party.name) ||
      !isText(party.phone) ||
      !isText(party.email) ||
      !isText(party.address) ||
      typeof party.active !== "boolean" ||
      !isTimestamp(party.createdAt) ||
      !isTimestamp(party.updatedAt)
    ) {
      return false
    }
    parties.set(party.id as string, party.kind)
  }

  const productIds = new Set(products.keys())
  for (const purchase of value.purchases) {
    if (
      !isTransaction(purchase, ids, productIds) ||
      typeof purchase.supplierId !== "string" ||
      parties.get(purchase.supplierId) !== "supplier"
    ) {
      return false
    }
  }
  for (const sale of value.sales) {
    if (
      !isTransaction(sale, ids, productIds) ||
      !(
        sale.customerId === null ||
        (typeof sale.customerId === "string" &&
          parties.get(sale.customerId) === "customer")
      )
    ) {
      return false
    }
  }

  for (const expense of value.expenses) {
    if (
      !isObject(expense) ||
      !hasUniqueId(expense.id, ids) ||
      !isNonEmptyText(expense.category) ||
      !Number.isSafeInteger(expense.amount) ||
      (expense.amount as number) < 0 ||
      !isDate(expense.date) ||
      !isText(expense.notes) ||
      !isTimestamp(expense.createdAt)
    ) {
      return false
    }
  }

  for (const payment of value.payments) {
    if (
      !isObject(payment) ||
      !hasUniqueId(payment.id, ids) ||
      (payment.direction !== "in" && payment.direction !== "out") ||
      !(
        payment.method === "cash" ||
        payment.method === "bank" ||
        payment.method === "mobile"
      ) ||
      !Number.isSafeInteger(payment.amount) ||
      (payment.amount as number) <= 0 ||
      !isDate(payment.date) ||
      !isText(payment.reference) ||
      !isText(payment.notes) ||
      !isTimestamp(payment.createdAt)
    ) {
      return false
    }
    if (payment.partyId !== null) {
      const expectedKind = payment.direction === "in" ? "customer" : "supplier"
      if (
        typeof payment.partyId !== "string" ||
        parties.get(payment.partyId) !== expectedKind
      ) {
        return false
      }
    }
  }

  if (!hasNonNegativeStock(value.products, value.purchases, value.sales)) {
    return false
  }

  return true
}

export function assertValidTradingData(value: unknown): asserts value is TradingData {
  if (!isValidTradingData(value)) {
    throw new TradingError("invalid-data")
  }
}

export function loadTradingData(storage: StoragePort): TradingData {
  let serialized: string | null
  try {
    serialized = storage.getItem(TRADING_STORAGE_KEY)
  } catch {
    throw new TradingError("storage-unavailable")
  }

  if (serialized === null) {
    return createEmptyTradingData()
  }

  let envelope: unknown
  try {
    envelope = JSON.parse(serialized)
  } catch {
    throw new TradingError("invalid-json")
  }

  if (!isObject(envelope) || envelope.version !== 1) {
    throw new TradingError("unsupported-version")
  }
  assertValidTradingData(envelope.data)
  return envelope.data
}

export function saveTradingData(
  storage: StoragePort,
  data: TradingData,
): void {
  assertValidTradingData(data)
  const envelope: StoredEnvelope = { version: 1, data }
  try {
    storage.setItem(TRADING_STORAGE_KEY, JSON.stringify(envelope))
  } catch {
    throw new TradingError("save-failed")
  }
}

export function paymentPartyKind(
  direction: "in" | "out",
): TradingPartyKind {
  return direction === "in" ? "customer" : "supplier"
}
