import sourceSnapshot from "../../data/shamiti-2026-source.json"
import { moneyFromTaka } from "./money"
import { MONTHS, type BankLedgerSourceRow, type ShamitiData } from "./types"

type SourceCell = {
  address: string
  value: string | number | boolean | null
  formula: { expression: string; attributes: Record<string, string> } | null
}

type SourceSnapshot = {
  sourceWorkbook: string
  sourceSha256: string
  sheet: string
  rows: { row: number; cells: SourceCell[] }[]
}

const source = sourceSnapshot as SourceSnapshot
const sourceWorkbookName =
  source.sourceWorkbook.split(/[\\/]/).pop() || "Shamiti 2026 workbook"
const sourceRows = new Map(
  source.rows.map((row) => [
    row.row,
    new Map(
      row.cells.map((cell) => [
        cell.address.replace(/\d+$/, ""),
        cell,
      ]),
    ),
  ]),
)

function getCell(rowNumber: number, column: string): SourceCell | undefined {
  return sourceRows.get(rowNumber)?.get(column)
}

function readText(rowNumber: number, column: string): string | null {
  const value = getCell(rowNumber, column)?.value
  return value === null || value === undefined ? null : String(value)
}

function readNumber(rowNumber: number, column: string): number | null {
  const value = getCell(rowNumber, column)?.value
  if (value === null || value === undefined) {
    return null
  }

  const numeric = typeof value === "number" ? value : Number(value)
  if (!Number.isSafeInteger(numeric)) {
    throw new Error(
      `Expected a whole-number Excel value at ${column}${rowNumber}.`,
    )
  }

  return numeric
}

function readMoney(rowNumber: number, column: string) {
  const taka = readNumber(rowNumber, column)
  return taka === null ? null : moneyFromTaka(taka)
}

function readMonthlyMoney(rowNumber: number, columns: readonly string[]) {
  return columns.map((column) => readMoney(rowNumber, column))
}

const installmentColumns = "CDEFGHIJKLMN".split("")
const fineColumns = ["Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z", "AA", "AB"]
const monthColumns = "ABCDEFGHIJKL".split("")

const records = Array.from({ length: 20 }, (_, index) => {
  const sourceRow = index + 6
  const serial = readNumber(sourceRow, "A")
  const name = readText(sourceRow, "B")

  if (serial === null || name === null) {
    throw new Error(`Missing serial or name in the 2026 sheet row ${sourceRow}.`)
  }

  return {
    id: `2026-row-${sourceRow}`,
    sourceRow,
    serial,
    name,
    installments: readMonthlyMoney(sourceRow, installmentColumns),
    acc: readMoney(sourceRow, "O"),
    fines: readMonthlyMoney(sourceRow, fineColumns),
    remarks: readText(sourceRow, "AE"),
  }
})

const bankMonths = Array.from({ length: 12 }, (_, monthIndex) => {
  const sourceRow = monthIndex + 30

  return {
    sourceRow,
    deposit: readMoney(sourceRow, "S"),
    cashComponent: readMoney(sourceRow, "T"),
    personalDeposit: readMoney(sourceRow, "U"),
    reportedBalance: readMoney(sourceRow, "V"),
    calculatedBalance: readMoney(sourceRow, "V"),
    remarks: readText(sourceRow, "W"),
  }
})

const bankLedgerRows: BankLedgerSourceRow[] = [43, 44, 45].map(
  (sourceRow) => ({
    sourceRow,
    date: readText(sourceRow, "B"),
    openingBalance: readMoney(sourceRow, "C"),
    withdrawal: readMoney(sourceRow, "D"),
    balance: readMoney(sourceRow, "E"),
    deposit: readMoney(sourceRow, "F"),
    runningTotal: readMoney(sourceRow, "G"),
    remarks: readText(sourceRow, "H"),
  }),
)

export const initialShamitiData: ShamitiData = {
  sourceWorkbook: sourceWorkbookName,
  sourceSha256: source.sourceSha256,
  records,
  bankMonths,
  cashDeposits: readMonthlyMoney(36, monthColumns),
  chequeWithdrawals: readMonthlyMoney(33, monthColumns),
  bankLedgerRows,
  bankLedgerTemplateRows: Array.from({ length: 11 }, (_, index) => index + 46),
  cashDepositRemark: readText(36, "P"),
  chequeWithdrawalRemark: readText(33, "P"),
  sourceMonthlyCollectionTotals: readMonthlyMoney(32, monthColumns),
  sourceReportedInstallmentsAndAcc: readMoney(26, "P"),
  sourceReportedAcc: readMoney(26, "O"),
  sourceReportedFine: readMoney(26, "AC"),
  sourceReportedGrandTotal: readMoney(26, "AD"),
  sourceReportedBankDepositTotal: readMoney(43, "S"),
  sourceReportedChequeWithdrawals: readMoney(33, "M"),
  sourceReportedBalanceBeforeCash: readMoney(34, "M"),
  sourceReportedNetBalance: readMoney(37, "N"),
  transactionHistory: [],
}

export const months = MONTHS
