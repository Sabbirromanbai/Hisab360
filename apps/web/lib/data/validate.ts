import { parseLedgerData } from "@/lib/ledger/storage"
import { initialShamitiData } from "@/lib/shamiti/source-2026"
import { isValidShamitiData } from "@/lib/shamiti/storage"
import { SYNC_MODULES, type SyncModule } from "@/lib/sync/meta"
import { isValidTradingData } from "@/lib/trading/storage"

/**
 * Server-side payload validation for the cloud data API. This is a pure
 * function (no database, no request objects) so it can be unit-tested
 * directly: a module payload is accepted only if it passes exactly the
 * same validators the LocalStorage layer uses on this device.
 */
export function parseSyncModule(value: string): SyncModule | null {
  return (SYNC_MODULES as readonly string[]).includes(value)
    ? (value as SyncModule)
    : null
}

export type ModuleValidation =
  | { ok: true; data: unknown }
  | { ok: false; error: string }

export function validateModuleData(
  module: SyncModule,
  value: unknown,
): ModuleValidation {
  switch (module) {
    case "shamiti":
      return isValidShamitiData(value, initialShamitiData)
        ? { ok: true, data: value }
        : { ok: false, error: "Invalid Shamiti data." }
    case "trading":
      return isValidTradingData(value)
        ? { ok: true, data: value }
        : { ok: false, error: "Invalid Trading data." }
    case "ledger":
      try {
        // parseLedgerData expects the serialized storage format; it
        // re-checks the version, every entry, and duplicate ids.
        const data = parseLedgerData(JSON.stringify(value))
        return { ok: true, data }
      } catch {
        return { ok: false, error: "Invalid Ledger data." }
      }
  }
}
