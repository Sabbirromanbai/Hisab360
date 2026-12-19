/**
 * Local bookkeeping for cloud sync.
 *
 * For every module we store a small meta record in LocalStorage:
 *   hisab360:sync:meta:<module> -> { localUpdatedAt, lastSyncedHash }
 *
 * - `localUpdatedAt` is the last time the module's local content was
 *   seen to change (detected by the sync provider via content hashing,
 *   so saves made through ANY path — workspace forms, backup restores,
 *   another tab — are all picked up without touching the modules'
 *   storage code).
 * - `lastSyncedHash` is the content hash of the copy that was last
 *   successfully exchanged with the server; if the current content hash
 *   differs, the local copy has unsynced changes.
 */

export type SyncModule = "shamiti" | "trading" | "ledger"

export const SYNC_MODULES: readonly SyncModule[] = [
  "shamiti",
  "trading",
  "ledger",
]

export const LAST_SYNCED_AT_KEY = "hisab360:sync:last-synced-at"
export const LAST_CHECKED_AT_KEY = "hisab360:sync:last-checked-at"
export const PRE_SYNC_BACKUP_PREFIX = "hisab360:sync:pre-sync-backup:"

type MetaStorage = Pick<Storage, "getItem" | "setItem">

export type SyncMeta = {
  localUpdatedAt: number
  lastSyncedHash: string | null
}

export function syncMetaKey(module: SyncModule): string {
  return `hisab360:sync:meta:${module}`
}

export function loadSyncMeta(
  storage: MetaStorage,
  module: SyncModule,
): SyncMeta {
  try {
    const raw = storage.getItem(syncMetaKey(module))
    if (!raw) return { localUpdatedAt: 0, lastSyncedHash: null }
    const value: unknown = JSON.parse(raw)
    if (typeof value !== "object" || value === null) {
      return { localUpdatedAt: 0, lastSyncedHash: null }
    }
    const record = value as Record<string, unknown>
    return {
      localUpdatedAt:
        typeof record.localUpdatedAt === "number" &&
        Number.isSafeInteger(record.localUpdatedAt) &&
        record.localUpdatedAt >= 0
          ? record.localUpdatedAt
          : 0,
      lastSyncedHash:
        typeof record.lastSyncedHash === "string"
          ? record.lastSyncedHash
          : null,
    }
  } catch {
    return { localUpdatedAt: 0, lastSyncedHash: null }
  }
}

export function saveSyncMeta(
  storage: MetaStorage,
  module: SyncModule,
  meta: SyncMeta,
): void {
  try {
    storage.setItem(syncMetaKey(module), JSON.stringify(meta))
  } catch {
    // Storage full/blocked: sync bookkeeping is best-effort; the module
    // data itself is stored separately by the module's own save code.
  }
}

/** Small stable content hash (FNV-1a) used to spot local changes. */
export function hashSyncContent(value: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16)
}

export function loadLastSyncedAt(storage: MetaStorage): string | null {
  try {
    return storage.getItem(LAST_SYNCED_AT_KEY)
  } catch {
    return null
  }
}

export function recordSyncedAt(storage: MetaStorage, isoTimestamp: string) {
  try {
    storage.setItem(LAST_SYNCED_AT_KEY, isoTimestamp)
  } catch {
    // Best-effort display value only.
  }
}

export function loadLastCheckedAt(storage: MetaStorage): string | null {
  try {
    return storage.getItem(LAST_CHECKED_AT_KEY)
  } catch {
    return null
  }
}

export function recordCheckedAt(storage: MetaStorage, isoTimestamp: string) {
  try {
    storage.setItem(LAST_CHECKED_AT_KEY, isoTimestamp)
  } catch {
    // Best-effort display value only.
  }
}
