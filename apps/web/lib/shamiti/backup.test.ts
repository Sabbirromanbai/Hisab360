import assert from "node:assert/strict"
import test from "node:test"
import { applyEntry } from "./calculations"
import {
  parseShamitiBackup,
  restoreShamitiBackup,
  serializeRawStorageSnapshot,
  serializeShamitiBackup,
} from "./backup"
import {
  loadShamitiData,
  saveShamitiData,
  SHAMITI_STORAGE_KEY,
} from "./storage"
import { initialShamitiData } from "./source-2026"
import type { ShamitiData } from "./types"

function makeEditedData(): ShamitiData {
  const firstRecord = initialShamitiData.records[0]
  assert.ok(firstRecord)

  const withInstallment = applyEntry(initialShamitiData, {
    id: "backup-installment",
    kind: "installment",
    mode: "add",
    memberId: firstRecord.id,
    monthIndex: 0,
    value: 12_345,
    createdAt: "2026-12-01T10:00:00.000Z",
  })
  const withAcc = applyEntry(withInstallment, {
    id: "backup-acc",
    kind: "acc",
    mode: "replace",
    memberId: firstRecord.id,
    monthIndex: null,
    value: 0,
    createdAt: "2026-12-01T10:01:00.000Z",
  })
  const withFine = applyEntry(withAcc, {
    id: "backup-fine",
    kind: "fine",
    mode: "add",
    memberId: firstRecord.id,
    monthIndex: 1,
    value: 234,
    createdAt: "2026-12-01T10:02:00.000Z",
  })
  const withBank = applyEntry(withFine, {
    id: "backup-bank",
    kind: "bank-deposit",
    mode: "replace",
    memberId: null,
    monthIndex: 0,
    value: 56_789,
    createdAt: "2026-12-01T10:03:00.000Z",
  })
  return applyEntry(withBank, {
    id: "backup-cash",
    kind: "cash-deposit",
    mode: "replace",
    memberId: null,
    monthIndex: 1,
    value: 0,
    createdAt: "2026-12-01T10:04:00.000Z",
  })
}

function makeStorage(initialValue: string | null = null) {
  let value = initialValue
  let failNextWrite = false
  const storage = {
    getItem: (key: string) => (key === SHAMITI_STORAGE_KEY ? value : null),
    setItem: (key: string, nextValue: string) => {
      if (key !== SHAMITI_STORAGE_KEY) {
        return
      }
      value = nextValue
      if (failNextWrite) {
        failNextWrite = false
        throw new Error("Simulated storage write failure.")
      }
    },
    removeItem: (key: string) => {
      if (key === SHAMITI_STORAGE_KEY) {
        value = null
      }
    },
    read: () => value,
    failNextWrite: () => {
      failNextWrite = true
    },
  }
  return storage
}

test("backup serialization preserves the complete persisted data and metadata", () => {
  const data = makeEditedData()
  const serialized = serializeShamitiBackup(
    data,
    initialShamitiData,
    "2026-12-01T12:00:00.000Z",
  )
  const payload = JSON.parse(serialized) as Record<string, unknown>

  assert.equal(payload.format, "hisab360.shamiti.backup")
  assert.equal(payload.version, 1)
  assert.equal(payload.exportedAt, "2026-12-01T12:00:00.000Z")
  assert.deepEqual(payload.data, data)
  assert.deepEqual(parseShamitiBackup(serialized, initialShamitiData), data)
  assert.equal(
    (payload.data as ShamitiData).transactionHistory.length,
    data.transactionHistory.length,
  )
  const duplicateName = data.records.find((record, index, records) =>
    records.some(
      (candidate, candidateIndex) =>
        candidateIndex !== index && candidate.name === record.name,
    ),
  )?.name
  assert.ok(duplicateName)
  assert.equal(
    (payload.data as ShamitiData).records.filter(
      (record) => record.name === duplicateName,
    ).length,
    data.records.filter((record) => record.name === duplicateName).length,
  )
  assert.equal(
    new Set(
      (payload.data as ShamitiData).records
        .filter((record) => record.name === duplicateName)
        .map((record) => record.id),
    ).size,
    data.records.filter((record) => record.name === duplicateName).length,
  )
})

