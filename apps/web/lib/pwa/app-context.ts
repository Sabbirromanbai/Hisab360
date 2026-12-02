/**
 * Pure decisions for the PWA / Android-app shell: when the animated
 * splash shows and how long it stays. Kept free of DOM access so the
 * rules are unit-testable; the splash component gathers the inputs.
 */

export const SPLASH_SESSION_KEY = "hisab360:splash-shown"
export const SPLASH_DURATION_MS = 1900
export const SPLASH_REDUCED_MOTION_MS = 350

export type SplashInputs = {
  /** Running as an installed app: (display-mode: standalone) matched. */
  isStandalone: boolean
  /** Running inside the Capacitor native shell. */
  isCapacitor: boolean
  /** Splash already shown once in this app session. */
  alreadyShownThisSession: boolean
  /** The user prefers reduced motion. */
  prefersReducedMotion: boolean
}

export type SplashDecision = {
  show: boolean
  /** How long the splash stays before fading out. */
  durationMs: number
}

/**
 * The splash is a launch experience for the installed/native app only —
 * a regular browser tab visit goes straight to the app. It shows once
 * per launch session, and reduced-motion users get a brief static
 * version instead of the full animation.
 */
export function decideSplash(inputs: SplashInputs): SplashDecision {
  const inAppContext = inputs.isStandalone || inputs.isCapacitor
  if (!inAppContext || inputs.alreadyShownThisSession) {
    return { show: false, durationMs: 0 }
  }
  return {
    show: true,
    durationMs: inputs.prefersReducedMotion
      ? SPLASH_REDUCED_MOTION_MS
      : SPLASH_DURATION_MS,
  }
}

/**
 * Whether the service worker should be registered: production builds
 * only, and only in a browser context that supports it. (The caller
 * checks `typeof navigator !== "undefined"` / `"serviceWorker" in
 * navigator` — this covers the environment decision.)
 */
export function shouldRegisterServiceWorker(input: {
  nodeEnv: string | undefined
  hasServiceWorkerSupport: boolean
}): boolean {
  return input.nodeEnv === "production" && input.hasServiceWorkerSupport
}
