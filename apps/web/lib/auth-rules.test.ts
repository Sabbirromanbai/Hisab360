import assert from "node:assert/strict"
import test from "node:test"
import { canRegister } from "@/lib/auth-rules"

test("registration is open only while no user exists (single-owner rule)", () => {
  assert.equal(canRegister(0), true)
  assert.equal(canRegister(1), false)
  assert.equal(canRegister(2), false)
  assert.equal(canRegister(100), false)
})

test("registration stays closed for invalid counts", () => {
  assert.equal(canRegister(-1), false)
  assert.equal(canRegister(0.5), false)
  assert.equal(canRegister(Number.NaN), false)
})
