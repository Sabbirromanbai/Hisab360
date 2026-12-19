import type {
  BankMonth,
  EntryHistory,
  EntryKind,
  ShamitiData,
} from "./types"

export const SHAMITI_STORAGE_KEY = "hisab360:shamiti:2026:v1"

type StoredEnvelope = {
  version: 1
  data: ShamitiData
}

type StoragePort = Pick<Storage, "getItem" | "setItem">

const entryKinds: EntryKind[] = [
  "installment",
  "acc",
  "fine",
  "bank-deposit",
  "cash-deposit",
  "cheque-withdrawal",
]

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isMoneyCell(value: unknown): boolean {
  return (
    value === null ||
    (typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0)
  )
}

function isSignedMoneyCell(value: unknown): boolean {
  return (
    value === null ||
    (typeof value === "number" && Number.isSafeInteger(value))
  )
}

function isEntryKind(value: unknown): value is EntryKind {
  return typeof value === "string" && entryKinds.some((kind) => kind === value)
}

function sameValues(left: readonly unknown[], right: readonly unknown[]) {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  )
}

function sameSourceBankMonth(month: unknown, source: BankMonth): boolean {
  if (!isObject(month)) {
    return false
  }

  return (
    month.sourceRow === source.sourceRow &&
    month.cashComponent === source.cashComponent &&
    month.personalDeposit === source.personalDeposit &&
    month.reportedBalance === source.reportedBalance &&
    isSignedMoneyCell(month.calculatedBalance) &&
    month.remarks === source.remarks &&
    isMoneyCell(month.deposit)
  )
}

function isValidHistory(
  history: unknown,
  source: ShamitiData,
  extraMemberIds: ReadonlySet<string> = new Set(),
): history is EntryHistory[] {
  if (!Array.isArray(history)) {
    return false
  }

  const memberIds = new Set([
    ...source.records.map((record) => record.id),
    ...extraMemberIds,
  ])
  const transactionIds = new Set<string>()

  return history.every((entry): entry is EntryHistory => {
    if (
      !isObject(entry) ||
      typeof entry.id !== "string" ||
      transactionIds.has(entry.id) ||
      !isEntryKind(entry.kind) ||
      (entry.mode !== "add" && entry.mode !== "replace") ||
      !(
        entry.memberId === null ||
        (typeof entry.memberId === "string" && memberIds.has(entry.memberId))
      ) ||
      !(
        entry.monthIndex === null ||
        (typeof entry.monthIndex === "number" &&
          Number.isInteger(entry.monthIndex) &&
          entry.monthIndex >= 0 &&
          entry.monthIndex < 12)
      ) ||
      !isMoneyCell(entry.previousValue) ||
      typeof entry.value !== "number" ||
      !Number.isSafeInteger(entry.value) ||
      entry.value < 0 ||
      typeof entry.createdAt !== "string" ||
      Number.isNaN(Date.parse(entry.createdAt)) ||
      !(
        entry.paymentDate === undefined ||
        entry.paymentDate === null ||
        (typeof entry.paymentDate === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(entry.paymentDate))
      ) ||
      !(
        entry.method === undefined ||
        entry.method === null ||
        entry.method === "cash" ||
        entry.method === "bank" ||
        entry.method === "mobile"
      ) ||
      !(
        entry.note === undefined ||
        entry.note === null ||
        (typeof entry.note === "string" && entry.note.length <= 200)
      )
    ) {
      return false
    }

    const memberEntry =
      entry.kind === "installment" ||
      entry.kind === "acc" ||
      entry.kind === "fine"
    if (
      (memberEntry && (typeof entry.memberId !== "string" || !memberIds.has(entry.memberId))) ||
      (!memberEntry && entry.memberId !== null) ||
      // ACC may carry the month it was paid in (older entries have null);
      // every other kind must name its month.
      (entry.kind !== "acc" && entry.monthIndex === null)
    ) {
      return false
    }

    transactionIds.add(entry.id)
    return true
  })
}

/** Ids of owner-added members (records appended after the workbook rows). */
function extraMemberIds(records: unknown, source: ShamitiData): Set<string> {
  const ids = new Set<string>()
  if (!Array.isArray(records)) return ids
  for (const record of records.slice(source.records.length)) {
    if (isObject(record) && typeof record.id === "string") ids.add(record.id)
  }
  return ids
}

