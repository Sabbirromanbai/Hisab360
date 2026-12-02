"use client"

import { useEffect, useState } from "react"
import Hisab360Logo from "@/components/brand/hisab360-logo"
import { useLanguage } from "@/components/language-provider"
import {
  decideSplash,
  SPLASH_SESSION_KEY,
} from "@/lib/pwa/app-context"

/** Hard cap: the splash can never trap the user, whatever fails. */
const HARD_TIMEOUT_MS = 3200
const FADE_MS = 450

declare global {
  interface Window {
    Capacitor?: unknown
  }
}

/**
 * Animated launch splash for the installed PWA / Capacitor app.
 * Shows once per launch session, only in app context — a normal
 * browser visit never sees it. CSS keyframes only; reduced-motion
 * users get the brief static variant decided in lib/pwa.
 */
export default function AppSplash() {
  const { t } = useLanguage()
  const [visible, setVisible] = useState(false)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    let alreadyShown = false
    try {
      alreadyShown = window.sessionStorage.getItem(SPLASH_SESSION_KEY) === "1"
    } catch {
      alreadyShown = false
    }
    const decision = decideSplash({
      isStandalone:
        window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: fullscreen)").matches,
      isCapacitor: typeof window.Capacitor !== "undefined",
      alreadyShownThisSession: alreadyShown,
      prefersReducedMotion: window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches,
    })
    if (!decision.show) return
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, "1")
    } catch {
      // Private mode etc. — splash simply shows again next launch.
    }
    setVisible(true)
    const fadeTimer = setTimeout(() => setLeaving(true), decision.durationMs)
    const removeTimer = setTimeout(
      () => setVisible(false),
      decision.durationMs + FADE_MS,
    )
    const hardTimer = setTimeout(() => setVisible(false), HARD_TIMEOUT_MS)
    return () => {
      clearTimeout(fadeTimer)
      clearTimeout(removeTimer)
      clearTimeout(hardTimer)
    }
  }, [])

  if (!visible) return null

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0b1321] text-white transition-opacity duration-500 ${
        leaving ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <style>{`
        @keyframes h360-arc-draw {
          from { stroke-dashoffset: 880; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes h360-logo-in {
          0% { opacity: 0; transform: scale(0.82) translateY(14px); }
          60% { opacity: 1; transform: scale(1.03) translateY(0); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes h360-rise {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .h360-logo-anim { animation: h360-logo-in 900ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        .h360-arc-anim {
          stroke-dasharray: 880;
          stroke-dashoffset: 880;
          animation: h360-arc-draw 1100ms 250ms ease-out both;
        }
        .h360-name-anim { animation: h360-rise 700ms 650ms ease-out both; }
        .h360-tag-anim { animation: h360-rise 700ms 900ms ease-out both; }
        @media (prefers-reduced-motion: reduce) {
          .h360-logo-anim, .h360-arc-anim, .h360-name-anim, .h360-tag-anim {
            animation: none;
            stroke-dashoffset: 0;
          }
        }
      `}</style>
      <div className="h360-logo-anim">
        <Hisab360Logo className="size-28 drop-shadow-[0_18px_40px_rgba(16,185,129,0.25)]" arcClassName="h360-arc-anim" />
      </div>
      <p className="h360-name-anim mt-6 text-3xl font-extrabold tracking-wide">
        HISAB<span className="text-emerald-400">360</span>
      </p>
      <p className="h360-tag-anim mt-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-[#9fb2cc]">
        {t("dashboard.brand.tagline")}
      </p>
    </div>
  )
}
