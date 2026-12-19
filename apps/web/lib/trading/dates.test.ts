import assert from "node:assert/strict"
import test from "node:test"
import { isFutureTradingDate } from "./dates"

test("flags only dates after today as future", () => {
  assert.equal(isFutureTradingDate("2026-12-20", "2026-12-19"), true)
  assert.equal(isFutureTradingDate("2027-01-01", "2026-12-19"), true)
  assert.equal(isFutureTradingDate("2026-12-19", "2026-12-19"), false)
  assert.equal(isFutureTradingDate("2026-12-18", "2026-12-19"), false)
})

test("does not flag empty or malformed dates as future", () => {
  assert.equal(isFutureTradingDate("", "2026-12-19"), false)
  assert.equal(isFutureTradingDate("20-12-2026", "2026-12-19"), false)
  assert.equal(isFutureTradingDate("2026-12-20", ""), false)
})
