import assert from "node:assert/strict"
import test from "node:test"
import { applyEntry } from "./calculations"
import { createShamitiExcelWorkbook, SHAMITI_EXCEL_MIME } from "./excel-export"
import { initialShamitiData } from "./source-2026"

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) === 1 ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function readStoredZipEntries(bytes: Uint8Array): Map<string, string> {
  const entries = new Map<string, string>()
  const localOffsets = new Map<string, number>()
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const decoder = new TextDecoder()
  let offset = 0

  while (offset + 4 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const localHeaderOffset = offset
    const method = view.getUint16(offset + 8, true)
    const expectedChecksum = view.getUint32(offset + 14, true)
    const compressedSize = view.getUint32(offset + 18, true)
    const nameLength = view.getUint16(offset + 26, true)
    const extraLength = view.getUint16(offset + 28, true)
    const nameStart = offset + 30
    const contentStart = nameStart + nameLength + extraLength
    assert.equal(method, 0, "test workbook uses uncompressed ZIP entries")
    assert.ok(contentStart + compressedSize <= bytes.length)
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength))
    const contents = bytes.subarray(contentStart, contentStart + compressedSize)
    assert.equal(crc32(contents), expectedChecksum, `${name} CRC-32`)
    entries.set(
      name,
      decoder.decode(contents),
    )
    localOffsets.set(name, localHeaderOffset)
    offset = contentStart + compressedSize
  }

  const centralDirectoryOffset = offset
  let centralEntryCount = 0
  while (
    offset + 4 <= bytes.length &&
    view.getUint32(offset, true) === 0x02014b50
  ) {
    const nameLength = view.getUint16(offset + 28, true)
    const extraLength = view.getUint16(offset + 30, true)
    const commentLength = view.getUint16(offset + 32, true)
    const nameStart = offset + 46
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength))
    assert.equal(view.getUint32(offset + 42, true), localOffsets.get(name))
    centralEntryCount += 1
    offset += 46 + nameLength + extraLength + commentLength
  }

  assert.equal(view.getUint32(offset, true), 0x06054b50)
  assert.equal(view.getUint16(offset + 10, true), centralEntryCount)
  assert.equal(view.getUint32(offset + 12, true), offset - centralDirectoryOffset)
  assert.equal(view.getUint32(offset + 16, true), centralDirectoryOffset)

  return entries
}

test("Excel export is a valid OOXML ZIP workbook with complete finance worksheets", () => {
  const firstRecord = initialShamitiData.records[0]
  assert.ok(firstRecord)
  const data = applyEntry(initialShamitiData, {
    id: "excel-history-entry",
    kind: "installment",
    mode: "add",
    memberId: firstRecord.id,
    monthIndex: 0,
    value: 12_345,
    createdAt: "2026-12-01T10:00:00.000Z",
  })
  const workbook = createShamitiExcelWorkbook(data)
  const view = new DataView(workbook.buffer, workbook.byteOffset, workbook.byteLength)
  const files = readStoredZipEntries(workbook)
  const memberSheet = files.get("xl/worksheets/sheet1.xml")
  const bankSheet = files.get("xl/worksheets/sheet3.xml")
  const ledgerSheet = files.get("xl/worksheets/sheet4.xml")
  const historySheet = files.get("xl/worksheets/sheet5.xml")
  const sourceSheet = files.get("xl/worksheets/sheet6.xml")
  const updatedInstallment = data.records[0]?.installments[0]
  assert.ok(updatedInstallment !== null && updatedInstallment !== undefined)
  const installmentText = `${Math.floor(updatedInstallment / 100)}.${String(
    updatedInstallment % 100,
  ).padStart(2, "0")}`

  assert.equal(SHAMITI_EXCEL_MIME, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
  assert.equal(view.getUint32(0, true), 0x04034b50)
  assert.equal(view.getUint32(workbook.length - 22, true), 0x06054b50)
  assert.ok(files.has("[Content_Types].xml"))
  assert.ok(files.get("xl/workbook.xml")?.includes('name="Members &amp; Shares"'))
  assert.ok(files.get("xl/workbook.xml")?.includes('name="Bank &amp; Cash"'))
  assert.ok(files.has("xl/worksheets/sheet6.xml"))
  assert.ok(memberSheet?.includes("Record ID"))
  assert.ok(memberSheet?.includes("January installment (BDT)"))
  assert.ok(memberSheet?.includes(firstRecord.id))
  assert.ok(memberSheet?.includes(`<v>${installmentText}</v>`))
  assert.ok(historySheet?.includes("excel-history-entry"))
  assert.ok(historySheet?.includes("2026-12-01T10:00:00.000Z"))
  assert.ok(bankSheet?.includes("Cash deposit (BDT)"))
  assert.ok(bankSheet?.includes("Cheque withdrawal (BDT)"))
  assert.ok(ledgerSheet?.includes("Running total (BDT)"))
  assert.ok(sourceSheet?.includes("Source SHA-256"))
  assert.ok(sourceSheet?.includes("Balance before cash"))
})

test("Excel export preserves blank cells, explicit zero, duplicate identities, and calculated totals", () => {
  const workbook = createShamitiExcelWorkbook(initialShamitiData)
  const files = readStoredZipEntries(workbook)
  const memberSheet = files.get("xl/worksheets/sheet1.xml")
  const monthlySheet = files.get("xl/worksheets/sheet2.xml")
  assert.ok(memberSheet)
  assert.ok(monthlySheet)

  const duplicateName = initialShamitiData.records.find(
    (record, index, records) =>
      records.some((candidate, candidateIndex) => candidateIndex !== index && candidate.name === record.name),
  )?.name
  assert.ok(duplicateName)
  const duplicateCount = initialShamitiData.records.filter(
    (record) => record.name === duplicateName,
  ).length
  assert.ok(duplicateCount > 1)
  assert.ok(
    memberSheet.split(`>${duplicateName}</t>`).length - 1 >= duplicateCount,
  )

  const lastRecord = initialShamitiData.records.at(-1)
  assert.ok(lastRecord)
  assert.equal(lastRecord.installments[10], null)
  assert.equal(lastRecord.installments[11], 0)
  assert.ok(memberSheet.includes('<c r="Y21"/>'))
  assert.ok(memberSheet.includes('<c r="AA21" s="1"><v>0.00</v></c>'))
  assert.ok(monthlySheet.includes("<v>286500.00</v>"))
  assert.ok(monthlySheet.includes("ACC (separate; not allocated monthly)"))
})
