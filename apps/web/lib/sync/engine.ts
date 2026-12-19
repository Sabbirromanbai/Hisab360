import { authClient } from "@/lib/auth-client"
import {
  LEDGER_STORAGE_KEY,
  loadLedgerData,
  saveLedgerData,
} from "@/lib/ledger/storage"
import type { LedgerData } from "@/lib/ledger/types"
import { initialShamitiData } from "@/lib/shamiti/source-2026"
import {
  SHAMITI_STORAGE_KEY,
  loadShamitiData,
  saveShamitiData,
} from "@/lib/shamiti/storage"
import type { ShamitiData } from "@/lib/shamiti/types"
import {
  TRADING_STORAGE_KEY,
  loadTradingData,
  saveTradingData,
} from "@/lib/trading/storage"
import type { TradingData } from "@/lib/trading/types"
import { decideSync, type SyncDecision } from "@/lib/sync/decide"
import {
  hashSyncContent,
  loadSyncMeta,
  recordCheckedAt,
  PRE_SYNC_BACKUP_PREFIX,
  recordSyncedAt,
  saveSyncMeta,
  SYNC_MODULES,
  type SyncModule,
} from "@/lib/sync/meta"

/**
 * Cloud-sync engine (client-side). Offline-first: LocalStorage stays the
 * working copy and the app behaves exactly as before when signed out or
 * offline. When a session exists:
 *  - on load, each module is reconciled with its server copy using the
 *    newest-wins rule in decide.ts (local-only data is pushed — that push
 *    is the LocalStorage -> cloud migration on first sign-in);
 *  - before a pull replaces local data, the previous local value is kept
 *    under a pre-sync backup key in LocalStorage;
 *  - every later local save is pushed (debounced by the sync provider).
 */

type StoragePort = Pick<Storage, "getItem" | "setItem">

type LocalCopy = { data: unknown; raw: string | null }

type Adapter = {
  storageKey: string
  /** True when the module has meaningful local data even without a raw
   *  storage value (Shamiti falls back to the 2026 workbook source). */
  seedCountsAsData: boolean
  readLocal: (storage: StoragePort) => LocalCopy | null
  writeLocal: (storage: StoragePort, data: unknown) => void
}

const adapters: Record<SyncModule, Adapter> = {
  shamiti: {
    storageKey: SHAMITI_STORAGE_KEY,
    seedCountsAsData: true,
    readLocal(storage) {
      try {
        const data = loadShamitiData(storage, initialShamitiData)
        return { data, raw: storage.getItem(SHAMITI_STORAGE_KEY) }
      } catch {
        return null
      }
    },
    writeLocal(storage, data) {
      saveShamitiData(storage, data as ShamitiData)
    },
  },
  trading: {
    storageKey: TRADING_STORAGE_KEY,
    seedCountsAsData: false,
    readLocal(storage) {
      try {
        const data = loadTradingData(storage)
        return { data, raw: storage.getItem(TRADING_STORAGE_KEY) }
      } catch {
        return null
      }
    },
    writeLocal(storage, data) {
      saveTradingData(storage, data as TradingData)
    },
  },
  ledger: {
    storageKey: LEDGER_STORAGE_KEY,
    seedCountsAsData: false,
    readLocal(storage) {
      try {
        const data = loadLedgerData(storage)
        return { data, raw: storage.getItem(LEDGER_STORAGE_KEY) }
      } catch {
        return null
      }
    },
    writeLocal(storage, data) {
      saveLedgerData(storage, data as LedgerData)
    },
  },
}

export type ServerCopy = { data: unknown; updatedAt: string } | null

async function fetchServerCopy(module: SyncModule): Promise<ServerCopy> {
  const response = await fetch(`/api/data/${module}`, {
    headers: { accept: "application/json" },
  })
  if (!response.ok) {
    throw new Error(`Sync download failed (${response.status})`)
  }
  const body: unknown = await response.json()
  if (
    typeof body !== "object" ||
    body === null ||
    !("data" in body) ||
    (body as { data: unknown }).data === null
  ) {
    return null
  }
  const record = body as { data: unknown; updatedAt?: unknown }
  return {
    data: record.data,
    updatedAt:
      typeof record.updatedAt === "string"
        ? record.updatedAt
        : new Date(0).toISOString(),
  }
}

