import {
  LEDGER_STORAGE_KEY,
  parseLedgerData,
  saveLedgerData,
} from "@/lib/ledger/storage"
import type { LedgerData } from "@/lib/ledger/types"

export const LEDGER_BACKUP_FORMAT = "hisab360.ledger.backup"
export const LEDGER_BACKUP_VERSION = 1
export const LEDGER_BACKUP_MAX_BYTES = 5 * 1024 * 1024

type LedgerBackup = {
  format: typeof LEDGER_BACKUP_FORMAT
  version: typeof LEDGER_BACKUP_VERSION
  app: "HISAB360"
  module: "BL Ledger"
  storageVersion: 1
  exportedAt: string
  data: LedgerData
}

export type LedgerRestoreStorage = {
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

export function cloneLedgerData(data: LedgerData): LedgerData {
  return {
    version: 1,
    entries: data.entries.map((entry) => ({ ...entry })),
  }
}

function validateLedgerData(value: unknown): LedgerData {
  // Reuse the storage validator so a backup can never contain data the
  // ledger itself would reject (bad amounts/dates, duplicate ids, ...).
  return parseLedgerData(JSON.stringify(value))
}

export function serializeLedgerBackup(
  data: LedgerData,
  exportedAt = new Date().toISOString(),
): string {
  try {
    validateLedgerData(data)
  } catch {
    throw new Error("Ledger data is invalid and could not be backed up.")
  }

  if (!isIsoTimestamp(exportedAt)) {
    throw new Error("Backup timestamp must be a valid ISO date and time.")
  }

  const backup: LedgerBackup = {
    format: LEDGER_BACKUP_FORMAT,
    version: LEDGER_BACKUP_VERSION,
    app: "HISAB360",
    module: "BL Ledger",
    storageVersion: 1,
    exportedAt,
    data: cloneLedgerData(data),
  }

  return `${JSON.stringify(backup, null, 2)}\n`
}

export function parseLedgerBackup(serialized: string): LedgerData {
  let value: unknown
  try {
    value = JSON.parse(serialized)
  } catch {
    throw new Error("The selected file is not valid JSON.")
  }

  if (!isObject(value)) {
    throw new Error("The selected file is not a HISAB360 Ledger backup.")
  }

  if (value.format !== LEDGER_BACKUP_FORMAT) {
    throw new Error("The selected file is not a HISAB360 Ledger backup.")
  }

  if (value.version !== LEDGER_BACKUP_VERSION) {
    throw new Error("This Ledger backup version is not supported.")
  }

  if (
    value.app !== "HISAB360" ||
    value.module !== "BL Ledger" ||
    value.storageVersion !== 1 ||
    !isIsoTimestamp(value.exportedAt)
  ) {
    throw new Error("The backup metadata is incomplete or invalid.")
  }

  try {
    return cloneLedgerData(validateLedgerData(value.data))
  } catch {
    throw new Error("The backup data is invalid.")
  }
}

export function serializeLedgerRawStorageSnapshot(
  rawStorageValue: string,
  exportedAt = new Date().toISOString(),
): string {
  if (!isIsoTimestamp(exportedAt)) {
    throw new Error("Backup timestamp must be a valid ISO date and time.")
  }

  return `${JSON.stringify(
    {
      format: "hisab360.ledger.raw-storage-snapshot",
      version: 1,
      app: "HISAB360",
      module: "BL Ledger",
      storageKey: LEDGER_STORAGE_KEY,
      exportedAt,
      rawStorageValue,
    },
    null,
    2,
  )}\n`
}

export function restoreLedgerBackup(
  storage: LedgerRestoreStorage,
  serialized: string,
  expectedCurrentValue?: string | null,
): LedgerData {
  const restoredData = parseLedgerBackup(serialized)
  let previousValue: string | null

  try {
    previousValue = storage.getItem(LEDGER_STORAGE_KEY)
  } catch {
    throw new Error("Saved Ledger data could not be read; restore was cancelled.")
  }

  if (
    expectedCurrentValue !== undefined &&
    previousValue !== expectedCurrentValue
  ) {
    throw new Error(
      "Saved Ledger data changed during confirmation. Restore was cancelled; review the current data and try again.",
    )
  }

  try {
    saveLedgerData(storage, restoredData)
  } catch {
    let previousValueRestored = false
    try {
      if (previousValue === null) {
        storage.removeItem(LEDGER_STORAGE_KEY)
      } else {
        storage.setItem(LEDGER_STORAGE_KEY, previousValue)
      }
    } catch {
      // Fall through to the verification read below.
    }

    try {
      previousValueRestored =
        storage.getItem(LEDGER_STORAGE_KEY) === previousValue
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

  return cloneLedgerData(restoredData)
}
