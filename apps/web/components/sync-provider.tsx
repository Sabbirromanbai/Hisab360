"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import {
  getSessionUser,
  noteLocalChange,
  pushModule,
  readLocalHash,
  syncAllModules,
} from "@/lib/sync/engine"
import { useLanguage } from "@/components/language-provider"
import {
  loadLastCheckedAt,
  loadLastSyncedAt,
  SYNC_MODULES,
  type SyncModule,
} from "@/lib/sync/meta"

export type SyncStatus =
  | "checking"
  | "signed-out"
  | "syncing"
  | "synced"
  | "error"

export type SyncContextValue = {
  /** True once the initial session check has finished. */
  ready: boolean
  userEmail: string | null
  lastSyncedAt: string | null
  /** Last successful sync check, even when nothing changed. */
  lastCheckedAt: string | null
  syncing: boolean
  /** One clear status used everywhere; never claim synced on failure. */
  status: SyncStatus
  /** Resolves true only when the sync actually finished. */
  syncNow: () => Promise<boolean>
  refreshSession: () => Promise<void>
}

const SyncContext = createContext<SyncContextValue>({
  ready: false,
  userEmail: null,
  lastSyncedAt: null,
  lastCheckedAt: null,
  syncing: false,
  status: "checking",
  syncNow: async () => false,
  refreshSession: async () => {},
})

export function useSync(): SyncContextValue {
  return useContext(SyncContext)
}

const PUSH_DEBOUNCE_MS = 1200
const LOCAL_WATCH_INTERVAL_MS = 2000
/** Don't re-check more often than this on focus/visibility flips. */
const RECHECK_MIN_INTERVAL_MS = 15_000

export default function SyncProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [syncFailed, setSyncFailed] = useState(false)
  const userRef = useRef<{ id: string; email: string } | null>(null)
  const timersRef = useRef<Map<SyncModule, ReturnType<typeof setTimeout>>>(
    new Map(),
  )
  const observedHashesRef = useRef<Map<SyncModule, string | null>>(new Map())
  const syncInFlightRef = useRef(false)
  const lastCheckStartedRef = useRef(0)

  const snapshotLocalHashes = useCallback(() => {
    for (const module of SYNC_MODULES) {
      observedHashesRef.current.set(
        module,
        readLocalHash(window.localStorage, module),
      )
    }
  }, [])

  const runSyncAll = useCallback(async (): Promise<boolean> => {
    if (!userRef.current || syncInFlightRef.current) return false
    syncInFlightRef.current = true
    lastCheckStartedRef.current = Date.now()
    setSyncing(true)
    try {
      const results = await syncAllModules(window.localStorage)
      // Refresh displayed times after every check. On success the engine
      // stamps last-checked/last-synced even when nothing changed, so
      // the time is never stale; on error it leaves them untouched.
      setLastSyncedAt(loadLastSyncedAt(window.localStorage))
      setLastCheckedAt(loadLastCheckedAt(window.localStorage))
      snapshotLocalHashes()
      if (Object.values(results).includes("error")) {
        setSyncFailed(true)
        return false
      }
      // If any module was pulled, the workspaces may already hold the
      // older local copy in React state. Reload once so every screen
      // shows the server copy; the next sync then decides "none", so
      // this cannot loop.
      setSyncFailed(false)
      if (Object.values(results).includes("pull")) {
        window.location.reload()
      }
      return true
    } catch {
      // Offline or server unavailable: local data keeps working, and the
      // status must say so instead of claiming "synced".
      setSyncFailed(true)
      return false
    } finally {
      syncInFlightRef.current = false
      setSyncing(false)
    }
  }, [snapshotLocalHashes])

  const refreshSession = useCallback(async () => {
    const user = await getSessionUser()
    userRef.current = user
    setUserEmail(user?.email ?? null)
    if (user) {
      await runSyncAll()
    }
  }, [runSyncAll])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const user = await getSessionUser()
      if (cancelled) return
      userRef.current = user
      setUserEmail(user?.email ?? null)
      setLastSyncedAt(loadLastSyncedAt(window.localStorage))
      setLastCheckedAt(loadLastCheckedAt(window.localStorage))
      snapshotLocalHashes()
      setReady(true)
      if (user) {
        await runSyncAll()
      }
    })()
    return () => {
      cancelled = true
    }
  }, [runSyncAll, snapshotLocalHashes])

  // Watch for local saves. The provider polls each module's content hash
  // (cheap for these data sizes), so saves made through any path —
  // workspace forms, backup restores, another tab — are noticed without
  // the module storage code needing sync hooks. A noticed change bumps
  // the module timestamp and schedules a debounced push.
  useEffect(() => {
    function schedulePush(module: SyncModule) {
      const existing = timersRef.current.get(module)
      if (existing) clearTimeout(existing)
      timersRef.current.set(
        module,
        setTimeout(() => {
          timersRef.current.delete(module)
          void pushModule(window.localStorage, module)
            .then(() => {
              setSyncFailed(false)
              observedHashesRef.current.set(
                module,
                readLocalHash(window.localStorage, module),
              )
              setLastSyncedAt(loadLastSyncedAt(window.localStorage))
              setLastCheckedAt(loadLastCheckedAt(window.localStorage))
            })
            .catch(() => {
              setSyncFailed(true)
              // Will be reconciled again on the next sync.
            })
        }, PUSH_DEBOUNCE_MS),
      )
    }

    const interval = setInterval(() => {
      if (!userRef.current) return
      for (const module of SYNC_MODULES) {
        const current = readLocalHash(window.localStorage, module)
        if (current === null) continue
        const observed = observedHashesRef.current.get(module)
        if (observed !== undefined && observed !== current) {
          observedHashesRef.current.set(module, current)
          noteLocalChange(window.localStorage, module)
          schedulePush(module)
        }
      }
    }, LOCAL_WATCH_INTERVAL_MS)
    return () => {
      clearInterval(interval)
      for (const timer of timersRef.current.values()) clearTimeout(timer)
      timersRef.current.clear()
    }
  }, [])

  // Re-check when the app comes back to the foreground (page load is
  // handled by the initial effect above). Throttled + in-flight guarded
  // in runSyncAll, so tab flips cannot spam the server.
  useEffect(() => {
    function maybeRecheck() {
      if (document.visibilityState !== "visible") return
      if (!userRef.current) return
      if (Date.now() - lastCheckStartedRef.current < RECHECK_MIN_INTERVAL_MS)
        return
      void runSyncAll()
    }
    document.addEventListener("visibilitychange", maybeRecheck)
    window.addEventListener("focus", maybeRecheck)
    window.addEventListener("online", maybeRecheck)
    return () => {
      document.removeEventListener("visibilitychange", maybeRecheck)
      window.removeEventListener("focus", maybeRecheck)
      window.removeEventListener("online", maybeRecheck)
    }
  }, [runSyncAll])

  const syncNow = useCallback(async () => runSyncAll(), [runSyncAll])

  const status: SyncStatus = !ready
    ? "checking"
    : !userEmail
      ? "signed-out"
      : syncing
        ? "syncing"
        : syncFailed
          ? "error"
          : "synced"

  return (
    <SyncContext.Provider
      value={{
        ready,
        userEmail,
        lastSyncedAt,
        lastCheckedAt,
        syncing,
        status,
        syncNow,
        refreshSession,
      }}
    >
      {children}
    </SyncContext.Provider>
  )
}