function isValidData(value: unknown, source: ShamitiData): value is ShamitiData {
  if (!isObject(value)) {
    return false
  }

  if (
    value.sourceWorkbook !== source.sourceWorkbook ||
    value.sourceSha256 !== source.sourceSha256 ||
    !Array.isArray(value.records) ||
    value.records.length < source.records.length ||
    !Array.isArray(value.bankMonths) ||
    value.bankMonths.length !== source.bankMonths.length ||
    !Array.isArray(value.cashDeposits) ||
    value.cashDeposits.length !== 12 ||
    !Array.isArray(value.chequeWithdrawals) ||
    value.chequeWithdrawals.length !== 12 ||
    !Array.isArray(value.sourceMonthlyCollectionTotals) ||
    !sameValues(
      value.sourceMonthlyCollectionTotals,
      source.sourceMonthlyCollectionTotals,
    ) ||
    value.sourceReportedInstallmentsAndAcc !==
      source.sourceReportedInstallmentsAndAcc ||
    value.sourceReportedAcc !== source.sourceReportedAcc ||
    value.sourceReportedFine !== source.sourceReportedFine ||
    value.sourceReportedGrandTotal !== source.sourceReportedGrandTotal ||
    value.sourceReportedBankDepositTotal !==
      source.sourceReportedBankDepositTotal ||
    value.sourceReportedChequeWithdrawals !==
      source.sourceReportedChequeWithdrawals ||
    value.sourceReportedBalanceBeforeCash !==
      source.sourceReportedBalanceBeforeCash ||
    value.sourceReportedNetBalance !== source.sourceReportedNetBalance ||
    value.cashDepositRemark !== source.cashDepositRemark ||
    value.chequeWithdrawalRemark !== source.chequeWithdrawalRemark ||
    !Array.isArray(value.bankLedgerTemplateRows) ||
    !sameValues(value.bankLedgerTemplateRows, source.bankLedgerTemplateRows) ||
    JSON.stringify(value.bankLedgerRows) !==
      JSON.stringify(source.bankLedgerRows) ||
    !isValidHistory(value.transactionHistory, source, extraMemberIds(value.records, source))
  ) {
    return false
  }

  const seenIds = new Set<string>()
  const validRecords = value.records.every((record, index) => {
    if (!isObject(record) || typeof record.id !== "string" || seenIds.has(record.id)) {
      return false
    }
    seenIds.add(record.id)
    const moneyShape =
      Array.isArray(record.installments) &&
      record.installments.length === 12 &&
      record.installments.every(isMoneyCell) &&
      isMoneyCell(record.acc) &&
      Array.isArray(record.fines) &&
      record.fines.length === 12 &&
      record.fines.every(isMoneyCell)
    const original = source.records[index]
    if (original !== undefined) {
      // Workbook rows keep their identity; only money cells may change.
      return (
        record.id === original.id &&
        record.sourceRow === original.sourceRow &&
        record.serial === original.serial &&
        record.name === original.name &&
        record.remarks === original.remarks &&
        moneyShape
      )
    }
    // Owner-added member/share appended after the workbook rows.
    return (
      typeof record.name === "string" &&
      record.name.trim() !== "" &&
      record.name.length <= 120 &&
      Number.isSafeInteger(record.serial) &&
      Number.isSafeInteger(record.sourceRow) &&
      (record.remarks === null ||
        (typeof record.remarks === "string" && record.remarks.length <= 200)) &&
      moneyShape
    )
  })

  return (
    validRecords &&
    value.bankMonths.every((month, index) => {
      const original = source.bankMonths[index]
      return (
        original !== undefined &&
        sameSourceBankMonth(month, original)
      )
    }) &&
    value.cashDeposits.every(isMoneyCell) &&
    value.chequeWithdrawals.every(isMoneyCell)
  )
}

export function isValidShamitiData(
  value: unknown,
  source: ShamitiData,
): value is ShamitiData {
  return isValidData(value, source)
}

export function cloneShamitiData(data: ShamitiData): ShamitiData {
  return {
    ...data,
    records: data.records.map((record) => ({
      ...record,
      installments: [...record.installments],
      fines: [...record.fines],
    })),
    bankMonths: data.bankMonths.map((month) => ({ ...month })),
    cashDeposits: [...data.cashDeposits],
    chequeWithdrawals: [...data.chequeWithdrawals],
    bankLedgerRows: data.bankLedgerRows.map((row) => ({ ...row })),
    bankLedgerTemplateRows: [...data.bankLedgerTemplateRows],
    sourceMonthlyCollectionTotals: [...data.sourceMonthlyCollectionTotals],
    transactionHistory: data.transactionHistory.map((entry) => ({ ...entry })),
  }
}

export function loadShamitiData(
  storage: StoragePort,
  source: ShamitiData,
): ShamitiData {
  let serialized: string | null
  try {
    serialized = storage.getItem(SHAMITI_STORAGE_KEY)
  } catch {
    throw new Error("Browser storage is unavailable; saved changes were not loaded.")
  }

  if (serialized === null) {
    return cloneShamitiData(source)
  }

  let envelope: unknown
  try {
    envelope = JSON.parse(serialized)
  } catch {
    throw new Error("Saved Shamiti data is not valid JSON and was not changed.")
  }

  if (
    !isObject(envelope) ||
    envelope.version !== 1 ||
    !isValidData(envelope.data, source)
  ) {
    throw new Error(
      "Saved Shamiti data does not match the workbook format and was not changed.",
    )
  }

  return cloneShamitiData(envelope.data)
}

export function saveShamitiData(
  storage: StoragePort,
  data: ShamitiData,
): void {
  const envelope: StoredEnvelope = { version: 1, data }
  storage.setItem(SHAMITI_STORAGE_KEY, JSON.stringify(envelope))
}