async function putServerCopy(module: SyncModule, data: unknown): Promise<string> {
  const response = await fetch(`/api/data/${module}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ data }),
  })
  if (!response.ok) {
    throw new Error(`Sync upload failed (${response.status})`)
  }
  const body: unknown = await response.json()
  const updatedAt =
    typeof body === "object" &&
    body !== null &&
    typeof (body as { updatedAt?: unknown }).updatedAt === "string"
      ? (body as { updatedAt: string }).updatedAt
      : new Date().toISOString()
  return updatedAt
}

function serializedLocal(copy: LocalCopy): string {
  return copy.raw ?? JSON.stringify(copy.data)
}

export async function pushModule(
  storage: StoragePort,
  module: SyncModule,
): Promise<boolean> {
  const adapter = adapters[module]
  const local = adapter.readLocal(storage)
  if (!local) return false
  const updatedAt = await putServerCopy(module, local.data)
  const meta = loadSyncMeta(storage, module)
  saveSyncMeta(storage, module, {
    localUpdatedAt: Date.parse(updatedAt) || Date.now(),
    lastSyncedHash: hashSyncContent(serializedLocal(local)),
  })
  const now = new Date().toISOString()
  recordSyncedAt(storage, now)
  recordCheckedAt(storage, now)
  return true
}

export async function syncModule(
  storage: StoragePort,
  module: SyncModule,
): Promise<SyncDecision | "error"> {
  const adapter = adapters[module]
  const local = adapter.readLocal(storage)
  if (!local) return "error"

  let server: ServerCopy
  try {
    server = await fetchServerCopy(module)
  } catch {
    return "error"
  }

  const meta = loadSyncMeta(storage, module)
  const serverUpdatedAt = server ? Date.parse(server.updatedAt) || 0 : null
  let localUpdatedAt = meta.localUpdatedAt

  // A raw LocalStorage write that bypassed the module save functions
  // (for example a backup restore) changes the content without bumping
  // the timestamp. If the content no longer matches the last synced
  // hash, treat the local copy as just-changed so it is not overwritten.
  const localHash = hashSyncContent(serializedLocal(local))
  if (
    meta.lastSyncedHash !== null &&
    meta.lastSyncedHash !== localHash &&
    (serverUpdatedAt === null || localUpdatedAt <= serverUpdatedAt)
  ) {
    localUpdatedAt = Date.now()
    saveSyncMeta(storage, module, { localUpdatedAt, lastSyncedHash: meta.lastSyncedHash })
  }

  const decision = decideSync({
    hasLocalData: local.raw !== null || adapter.seedCountsAsData,
    hasServerData: server !== null,
    localUpdatedAt,
    serverUpdatedAt,
  })

  try {
    if (decision === "push") {
      await pushModule(storage, module)
    } else if (decision === "pull" && server) {
      // Keep the previous local value before replacing it.
      if (local.raw !== null) {
        try {
          storage.setItem(`${PRE_SYNC_BACKUP_PREFIX}${module}`, local.raw)
        } catch {
          // Backup is best-effort; the pull itself is still valid.
        }
      }
      adapter.writeLocal(storage, server.data)
      const after = adapter.readLocal(storage)
      saveSyncMeta(storage, module, {
        localUpdatedAt: serverUpdatedAt ?? 0,
        lastSyncedHash: after
          ? hashSyncContent(serializedLocal(after))
          : meta.lastSyncedHash,
      })
      recordSyncedAt(storage, new Date().toISOString())
    }
  } catch {
    return "error"
  }
  return decision
}

export async function syncAllModules(
  storage: StoragePort,
): Promise<Record<SyncModule, SyncDecision | "error">> {
  const results = {} as Record<SyncModule, SyncDecision | "error">
  for (const module of SYNC_MODULES) {
    results[module] = await syncModule(storage, module)
  }
  // A completed check with no errors means local == server as of now,
  // even when every decision was "none" (nothing to push/pull). Refresh
  // both display times so the UI never shows a stale time after a check.
  // On any error, leave the times untouched: never claim a fresh sync.
  if (!Object.values(results).includes("error")) {
    const now = new Date().toISOString()
    recordCheckedAt(storage, now)
    recordSyncedAt(storage, now)
  }
  return results
}

/**
 * Content hash of a module's current local copy (null when the local
 * copy cannot be read). The sync provider polls this to notice local
 * saves — from any code path — without the module storage layer needing
 * sync hooks.
 */
export function readLocalHash(
  storage: StoragePort,
  module: SyncModule,
): string | null {
  const local = adapters[module].readLocal(storage)
  if (!local) return null
  return hashSyncContent(serializedLocal(local))
}

/** Record that a module's local content just changed (bumps its
 *  timestamp so the newest-wins rule treats it as the latest copy). */
export function noteLocalChange(storage: StoragePort, module: SyncModule) {
  const meta = loadSyncMeta(storage, module)
  saveSyncMeta(storage, module, {
    localUpdatedAt: Date.now(),
    lastSyncedHash: meta.lastSyncedHash,
  })
}

export async function getSessionUser(): Promise<{
  id: string
  email: string
} | null> {
  try {
    const { data } = await authClient.getSession()
    if (!data?.user) return null
    return { id: data.user.id, email: data.user.email }
  } catch {
    return null
  }
}