/**
 * The one sync status shown on the dashboard, ledger and settings:
 * plain words + last synced time (Asia/Dhaka), same everywhere.
 */
export function SyncStatusLine({ className = "" }: { className?: string }) {
  const { t, locale } = useLanguage()
  const { status, lastSyncedAt, lastCheckedAt } = useSync()
  const label =
    status === "checking"
      ? t("sync.statusChecking")
      : status === "signed-out"
        ? t("sync.statusSignedOut")
        : status === "syncing"
          ? t("sync.statusSyncing")
          : status === "error"
            ? t("sync.statusError")
            : t("sync.statusSynced")
  const dot =
    status === "synced"
      ? "bg-emerald-500"
      : status === "syncing" || status === "checking"
        ? "bg-amber-400 animate-pulse"
        : status === "error"
          ? "bg-rose-500"
          : "bg-slate-400"
  const formatTime = (iso: string) =>
    new Date(iso).toLocaleString(locale === "bn" ? "bn-BD" : "en-GB", {
      timeZone: "Asia/Dhaka",
    })
  const lastChecked =
    status !== "signed-out" && lastCheckedAt
      ? locale === "bn"
        ? `শেষ চেক: ${formatTime(lastCheckedAt)}`
        : `Last checked: ${formatTime(lastCheckedAt)}`
      : null
  const lastSynced =
    status !== "signed-out" && lastSyncedAt && lastSyncedAt !== lastCheckedAt
      ? t("sync.lastSynced", { time: formatTime(lastSyncedAt) })
      : !lastChecked && status === "synced"
        ? t("sync.neverSynced")
        : null
  return (
    <p role="status" className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold ${className}`}>
      <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${dot}`} />
      <span>{label}</span>
      {lastChecked ? <span className="font-medium opacity-75">· {lastChecked}</span> : null}
      {lastSynced ? <span className="font-medium opacity-75">· {lastSynced}</span> : null}
    </p>
  )
}
