import assert from "node:assert/strict"
import test from "node:test"
import { decideSync } from "@/lib/sync/decide"

test("no data on either side: nothing to do", () => {
  assert.equal(
    decideSync({
      hasLocalData: false,
      hasServerData: false,
      localUpdatedAt: 0,
      serverUpdatedAt: null,
    }),
    "none",
  )
})

test("local-only data is pushed (first sign-in migration)", () => {
  assert.equal(
    decideSync({
      hasLocalData: true,
      hasServerData: false,
      localUpdatedAt: 100,
      serverUpdatedAt: null,
    }),
    "push",
  )
})

test("server-only data is pulled", () => {
  assert.equal(
    decideSync({
      hasLocalData: false,
      hasServerData: true,
      localUpdatedAt: 0,
      serverUpdatedAt: 100,
    }),
    "pull",
  )
})

test("newest copy wins when both sides have data", () => {
  assert.equal(
    decideSync({
      hasLocalData: true,
      hasServerData: true,
      localUpdatedAt: 200,
      serverUpdatedAt: 100,
    }),
    "push",
  )
  assert.equal(
    decideSync({
      hasLocalData: true,
      hasServerData: true,
      localUpdatedAt: 100,
      serverUpdatedAt: 200,
    }),
    "pull",
  )
  assert.equal(
    decideSync({
      hasLocalData: true,
      hasServerData: true,
      localUpdatedAt: 100,
      serverUpdatedAt: 100,
    }),
    "none",
  )
})
