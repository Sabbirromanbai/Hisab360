import assert from "node:assert/strict"
import test from "node:test"
import {
  LEDGER_BACKUP_FORMAT,
  parseLedgerBackup,
  restoreLedgerBackup,
  serializeLedgerBackup,
} from "@/lib/ledger/backup"
import {
  LEDGER_STORAGE_KEY,
  loadLedgerData,
  saveLedgerData,
} from "@/lib/ledger/storage"
import type { LedgerData } from "@/lib/ledger/types"

function createData(): LedgerData {
  return {
    version: 1,
    entries: [
      {
        id: "entry-1",
        date: "2026-12-01",
        description: "Cash in",
        category: "Sales",
        direction: "in",
        amount: 150000,
        notes: "",
        createdAt: "2026-12-01T10:00:00.000Z",
        updatedAt: "2026-12-01T10:00:00.000Z",
      },
    ],
  }
}

function makeStorage(initialValue: string | null = null) {
  let value = initialValue
  let failNextWrite = false
  return {
    getItem: (key: string) => (key === LEDGER_STORAGE_KEY ? value : null),
    setItem: (key: string, nextValue: string) => {
      if (key !== LEDGER_STORAGE_KEY) return
      if (failNextWrite) {
        failNextWrite = false
        throw new Error("Simulated storage write failure.")
      }
      value = nextValue
    },
    removeItem: (key: string) => {
      if (key === LEDGER_STORAGE_KEY) value = null
    },
    read: () => value,
    failNextWrite: () => {
      failNextWrite = true
    },
  }
}

test("ledger backup serialization round-trips the complete data", () => {
  const data = createData()
  const serialized = serializeLedgerBackup(data, "2026-12-01T12:00:00.000Z")
  const payload = JSON.parse(serialized) as Record<string, unknown>

  assert.equal(payload.format, LEDGER_BACKUP_FORMAT)
  assert.equal(payload.module, "BL Ledger")
  assert.deepEqual(parseLedgerBackup(serialized), data)
})

test("ledger backup validation rejects other modules and invalid data", () => {
  const valid = JSON.parse(
    serializeLedgerBackup(createData(), "2026-12-01T12:00:00.000Z"),
  ) as Record<string, unknown>

  assert.throws(() => parseLedgerBackup("{not json"), /valid JSON/)
  assert.throws(
    () =>
      parseLedgerBackup(
        JSON.stringify({ ...valid, format: "hisab360.shamiti.backup" }),
      ),
    /not a HISAB360 Ledger backup/,
  )
  assert.throws(
    () =>
      parseLedgerBackup(
        JSON.stringify({ ...valid, format: "hisab360.trading.backup" }),
      ),
    /not a HISAB360 Ledger backup/,
  )
  assert.throws(
    () => parseLedgerBackup(JSON.stringify({ ...valid, version: 99 })),
    /version is not supported/,
  )

  const duplicate = structuredClone(valid)
  const entries = (duplicate.data as LedgerData).entries
  entries.push({ ...entries[0]! })
  assert.throws(
    () => parseLedgerBackup(JSON.stringify(duplicate)),
    /backup data is invalid/,
  )
})

test("ledger restore replaces saved data and preserves it on failure", () => {
  const storage = makeStorage()
  saveLedgerData(storage, { version: 1, entries: [] })
  const backup = serializeLedgerBackup(createData(), "2026-12-01T12:00:00.000Z")

  const restored = restoreLedgerBackup(storage, backup, storage.read())
  assert.deepEqual(restored, createData())
  assert.deepEqual(loadLedgerData(storage), createData())

  const previous = storage.read()
  storage.failNextWrite()
  assert.throws(
    () =>
      restoreLedgerBackup(
        storage,
        serializeLedgerBackup(
          { version: 1, entries: [] },
          "2026-12-01T13:00:00.000Z",
        ),
        previous,
      ),
    /previous saved data was preserved/,
  )
  assert.equal(storage.read(), previous)
})

test("ledger restore cancels if storage changes after confirmation", () => {
  const storage = makeStorage()
  saveLedgerData(storage, createData())
  const expected = storage.read()
  storage.setItem(LEDGER_STORAGE_KEY, "newer value")

  assert.throws(
    () =>
      restoreLedgerBackup(
        storage,
        serializeLedgerBackup(
          { version: 1, entries: [] },
          "2026-12-01T12:00:00.000Z",
        ),
        expected,
      ),
    /changed during confirmation/,
  )
  assert.equal(storage.read(), "newer value")
})
