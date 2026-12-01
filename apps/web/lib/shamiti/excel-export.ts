import { calculateSummary } from "./calculations"
import { sumMoney } from "./money"
import { isValidShamitiData } from "./storage"
import { initialShamitiData } from "./source-2026"
import { MONTHS, type ShamitiData } from "./types"

export const SHAMITI_EXCEL_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

type MoneyCell = {
  kind: "money"
  value: number
}

type ExcelCell = string | number | MoneyCell | null

type Worksheet = {
  name: string
  rows: ExcelCell[][]
  headerRows?: number[]
  filterHeaderRow?: number
  filterEndRow?: number
}

type ZipEntry = {
  name: string
  contents: string
}

const textEncoder = new TextEncoder()

function money(value: number | null): MoneyCell | null {
  return value === null ? null : { kind: "money", value }
}

function xmlEscape(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

function columnName(index: number): string {
  let remainder = index + 1
  let name = ""

  while (remainder > 0) {
    const digit = (remainder - 1) % 26
    name = String.fromCharCode(65 + digit) + name
    remainder = Math.floor((remainder - 1) / 26)
  }

  return name
}

function moneyDecimal(value: number): string {
  if (!Number.isSafeInteger(value)) {
    throw new Error("Excel export encountered an unsafe money value.")
  }

  const absolute = Math.abs(value)
  const whole = Math.floor(absolute / 100)
  const fraction = String(absolute % 100).padStart(2, "0")
  return `${value < 0 ? "-" : ""}${whole}.${fraction}`
}

function cellXml(
  cell: ExcelCell,
  reference: string,
  isHeader: boolean,
): string {
  if (cell === null) {
    return `<c r="${reference}"/>`
  }

  if (typeof cell === "string") {
    const style = isHeader ? ' s="2"' : ""
    return `<c r="${reference}"${style} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(cell)}</t></is></c>`
  }

  if (typeof cell === "number") {
    if (!Number.isSafeInteger(cell)) {
      throw new Error("Excel export encountered an unsafe numeric value.")
    }
    return `<c r="${reference}"><v>${cell}</v></c>`
  }

  return `<c r="${reference}" s="1"><v>${moneyDecimal(cell.value)}</v></c>`
}

function worksheetXml(sheet: Worksheet): string {
  const columnCount = Math.max(1, ...sheet.rows.map((row) => row.length))
  const rowCount = Math.max(1, sheet.rows.length)
  const dimension = `A1:${columnName(columnCount - 1)}${rowCount}`
  const rows = sheet.rows
    .map((row, rowIndex) => {
      const cells = Array.from({ length: columnCount }, (_, columnIndex) =>
        cellXml(
          row[columnIndex] ?? null,
          `${columnName(columnIndex)}${rowIndex + 1}`,
          sheet.headerRows?.includes(rowIndex + 1) ?? false,
        ),
      ).join("")
      return `<row r="${rowIndex + 1}">${cells}</row>`
    })
    .join("")
  const filter = sheet.filterHeaderRow
    ? `<autoFilter ref="A${sheet.filterHeaderRow}:${columnName(columnCount - 1)}${sheet.filterEndRow ?? rowCount}"/>`
    : ""

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="${dimension}"/><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><sheetData>${rows}</sheetData>${filter}<pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/></worksheet>`
}

function workbookStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00;[Red]-#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
}

function workbookXml(sheets: readonly Worksheet[]): string {
  const sheetTags = sheets
    .map(
      (sheet, index) =>
        `<sheet name="${xmlEscape(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`,
    )
    .join("")

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${sheetTags}</sheets></workbook>`
}

function workbookRelationshipsXml(sheets: readonly Worksheet[]): string {
  const sheetRelationships = sheets
    .map(
      (_, index) =>
        `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
    )
    .join("")
  const stylesRelationship = `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheetRelationships}${stylesRelationship}</Relationships>`
}

function contentTypesXml(sheets: readonly Worksheet[]): string {
  const sheetTypes = sheets
    .map(
      (_, index) =>
        `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("")

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheetTypes}</Types>`
}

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

function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  const totalLength = chunks.reduce((length, chunk) => length + chunk.length, 0)
  const result = new Uint8Array(totalLength)
  let offset = 0

  for (const chunk of chunks) {
    result.set(chunk, offset)
    offset += chunk.length
  }

  return result
}

