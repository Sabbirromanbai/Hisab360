import { addMoney, sumMoney } from "./money"
import { MONTHS } from "./types"
import type {
  EntryCommand,
  FinancialSummary,
  MonthlySummary,
  MoneyMinor,
  ShamitiData,
} from "./types"

export function calculateSummary(data: ShamitiData): FinancialSummary {
  const months: MonthlySummary[] = Array.from({ length: 12 }, (_, monthIndex) => {
    const installments = sumMoney(
      data.records.map((record) => record.installments[monthIndex] ?? null),
    )
    const fine = sumMoney(
      data.records.map((record) => record.fines[monthIndex] ?? null),
    )

    return {
      installments,
      fine,
      total: addMoney(installments, fine),
    }
  })

  const totalInstallments = sumMoney(
    data.records.map((record) => sumMoney(record.installments)),
  )
  const totalAcc = sumMoney(data.records.map((record) => record.acc))
  const totalFine = sumMoney(
    data.records.map((record) => sumMoney(record.fines)),
  )
  const bankDeposits = sumMoney(
    data.bankMonths.map((month) => month.deposit),
  )
  const bankCashComponents = sumMoney(
    data.bankMonths.map((month) => month.cashComponent),
  )
  const personalDeposits = sumMoney(
    data.bankMonths.map((month) => month.personalDeposit),
  )
  const cashDeposits = sumMoney(data.cashDeposits)
  const chequeWithdrawals = sumMoney(data.chequeWithdrawals)
  const collectionTotal = sumMoney(months.map((month) => month.total))
  const netBalance = sumMoney([
    collectionTotal,
    cashDeposits,
    -chequeWithdrawals,
  ])

  return {
    totalRecords: data.records.length,
    totalInstallments,
    totalAcc,
    totalFine,
    grandTotal: sumMoney([totalInstallments, totalAcc, totalFine]),
    totalDue: null,
    months,
    bankDeposits,
    bankCashComponents,
    personalDeposits,
    cashDeposits,
    chequeWithdrawals,
    netBalance,
  }
}

function assertMonthIndex(monthIndex: number | null): asserts monthIndex is number {
  if (
    monthIndex === null ||
    !Number.isInteger(monthIndex) ||
    monthIndex < 0 ||
    monthIndex >= 12
  ) {
    throw new RangeError("Choose a month from January through December.")
  }
}

function updateMonthlyValue(
  current: MoneyMinor | null,
  amount: MoneyMinor,
  mode: EntryCommand["mode"],
): MoneyMinor {
  return mode === "add" ? addMoney(current ?? 0, amount) : amount
}