test("backup validation rejects malformed, unsupported, and financially invalid files", () => {
  const valid = JSON.parse(
    serializeShamitiBackup(
      initialShamitiData,
      initialShamitiData,
      "2026-12-01T12:00:00.000Z",
    ),
  ) as Record<string, unknown>

  assert.throws(
    () => parseShamitiBackup("{not json", initialShamitiData),
    /valid JSON/,
  )
  assert.throws(
    () =>
      parseShamitiBackup(
        JSON.stringify({ ...valid, version: 99 }),
        initialShamitiData,
      ),
    /version is not supported/,
  )

  const invalidData = structuredClone(valid)
  const backupData = invalidData.data as ShamitiData
  const record = backupData.records[0]
  assert.ok(record)
  record.installments[0] = -1
  assert.throws(
    () => parseShamitiBackup(JSON.stringify(invalidData), initialShamitiData),
    /backup data is invalid/i,
  )
})

test("restore preserves member identities, duplicate names, history, and values", () => {
  const existing = makeEditedData()
  const backupData = makeEditedData()
  const serialized = serializeShamitiBackup(
    backupData,
    initialShamitiData,
    "2026-12-01T12:00:00.000Z",
  )
  const storage = makeStorage()
  saveShamitiData(storage, existing)

  const restored = restoreShamitiBackup(
    storage,
    serialized,
    initialShamitiData,
    storage.read(),
  )
  const reloaded = loadShamitiData(storage, initialShamitiData)

  assert.deepEqual(restored, backupData)
  assert.deepEqual(reloaded, backupData)
  assert.deepEqual(
    restored.records.map(({ id, name }) => ({ id, name })),
    initialShamitiData.records.map(({ id, name }) => ({ id, name })),
  )
  assert.deepEqual(restored.transactionHistory, backupData.transactionHistory)
  assert.equal(restored.records[0]?.acc, 0)
  assert.equal(restored.records.at(-1)?.installments[11], 0)
  assert.equal(restored.records.at(-1)?.installments[10], null)
})

test("failed restore restores the exact prior storage value", () => {
  const storage = makeStorage()
  saveShamitiData(storage, makeEditedData())
  const previous = storage.read()
  const backup = serializeShamitiBackup(
    initialShamitiData,
    initialShamitiData,
    "2026-12-01T12:00:00.000Z",
  )
  storage.failNextWrite()

  assert.throws(
    () => restoreShamitiBackup(storage, backup, initialShamitiData, previous),
    /previous saved data was preserved/,
  )
  assert.equal(storage.read(), previous)
})

test("restore cancels if storage changes after confirmation was prepared", () => {
  const storage = makeStorage()
  saveShamitiData(storage, initialShamitiData)
  const expected = storage.read()
  storage.setItem(SHAMITI_STORAGE_KEY, "newer value")

  const backup = serializeShamitiBackup(
    makeEditedData(),
    initialShamitiData,
    "2026-12-01T12:00:00.000Z",
  )
  assert.throws(
    () => restoreShamitiBackup(storage, backup, initialShamitiData, expected),
    /changed during confirmation/,
  )
  assert.equal(storage.read(), "newer value")
})

test("raw storage snapshots preserve unreadable saved data for recovery", () => {
  const raw = "{corrupt storage"
  const snapshot = JSON.parse(
    serializeRawStorageSnapshot(raw, "2026-12-01T12:00:00.000Z"),
  )

  assert.equal(snapshot.format, "hisab360.shamiti.raw-storage-snapshot")
  assert.equal(snapshot.rawStorageValue, raw)
})
