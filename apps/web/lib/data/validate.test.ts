import assert from "node:assert/strict"
import test from "node:test"
import { parseSyncModule, validateModuleData } from "@/lib/data/validate"
import { createEmptyLedgerData } from "@/lib/ledger/storage"
import type { LedgerData } from "@/lib/ledger/types"
import { initialShamitiData } from "@/lib/shamiti/source-2026"
import { createEmptyTradingData } from "@/lib/trading/storage"

test("only the three known modules are accepted", () => {
  assert.equal(parseSyncModule("shamiti"), "shamiti")
  assert.equal(parseSyncModule("trading"), "trading")
  assert.equal(parseSyncModule("ledger"), "ledger")
  assert.equal(parseSyncModule("users"), null)
  assert.equal(parseSyncModule(""), null)
})

test("valid module payloads pass validation", () => {
  assert.equal(validateModuleData("trading", createEmptyTradingData()).ok, true)
  assert.equal(validateModuleData("ledger", createEmptyLedgerData()).ok, true)
  assert.equal(validateModuleData("shamiti", initialShamitiData).ok, true)
})

test("invalid module payloads are rejected", () => {
  assert.equal(validateModuleData("trading", { products: [] }).ok, false)
  assert.equal(validateModuleData("trading", null).ok, false)
  assert.equal(validateModuleData("ledger", { version: 2, entries: [] }).ok, false)
  assert.equal(validateModuleData("ledger", "not-data").ok, false)

  const tamperedShamiti = {
    ...initialShamitiData,
    sourceWorkbook: "other-workbook.xlsx",
  }
  assert.equal(validateModuleData("shamiti", tamperedShamiti).ok, false)
})

test("ledger payloads with duplicate entry ids are rejected", () => {
  const entry = {
    id: "dup-1",
    date: "2026-12-01",
    description: "Test",
    category: "General",
    direction: "in" as const,
    amount: 1000,
    notes: "",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  }
  const data: LedgerData = { version: 1, entries: [entry, { ...entry }] }
  assert.equal(validateModuleData("ledger", data).ok, false)
})