function zipStoredFiles(files: readonly ZipEntry[]): Uint8Array {
  const localChunks: Uint8Array[] = []
  const centralChunks: Uint8Array[] = []
  let localOffset = 0

  for (const file of files) {
    const name = textEncoder.encode(file.name)
    const contents = textEncoder.encode(file.contents)
    const checksum = crc32(contents)
    const localHeader = new Uint8Array(30 + name.length)
    const localView = new DataView(localHeader.buffer)
    localView.setUint32(0, 0x04034b50, true)
    localView.setUint16(4, 20, true)
    localView.setUint16(6, 0, true)
    localView.setUint16(8, 0, true)
    localView.setUint16(10, 0, true)
    localView.setUint16(12, 0x21, true)
    localView.setUint32(14, checksum, true)
    localView.setUint32(18, contents.length, true)
    localView.setUint32(22, contents.length, true)
    localView.setUint16(26, name.length, true)
    localView.setUint16(28, 0, true)
    localHeader.set(name, 30)
    localChunks.push(localHeader, contents)

    const centralHeader = new Uint8Array(46 + name.length)
    const centralView = new DataView(centralHeader.buffer)
    centralView.setUint32(0, 0x02014b50, true)
    centralView.setUint16(4, 20, true)
    centralView.setUint16(6, 20, true)
    centralView.setUint16(8, 0, true)
    centralView.setUint16(10, 0, true)
    centralView.setUint16(12, 0, true)
    centralView.setUint16(14, 0x21, true)
    centralView.setUint32(16, checksum, true)
    centralView.setUint32(20, contents.length, true)
    centralView.setUint32(24, contents.length, true)
    centralView.setUint16(28, name.length, true)
    centralView.setUint16(30, 0, true)
    centralView.setUint16(32, 0, true)
    centralView.setUint16(34, 0, true)
    centralView.setUint16(36, 0, true)
    centralView.setUint32(38, 0, true)
    centralView.setUint32(42, localOffset, true)
    centralHeader.set(name, 46)
    centralChunks.push(centralHeader)
    localOffset += localHeader.length + contents.length
  }

  const centralDirectory = concatBytes(centralChunks)
  const localFiles = concatBytes(localChunks)
  const endRecord = new Uint8Array(22)
  const endView = new DataView(endRecord.buffer)
  endView.setUint32(0, 0x06054b50, true)
  endView.setUint16(4, 0, true)
  endView.setUint16(6, 0, true)
  endView.setUint16(8, files.length, true)
  endView.setUint16(10, files.length, true)
  endView.setUint32(12, centralDirectory.length, true)
  endView.setUint32(16, localFiles.length, true)
  endView.setUint16(20, 0, true)

  return concatBytes([localFiles, centralDirectory, endRecord])
}