export function applyEntry(
  data: ShamitiData,
  command: EntryCommand,
): ShamitiData {
  if (!Number.isSafeInteger(command.value) || command.value < 0) {
    throw new RangeError("Entry amount must be a non-negative safe money value.")
  }

  let previousValue: MoneyMinor | null
  let nextData: ShamitiData

  if (
    command.kind === "installment" ||
    command.kind === "fine" ||
    command.kind === "acc"
  ) {
    if (command.memberId === null) {
      throw new Error("Choose a share record for this entry.")
    }

    const recordIndex = data.records.findIndex(
      (record) => record.id === command.memberId,
    )
    if (recordIndex < 0) {
      throw new Error("The selected share record no longer exists.")
    }

    const record = data.records[recordIndex]
    if (!record) {
      throw new Error("The selected share record could not be loaded.")
    }

    if (command.kind === "acc") {
      // ACC is separate money from installments, but an entry may carry
      // the month it was paid in so month-wise ACC can be shown.
      if (command.monthIndex !== null) {
        assertMonthIndex(command.monthIndex)
      }

      previousValue = record.acc
      const updatedRecord = {
        ...record,
        acc: updateMonthlyValue(
          record.acc,
          command.value,
          command.mode,
        ),
      }
      nextData = {
        ...data,
        records: data.records.map((item, index) =>
          index === recordIndex ? updatedRecord : item,
        ),
      }
    } else {
      assertMonthIndex(command.monthIndex)
      const values =
        command.kind === "installment"
          ? record.installments
          : record.fines
      previousValue = values[command.monthIndex] ?? null
      const updatedValues = values.map((value, index) =>
        index === command.monthIndex
          ? updateMonthlyValue(value, command.value, command.mode)
          : value,
      )
      const updatedRecord =
        command.kind === "installment"
          ? { ...record, installments: updatedValues }
          : { ...record, fines: updatedValues }

      nextData = {
        ...data,
        records: data.records.map((item, index) =>
          index === recordIndex ? updatedRecord : item,
        ),
      }
    }
  } else {
    assertMonthIndex(command.monthIndex)
    if (command.memberId !== null) {
      throw new Error("Bank and cash entries are not assigned to a share record.")
    }

    if (command.kind === "bank-deposit") {
      const month = data.bankMonths[command.monthIndex]
      if (!month) {
        throw new Error("The selected bank-deposit month could not be loaded.")
      }
      previousValue = month.deposit
      const deposit = updateMonthlyValue(
        month.deposit,
        command.value,
        command.mode,
      )
      nextData = {
        ...data,
        bankMonths: data.bankMonths.map((item, index) =>
          index === command.monthIndex
            ? {
                ...item,
                deposit,
                calculatedBalance: sumMoney([
                  deposit,
                  -(item.cashComponent ?? 0),
                  -(item.personalDeposit ?? 0),
                ]),
              }
            : item,
        ),
      }
    } else if (command.kind === "cash-deposit") {
      previousValue = data.cashDeposits[command.monthIndex] ?? null
      nextData = {
        ...data,
        cashDeposits: data.cashDeposits.map((value, index) =>
          index === command.monthIndex
            ? updateMonthlyValue(value, command.value, command.mode)
            : value,
        ),
      }
    } else {
      previousValue = data.chequeWithdrawals[command.monthIndex] ?? null
      nextData = {
        ...data,
        chequeWithdrawals: data.chequeWithdrawals.map((value, index) =>
          index === command.monthIndex
            ? updateMonthlyValue(value, command.value, command.mode)
            : value,
        ),
      }
    }
  }

  const updatedValue = updateMonthlyValue(
    previousValue,
    command.value,
    command.mode,
  )

  if (
    command.paymentDate != null &&
    !/^\d{4}-\d{2}-\d{2}$/.test(command.paymentDate)
  ) {
    throw new Error("Payment date must be a valid date.")
  }
  if (
    command.method != null &&
    command.method !== "cash" &&
    command.method !== "bank" &&
    command.method !== "mobile"
  ) {
    throw new Error("Choose how the payment was received: cash, bank or mobile.")
  }
  const note = command.note?.trim() ? command.note.trim().slice(0, 200) : null

  return {
    ...nextData,
    transactionHistory: [
      ...data.transactionHistory,
      {
        id: command.id,
        kind: command.kind,
        mode: command.mode,
        memberId: command.memberId,
        monthIndex: command.monthIndex,
        previousValue,
        value: updatedValue,
        createdAt: command.createdAt,
        paymentDate: command.paymentDate ?? null,
        method: command.method ?? null,
        note,
      },
    ],
  }
}

export function getWorkbookDiscrepancies(
  data: ShamitiData,
  summary: FinancialSummary,
): string[] {
  if (data.transactionHistory.length > 0) {
    return []
  }

  const discrepancies: string[] = []

  data.sourceMonthlyCollectionTotals.forEach((sourceTotal, monthIndex) => {
    const calculated = summary.months[monthIndex]?.total
    if (sourceTotal !== null && calculated !== sourceTotal) {
      discrepancies.push(
        `${MONTHS[monthIndex]}: workbook ${sourceTotal}, calculated ${calculated ?? "unavailable"}`,
      )
    }
  })

  const installmentsAndAcc = addMoney(
    summary.totalInstallments,
    summary.totalAcc,
  )
  if (
    data.sourceReportedInstallmentsAndAcc !== null &&
    installmentsAndAcc !== data.sourceReportedInstallmentsAndAcc
  ) {
    discrepancies.push("Annual installments + ACC differ from the workbook total.")
  }
  if (
    data.sourceReportedAcc !== null &&
    summary.totalAcc !== data.sourceReportedAcc
  ) {
    discrepancies.push("ACC differs from the workbook total.")
  }
  if (
    data.sourceReportedFine !== null &&
    summary.totalFine !== data.sourceReportedFine
  ) {
    discrepancies.push("Fine differs from the workbook total.")
  }
  if (
    data.sourceReportedGrandTotal !== null &&
    summary.grandTotal !== data.sourceReportedGrandTotal
  ) {
    discrepancies.push("Grand total differs from the workbook total.")
  }
  if (
    data.sourceReportedBankDepositTotal !== null &&
    summary.bankDeposits !== data.sourceReportedBankDepositTotal
  ) {
    discrepancies.push("Bank deposits differ from the workbook total.")
  }
  if (
    data.sourceReportedChequeWithdrawals !== null &&
    summary.chequeWithdrawals !== data.sourceReportedChequeWithdrawals
  ) {
    discrepancies.push("Cheque withdrawals differ from the workbook total.")
  }
  if (
    data.sourceReportedNetBalance !== null &&
    summary.netBalance !== data.sourceReportedNetBalance
  ) {
    discrepancies.push("Net balance differs from the workbook total.")
  }

  return discrepancies
}
