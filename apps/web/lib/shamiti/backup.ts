import {
  cloneShamitiData,
  isValidShamitiData,
  saveShamitiData,
  SHAMITI_STORAGE_KEY,
} from "./storage"
import type { ShamitiData } from "./types"

export const SHAMITI_BACKUP_FORMAT = "hisab360.shamiti.backup"
export const SHAMITI_BACKUP_VERSION = 1
export const SHAMITI_BACKUP_MAX_BYTES = 5 * 1024 * 1024

type ShamitiBackup = {
  format: typeof SHAMITI_BACKUP_FORMAT
  version: typeof SHAMITI_BACKUP_VERSION
  app: "HISAB360"
  module: "Shamiti 2026"
  storageVersion: 1
  exportedAt: string
  data: ShamitiData
}

export type ShamitiRestoreStorage = {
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

export function serializeShamitiBackup(
  data: ShamitiData,
  source: ShamitiData,
  exportedAt = new Date().toISOString(),
): string {
  if (!isValidShamitiData(data, source)) {
    throw new Error("Shamiti data is invalid and could not be backed up.")
  }

  if (!isIsoTimestamp(exportedAt)) {
    throw new Error("Backup timestamp must be a valid ISO date and time.")
  }

  const backup: ShamitiBackup = {
    format: SHAMITI_BACKUP_FORMAT,
    version: SHAMITI_BACKUP_VERSION,
    app: "HISAB360",
    module: "Shamiti 2026",
    storageVersion: 1,
    exportedAt,
    data: cloneShamitiData(data),
  }

  return `${JSON.stringify(backup, null, 2)}\n`
}

export function parseShamitiBackup(
  serialized: string,
  source: ShamitiData,
): ShamitiData {
  let value: unknown
  try {
    value = JSON.parse(serialized)
  } catch {
    throw new Error("The selected file is not valid JSON.")
  }

  if (!isObject(value)) {
    throw new Error("The selected file is not a HISAB360 Shamiti backup.")
  }

  if (value.format !== SHAMITI_BACKUP_FORMAT) {
    throw new Error("The selected file is not a HISAB360 Shamiti backup.")
  }

  if (value.version !== SHAMITI_BACKUP_VERSION) {
    throw new Error("This Shamiti backup version is not supported.")
  }

  if (
    value.app !== "HISAB360" ||
    value.module !== "Shamiti 2026" ||
    value.storageVersion !== 1 ||
    !isIsoTimestamp(value.exportedAt)
  ) {
    throw new Error("The backup metadata is incomplete or invalid.")
  }

  if (!isValidShamitiData(value.data, source)) {
    throw new Error(
      "The backup data is invalid or does not match the Shamiti 2026 workbook.",
    )
  }

  return cloneShamitiData(value.data)
}

export function serializeRawStorageSnapshot(
  rawStorageValue: string,
  exportedAt = new Date().toISOString(),
): string {
  if (!isIsoTimestamp(exportedAt)) {
    throw new Error("Backup timestamp must be a valid ISO date and time.")
  }

  return `${JSON.stringify(
    {
      format: "hisab360.shamiti.raw-storage-snapshot",
      version: 1,
      app: "HISAB360",
      module: "Shamiti 2026",
      storageKey: SHAMITI_STORAGE_KEY,
      exportedAt,
      rawStorageValue,
    },
    null,
    2,
  )}\n`
}

export function restoreShamitiBackup(
  storage: ShamitiRestoreStorage,
  serialized: string,
  source: ShamitiData,
  expectedCurrentValue?: string | null,
): ShamitiData {
  const restoredData = parseShamitiBackup(serialized, source)
  let previousValue: string | null

  try {
    previousValue = storage.getItem(SHAMITI_STORAGE_KEY)
  } catch {
    throw new Error("Saved Shamiti data could not be read; restore was cancelled.")
  }

  if (
    expectedCurrentValue !== undefined &&
    previousValue !== expectedCurrentValue
  ) {
    throw new Error(
      "Saved Shamiti data changed during confirmation. Restore was cancelled; review the current data and try again.",
    )
  }

  try {
    saveShamitiData(storage, restoredData)
  } catch {
    let previousValueRestored = false
    try {
      if (previousValue === null) {
        storage.removeItem(SHAMITI_STORAGE_KEY)
      } else {
        storage.setItem(SHAMITI_STORAGE_KEY, previousValue)
      }
    } catch {
      try {
        previousValueRestored =
          storage.getItem(SHAMITI_STORAGE_KEY) === previousValue
      } catch {
        previousValueRestored = false
      }
    }

    if (!previousValueRestored) {
      try {
        previousValueRestored =
          storage.getItem(SHAMITI_STORAGE_KEY) === previousValue
      } catch {
        previousValueRestored = false
      }
    }

    if (!previousValueRestored) {
      throw new Error(
        "Restore failed and the previous saved data could not be verified. Do not retry until storage is available.",
      )
    }

    throw new Error("Restore failed. The previous saved data was preserved.")
  }

  return cloneShamitiData(restoredData)
}