function createWorksheets(data: ShamitiData): Worksheet[] {
  const summary = calculateSummary(data)
  const memberHeaders = [
    "Source row",
    "Record ID",
    "Serial",
    "Member",
    ...MONTHS.flatMap((month) => [
      `${month} installment (BDT)`,
      `${month} fine (BDT)`,
    ]),
    "ACC (BDT)",
    "Total installments (BDT)",
    "Total fine (BDT)",
    "Grand total (BDT)",
    "Remarks",
  ]
  const members: Worksheet = {
    name: "Members & Shares",
    headerRows: [1],
    filterHeaderRow: 1,
    rows: [
      memberHeaders,
      ...data.records.map((record) => {
        const totalInstallments = sumMoney(record.installments)
        const totalFine = sumMoney(record.fines)
        return [
          record.sourceRow,
          record.id,
          record.serial,
          record.name,
          ...MONTHS.flatMap((_, monthIndex) => [
            money(record.installments[monthIndex] ?? null),
            money(record.fines[monthIndex] ?? null),
          ]),
          money(record.acc),
          money(totalInstallments),
          money(totalFine),
          money(sumMoney([totalInstallments, record.acc, totalFine])),
          record.remarks,
        ]
      }),
    ],
  }

  const monthlySummary: Worksheet = {
    name: "Monthly Summary",
    headerRows: [5, 19],
    rows: [
      ["Source workbook", data.sourceWorkbook],
      ["Worksheet", "2026"],
      ["Source SHA-256", data.sourceSha256],
      [],
      [
        "Month",
        "Installments (BDT)",
        "Fine (BDT)",
        "Total collection (BDT)",
        "Workbook reported total (BDT)",
      ],
      ...MONTHS.map((month, monthIndex) => {
        const calculated = summary.months[monthIndex]
        if (!calculated) {
          throw new Error(`The ${month} summary could not be calculated.`)
        }
        return [
          month,
          money(calculated.installments),
          money(calculated.fine),
          money(calculated.total),
          money(data.sourceMonthlyCollectionTotals[monthIndex] ?? null),
        ]
      }),
      [],
      ["Annual summary", "Amount (BDT)"],
      ["Total installments", money(summary.totalInstallments)],
      ["ACC (separate; not allocated monthly)", money(summary.totalAcc)],
      ["Total fine", money(summary.totalFine)],
      ["Grand total", money(summary.grandTotal)],
      ["Total due", null],
    ],
  }

  const bankAndCash: Worksheet = {
    name: "Bank & Cash",
    headerRows: [1],
    filterHeaderRow: 1,
    filterEndRow: 13,
    rows: [
      [
        "Source row",
        "Month",
        "Bank deposit (BDT)",
        "Cash component (BDT)",
        "Personal deposit (BDT)",
        "Reported balance (BDT)",
        "Calculated balance (BDT)",
        "Cash deposit (BDT)",
        "Cheque withdrawal (BDT)",
        "Remarks",
      ],
      ...MONTHS.map((month, monthIndex) => {
        const bankMonth = data.bankMonths[monthIndex]
        if (!bankMonth) {
          throw new Error(`The ${month} bank and cash record is missing.`)
        }
        return [
          bankMonth.sourceRow,
          month,
          money(bankMonth.deposit),
          money(bankMonth.cashComponent),
          money(bankMonth.personalDeposit),
          money(bankMonth.reportedBalance),
          money(bankMonth.calculatedBalance),
          money(data.cashDeposits[monthIndex] ?? null),
          money(data.chequeWithdrawals[monthIndex] ?? null),
          bankMonth.remarks,
        ]
      }),
      [],
      ["Cash deposit remark", data.cashDepositRemark],
      ["Cheque withdrawal remark", data.chequeWithdrawalRemark],
      ["Total bank deposits (BDT)", money(summary.bankDeposits)],
      ["Total cash deposits (BDT)", money(summary.cashDeposits)],
      ["Total cheque withdrawals (BDT)", money(summary.chequeWithdrawals)],
      ["Calculated net balance (BDT)", money(summary.netBalance)],
    ],
  }

  const bankLedger: Worksheet = {
    name: "Bank Ledger",
    headerRows: [1],
    filterHeaderRow: 1,
    filterEndRow: data.bankLedgerRows.length + 1,
    rows: [
      [
        "Source row",
        "Date",
        "Opening balance (BDT)",
        "Withdrawal (BDT)",
        "Balance (BDT)",
        "Deposit (BDT)",
        "Running total (BDT)",
        "Remarks",
      ],
      ...data.bankLedgerRows.map((row) => [
        row.sourceRow,
        row.date,
        money(row.openingBalance),
        money(row.withdrawal),
        money(row.balance),
        money(row.deposit),
        money(row.runningTotal),
        row.remarks,
      ]),
      [],
      ["Bank ledger template source rows"],
      ...data.bankLedgerTemplateRows.map((sourceRow) => [sourceRow]),
    ],
  }

  const recordsById = new Map(data.records.map((record) => [record.id, record]))
  const history: Worksheet = {
    name: "Transaction History",
    headerRows: [1],
    filterHeaderRow: 1,
    rows: [
      [
        "Transaction ID",
        "Entry type",
        "Mode",
        "Record ID",
        "Member / share",
        "Month",
        "Previous value (BDT)",
        "New value (BDT)",
        "Created at",
      ],
      ...data.transactionHistory.map((entry) => [
        entry.id,
        entry.kind,
        entry.mode,
        entry.memberId,
        entry.memberId ? recordsById.get(entry.memberId)?.name ?? null : null,
        entry.monthIndex === null ? null : MONTHS[entry.monthIndex] ?? null,
        money(entry.previousValue),
        money(entry.value),
        entry.createdAt,
      ]),
    ],
  }

  const sourceReconciliation: Worksheet = {
    name: "Source Reconciliation",
    headerRows: [5, 15],
    rows: [
      ["Source workbook", data.sourceWorkbook],
      ["Worksheet", "2026"],
      ["Source SHA-256", data.sourceSha256],
      [],
      ["Workbook reported total", "Amount (BDT)"],
      ["Installments + ACC", money(data.sourceReportedInstallmentsAndAcc)],
      ["ACC", money(data.sourceReportedAcc)],
      ["Fine", money(data.sourceReportedFine)],
      ["Grand total", money(data.sourceReportedGrandTotal)],
      ["Bank deposit total", money(data.sourceReportedBankDepositTotal)],
      ["Cheque withdrawals", money(data.sourceReportedChequeWithdrawals)],
      ["Balance before cash", money(data.sourceReportedBalanceBeforeCash)],
      ["Net balance", money(data.sourceReportedNetBalance)],
      [],
      ["Workbook reported monthly collection totals"],
      ...MONTHS.map((month, monthIndex) => [
        month,
        money(data.sourceMonthlyCollectionTotals[monthIndex] ?? null),
      ]),
    ],
  }

  return [members, monthlySummary, bankAndCash, bankLedger, history, sourceReconciliation]
}

function packageFiles(sheets: readonly Worksheet[]): ZipEntry[] {
  const sheetFiles = sheets.map((sheet, index): ZipEntry => ({
    name: `xl/worksheets/sheet${index + 1}.xml`,
    contents: worksheetXml(sheet),
  }))

  return [
    {
      name: "[Content_Types].xml",
      contents: contentTypesXml(sheets),
    },
    {
      name: "_rels/.rels",
      contents:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
        `</Relationships>`,
    },
    {
      name: "xl/workbook.xml",
      contents: workbookXml(sheets),
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      contents: workbookRelationshipsXml(sheets),
    },
    {
      name: "xl/styles.xml",
      contents: workbookStylesXml(),
    },
    ...sheetFiles,
  ]
}

export function createShamitiExcelWorkbook(data: ShamitiData): Uint8Array {
  if (!isValidShamitiData(data, initialShamitiData)) {
    throw new Error(
      "Shamiti data is invalid and could not be exported to Excel.",
    )
  }

  return zipStoredFiles(packageFiles(createWorksheets(data)))
}
