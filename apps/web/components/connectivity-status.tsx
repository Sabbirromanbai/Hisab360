"use client"

import { useEffect, useRef, useState } from "react"
import { CloudOff, CloudUpload } from "lucide-react"
import { useLanguage } from "@/components/language-provider"
import { useSync } from "@/components/sync-provider"

/**
 * Slim connectivity banner + reconnect sync trigger.
 *
 * - While offline: a small fixed banner (EN/BN) explains that records
 *   keep saving on this device — the storage layer is LocalStorage
 *   first, so nothing is lost.
 * - When the connection returns: the banner flips to "back online"
 *   briefly and the sync provider is asked to sync immediately
 *   instead of waiting for its next poll.
 */
export default function ConnectivityStatus() {
  const { t } = useLanguage()
  const { syncNow, userEmail } = useSync()
  const [offline, setOffline] = useState(false)
  const [backOnline, setBackOnline] = useState(false)
  const wasOfflineRef = useRef(false)
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    function handleOffline() {
      wasOfflineRef.current = true
      setOffline(true)
      setBackOnline(false)
    }
    function handleOnline() {
      setOffline(false)
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false
        setBackOnline(true)
        // Push/pull right away now that the network is back.
        void syncNow()
        if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
        hideTimerRef.current = setTimeout(() => setBackOnline(false), 4000)
      }
    }
    if (!navigator.onLine) handleOffline()
    window.addEventListener("offline", handleOffline)
    window.addEventListener("online", handleOnline)
    return () => {
      window.removeEventListener("offline", handleOffline)
      window.removeEventListener("online", handleOnline)
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
    }
    // syncNow is stable (useCallback in the provider).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userEmail])

  if (!offline && !backOnline) return null

  return (
    <div
      role="status"
      className={`fixed inset-x-0 bottom-0 z-[90] flex items-center justify-center gap-2 px-4 py-2 text-center text-xs font-semibold text-white shadow-lg ${
        offline ? "bg-[#8a5a12]" : "bg-emerald-700"
      }`}
    >
      {offline ? (
        <>
          <CloudOff aria-hidden="true" className="size-4 shrink-0" />
          <span>{t("pwa.offlineNotice")}</span>
        </>
      ) : (
        <>
          <CloudUpload aria-hidden="true" className="size-4 shrink-0" />
          <span>{t("pwa.backOnlineNotice")}</span>
        </>
      )}
    </div>
  )
}
