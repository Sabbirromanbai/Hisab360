import type { LedgerData, LedgerEntry } from "@/lib/ledger/types"

export const LEDGER_STORAGE_KEY = "hisab360:ledger:v1"

type StoragePort = Pick<Storage, "getItem" | "setItem">

export function createEmptyLedgerData(): LedgerData {
  return { version: 1, entries: [] }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isSafeAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
}

function isEntry(value: unknown): value is LedgerEntry {
  if (!isRecord(value)) return false
  return (
    typeof value.id === "string" &&
    typeof value.date === "string" &&
    // An empty date means "missing" in older/imported records. Keep the
    // entry (never invent a date); the UI shows a data-quality warning.
    (value.date === "" || /^\d{4}-\d{2}-\d{2}$/.test(value.date)) &&
    typeof value.description === "string" &&
    typeof value.category === "string" &&
    (value.direction === "in" || value.direction === "out") &&
    isSafeAmount(value.amount) &&
    typeof value.notes === "string" &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string"
  )
}

export function parseLedgerData(raw: string): LedgerData {
  const value: unknown = JSON.parse(raw)
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.entries)) {
    throw new Error("Unsupported ledger data.")
  }

  const ids = new Set<string>()
  for (const entry of value.entries) {
    if (!isEntry(entry) || ids.has(entry.id)) {
      throw new Error("Saved ledger data contains an invalid or duplicate record.")
    }
    ids.add(entry.id)
  }

  return { version: 1, entries: value.entries }
}

export function loadLedgerData(storage: StoragePort): LedgerData {
  const raw = storage.getItem(LEDGER_STORAGE_KEY)
  if (raw === null) return createEmptyLedgerData()
  return parseLedgerData(raw)
}

export function saveLedgerData(storage: StoragePort, data: LedgerData): void {
  storage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(data))
}
