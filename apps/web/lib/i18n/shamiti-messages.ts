import { MONTHS } from "@/lib/shamiti/types"
import { monthMessageKeys, type TranslationKey } from "./messages"

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string

const errorKeys: Record<string, TranslationKey> = {
  "Browser storage is unavailable; saved changes were not loaded.":
    "shamiti.errors.browserStorageUnavailable",
  "Backup files must be 5 MB or smaller.": "shamiti.errors.fileTooLarge",
  "The selected backup could not be read.": "shamiti.errors.backupReadFailed",
  "Saved Shamiti data is not valid JSON and was not changed.":
    "shamiti.errors.savedDataInvalidJson",
  "Saved Shamiti data does not match the workbook format and was not changed.":
    "shamiti.errors.savedDataInvalidFormat",
  "Shamiti data is invalid and could not be backed up.":
    "shamiti.errors.invalidBackupData",
  "Backup timestamp must be a valid ISO date and time.":
    "shamiti.errors.invalidTimestamp",
  "The selected file is not valid JSON.": "shamiti.errors.invalidJson",
  "The selected file is not a HISAB360 Shamiti backup.":
    "shamiti.errors.notShamitiBackup",
  "This Shamiti backup version is not supported.":
    "shamiti.errors.unsupportedVersion",
  "The backup metadata is incomplete or invalid.":
    "shamiti.errors.invalidMetadata",
  "The backup data is invalid or does not match the Shamiti 2026 workbook.":
    "shamiti.errors.invalidBackupDataFormat",
  "Saved Shamiti data could not be read; restore was cancelled.":
    "shamiti.errors.restoreDataUnavailable",
  "Saved Shamiti data changed during confirmation. Restore was cancelled; review the current data and try again.":
    "shamiti.errors.changedDuringConfirmation",
  "Restore failed and the previous saved data could not be verified. Do not retry until storage is available.":
    "shamiti.errors.restoreRollbackUnverified",
  "Restore failed. The previous saved data was preserved.":
    "shamiti.errors.restorePreviousPreserved",
  "Enter a non-negative amount with up to two decimal places.":
    "shamiti.errors.invalidAmount",
  "Amount exceeds the safe money range.":
    "shamiti.errors.amountOutOfRange",
  "Money total exceeds the safe integer range.":
    "shamiti.errors.moneyOutOfRange",
  "Money must be a non-negative safe integer in poisha.":
    "shamiti.errors.invalidMoney",
  "Money values must be safe integer poisha amounts.":
    "shamiti.errors.invalidMoneyValue",
  "Workbook money values must be safe whole taka.":
    "shamiti.errors.invalidMoneyValue",
  "Workbook money value exceeds the safe range.":
    "shamiti.errors.amountOutOfRange",
  "Choose a month from January through December.":
    "shamiti.errors.chooseMonth",
  "Entry amount must be a non-negative safe money value.":
    "shamiti.errors.invalidEntryAmount",
  "Choose a share record for this entry.":
    "shamiti.errors.chooseShare",
  "The selected share record no longer exists.":
    "shamiti.errors.shareMissing",
  "The selected share record could not be loaded.":
    "shamiti.errors.shareUnavailable",
  "ACC entries are separate from monthly installments.":
    "shamiti.errors.accSeparate",
  "Bank and cash entries are not assigned to a share record.":
    "shamiti.errors.bankCashUnassigned",
  "The selected bank-deposit month could not be loaded.":
    "shamiti.errors.bankMonthUnavailable",
  "Current Shamiti data could not be read, so restore was cancelled.":
    "shamiti.errors.currentDataUnavailable",
}

const discrepancyKeys: Record<string, TranslationKey> = {
  "Annual installments + ACC differ from the workbook total.":
    "shamiti.reconciliation.installmentsAcc",
  "ACC differs from the workbook total.": "shamiti.reconciliation.acc",
  "Fine differs from the workbook total.": "shamiti.reconciliation.fine",
  "Grand total differs from the workbook total.":
    "shamiti.reconciliation.grandTotal",
  "Bank deposits differ from the workbook total.":
    "shamiti.reconciliation.bankDeposits",
  "Cheque withdrawals differ from the workbook total.":
    "shamiti.reconciliation.chequeWithdrawals",
  "Net balance differs from the workbook total.":
    "shamiti.reconciliation.netBalance",
}

export function translateShamitiError(
  message: string,
  t: Translate,
  fallback: TranslationKey,
): string {
  return t(errorKeys[message] ?? fallback)
}

export function translateWorkbookDiscrepancy(
  issue: string,
  t: Translate,
): string {
  const monthlyMatch =
    /^([A-Za-z]+): workbook (.+), calculated (.+)$/.exec(issue)
  if (monthlyMatch) {
    const monthIndex = MONTHS.findIndex((month) => month === monthlyMatch[1])
    const monthKey = monthMessageKeys[monthIndex]

    if (monthKey) {
      return t("shamiti.reconciliation.monthly", {
        month: t(monthKey),
        workbook: monthlyMatch[2] ?? "",
        calculated: monthlyMatch[3] ?? "",
      })
    }
  }

  const key = discrepancyKeys[issue]
  return key ? t(key) : issue
}
