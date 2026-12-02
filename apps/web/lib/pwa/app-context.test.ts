import assert from "node:assert/strict"
import test from "node:test"
import {
  decideSplash,
  shouldRegisterServiceWorker,
  SPLASH_DURATION_MS,
  SPLASH_REDUCED_MOTION_MS,
} from "@/lib/pwa/app-context"

const base = {
  isStandalone: false,
  isCapacitor: false,
  alreadyShownThisSession: false,
  prefersReducedMotion: false,
}

test("browser tab visit: no splash", () => {
  assert.equal(decideSplash(base).show, false)
})

test("installed PWA launch: splash shows for the full duration", () => {
  const decision = decideSplash({ ...base, isStandalone: true })
  assert.equal(decision.show, true)
  assert.equal(decision.durationMs, SPLASH_DURATION_MS)
})

test("Capacitor shell launch: splash shows", () => {
  assert.equal(decideSplash({ ...base, isCapacitor: true }).show, true)
})

test("splash shows only once per launch session", () => {
  assert.equal(
    decideSplash({ ...base, isStandalone: true, alreadyShownThisSession: true })
      .show,
    false,
  )
})

test("reduced motion: brief static splash", () => {
  const decision = decideSplash({
    ...base,
    isStandalone: true,
    prefersReducedMotion: true,
  })
  assert.equal(decision.show, true)
  assert.equal(decision.durationMs, SPLASH_REDUCED_MOTION_MS)
})

test("service worker registers only in production with support", () => {
  assert.equal(
    shouldRegisterServiceWorker({
      nodeEnv: "production",
      hasServiceWorkerSupport: true,
    }),
    true,
  )
  assert.equal(
    shouldRegisterServiceWorker({
      nodeEnv: "development",
      hasServiceWorkerSupport: true,
    }),
    false,
  )
  assert.equal(
    shouldRegisterServiceWorker({
      nodeEnv: "production",
      hasServiceWorkerSupport: false,
    }),
    false,
  )
})
