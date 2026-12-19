export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const

export type MoneyMinor = number
export type MonthIndex = number
export type EntryKind =
  | "installment"
  | "acc"
  | "fine"
  | "bank-deposit"
  | "cash-deposit"
  | "cheque-withdrawal"
export type EntryMode = "add" | "replace"
export type PaymentMethod = "cash" | "bank" | "mobile"

export type ShareRecord = {
  id: string
  sourceRow: number
  serial: number
  name: string
  installments: (MoneyMinor | null)[]
  acc: MoneyMinor | null
  fines: (MoneyMinor | null)[]
  remarks: string | null
}

export type BankMonth = {
  sourceRow: number
  deposit: MoneyMinor | null
  cashComponent: MoneyMinor | null
  personalDeposit: MoneyMinor | null
  reportedBalance: MoneyMinor | null
  calculatedBalance: MoneyMinor | null
  remarks: string | null
}

export type BankLedgerSourceRow = {
  sourceRow: number
  date: string | null
  openingBalance: MoneyMinor | null
  withdrawal: MoneyMinor | null
  balance: MoneyMinor | null
  deposit: MoneyMinor | null
  runningTotal: MoneyMinor | null
  remarks: string | null
}

export type EntryHistory = {
  id: string
  kind: EntryKind
  mode: EntryMode
  memberId: string | null
  monthIndex: MonthIndex | null
  previousValue: MoneyMinor | null
  value: MoneyMinor
  createdAt: string
  /** Optional payment details (added 2026-12-19; older entries omit them). */
  paymentDate?: string | null
  method?: PaymentMethod | null
  note?: string | null
}

export type ShamitiData = {
  sourceWorkbook: string
  sourceSha256: string
  records: ShareRecord[]
  bankMonths: BankMonth[]
  cashDeposits: (MoneyMinor | null)[]
  chequeWithdrawals: (MoneyMinor | null)[]
  bankLedgerRows: BankLedgerSourceRow[]
  bankLedgerTemplateRows: number[]
  cashDepositRemark: string | null
  chequeWithdrawalRemark: string | null
  sourceMonthlyCollectionTotals: (MoneyMinor | null)[]
  sourceReportedInstallmentsAndAcc: MoneyMinor | null
  sourceReportedAcc: MoneyMinor | null
  sourceReportedFine: MoneyMinor | null
  sourceReportedGrandTotal: MoneyMinor | null
  sourceReportedBankDepositTotal: MoneyMinor | null
  sourceReportedChequeWithdrawals: MoneyMinor | null
  sourceReportedBalanceBeforeCash: MoneyMinor | null
  sourceReportedNetBalance: MoneyMinor | null
  transactionHistory: EntryHistory[]
}

export type EntryCommand = {
  id: string
  kind: EntryKind
  mode: EntryMode
  memberId: string | null
  monthIndex: MonthIndex | null
  value: MoneyMinor
  createdAt: string
  paymentDate?: string | null
  method?: PaymentMethod | null
  note?: string | null
}

export type MonthlySummary = {
  installments: MoneyMinor
  fine: MoneyMinor
  total: MoneyMinor
}

export type FinancialSummary = {
  totalRecords: number
  totalInstallments: MoneyMinor
  totalAcc: MoneyMinor
  totalFine: MoneyMinor
  grandTotal: MoneyMinor
  totalDue: null
  months: MonthlySummary[]
  bankDeposits: MoneyMinor
  bankCashComponents: MoneyMinor
  personalDeposits: MoneyMinor
  cashDeposits: MoneyMinor
  chequeWithdrawals: MoneyMinor
  netBalance: MoneyMinor
}
