"use client"

import { useEffect } from "react"
import { shouldRegisterServiceWorker } from "@/lib/pwa/app-context"

/**
 * Registers the offline service worker (public/sw.js) in production.
 * Renders nothing. Registration failures are non-fatal — the app
 * simply behaves as a normal online web app without the SW cache.
 */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    const supported = "serviceWorker" in navigator
    if (
      !shouldRegisterServiceWorker({
        nodeEnv: process.env.NODE_ENV,
        hasServiceWorkerSupport: supported,
      })
    ) {
      return
    }
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Offline support is best-effort; never surface this to the user.
    })
  }, [])
  return null
}
