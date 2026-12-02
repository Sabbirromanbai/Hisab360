import {
  isValidTradingData,
  saveTradingData,
  TRADING_STORAGE_KEY,
} from "./storage"
import type { TradingData } from "./types"

export const TRADING_BACKUP_FORMAT = "hisab360.trading.backup"
export const TRADING_BACKUP_VERSION = 1
export const TRADING_BACKUP_MAX_BYTES = 5 * 1024 * 1024

type TradingBackup = {
  format: typeof TRADING_BACKUP_FORMAT
  version: typeof TRADING_BACKUP_VERSION
  app: "HISAB360"
  module: "Jahangir Trading"
  storageVersion: 1
  exportedAt: string
  data: TradingData
}

export type TradingRestoreStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== "string") {
    return false
  }

  const timestamp = Date.parse(value)
  return (
    Number.isFinite(timestamp) &&
    new Date(timestamp).toISOString() === value
  )
}

export function cloneTradingData(data: TradingData): TradingData {
  return {
    products: data.products.map((product) => ({ ...product })),
    parties: data.parties.map((party) => ({ ...party })),
    purchases: data.purchases.map((purchase) => ({
      ...purchase,
      items: purchase.items.map((item) => ({ ...item })),
    })),
    sales: data.sales.map((sale) => ({
      ...sale,
      items: sale.items.map((item) => ({ ...item })),
    })),
    expenses: data.expenses.map((expense) => ({ ...expense })),
    payments: data.payments.map((payment) => ({ ...payment })),
  }
}

export function serializeTradingBackup(
  data: TradingData,
  exportedAt = new Date().toISOString(),
): string {
  if (!isValidTradingData(data)) {
    throw new Error("Trading data is invalid and could not be backed up.")
  }

  if (!isIsoTimestamp(exportedAt)) {
    throw new Error("Backup timestamp must be a valid ISO date and time.")
  }

  const backup: TradingBackup = {
    format: TRADING_BACKUP_FORMAT,
    version: TRADING_BACKUP_VERSION,
    app: "HISAB360",
    module: "Jahangir Trading",
    storageVersion: 1,
    exportedAt,
    data: cloneTradingData(data),
  }

  return `${JSON.stringify(backup, null, 2)}\n`
}

export function parseTradingBackup(serialized: string): TradingData {
  let value: unknown
  try {
    value = JSON.parse(serialized)
  } catch {
    throw new Error("The selected file is not valid JSON.")
  }

  if (!isObject(value)) {
    throw new Error("The selected file is not a HISAB360 Trading backup.")
  }

  if (value.format !== TRADING_BACKUP_FORMAT) {
    throw new Error("The selected file is not a HISAB360 Trading backup.")
  }

  if (value.version !== TRADING_BACKUP_VERSION) {
    throw new Error("This Trading backup version is not supported.")
  }

  if (
    value.app !== "HISAB360" ||
    value.module !== "Jahangir Trading" ||
    value.storageVersion !== 1 ||
    !isIsoTimestamp(value.exportedAt)
  ) {
    throw new Error("The backup metadata is incomplete or invalid.")
  }

  if (!isValidTradingData(value.data)) {
    throw new Error("The backup data is invalid.")
  }

  return cloneTradingData(value.data)
}

export function serializeTradingRawStorageSnapshot(
  rawStorageValue: string,
  exportedAt = new Date().toISOString(),
): string {
  if (!isIsoTimestamp(exportedAt)) {
    throw new Error("Backup timestamp must be a valid ISO date and time.")
  }

  return `${JSON.stringify(
    {
      format: "hisab360.trading.raw-storage-snapshot",
      version: 1,
      app: "HISAB360",
      module: "Jahangir Trading",
      storageKey: TRADING_STORAGE_KEY,
      exportedAt,
      rawStorageValue,
    },
    null,
    2,
  )}\n`
}

export function restoreTradingBackup(
  storage: TradingRestoreStorage,
  serialized: string,
  expectedCurrentValue?: string | null,
): TradingData {
  const restoredData = parseTradingBackup(serialized)
  let previousValue: string | null

  try {
    previousValue = storage.getItem(TRADING_STORAGE_KEY)
  } catch {
    throw new Error("Saved Trading data could not be read; restore was cancelled.")
  }

  if (
    expectedCurrentValue !== undefined &&
    previousValue !== expectedCurrentValue
  ) {
    throw new Error(
      "Saved Trading data changed during confirmation. Restore was cancelled; review the current data and try again.",
    )
  }

  try {
    saveTradingData(storage, restoredData)
  } catch {
    let previousValueRestored = false
    try {
      if (previousValue === null) {
        storage.removeItem(TRADING_STORAGE_KEY)
      } else {
        storage.setItem(TRADING_STORAGE_KEY, previousValue)
      }
    } catch {
      // Fall through to the verification read below.
    }

    try {
      previousValueRestored =
        storage.getItem(TRADING_STORAGE_KEY) === previousValue
    } catch {
      previousValueRestored = false
    }

    if (!previousValueRestored) {
      throw new Error(
        "Restore failed and the previous saved data could not be verified. Do not retry until storage is available.",
      )
    }

    throw new Error("Restore failed. The previous saved data was preserved.")
  }

  return cloneTradingData(restoredData)
}
