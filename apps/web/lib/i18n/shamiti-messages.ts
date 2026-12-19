import { MONTHS } from "@/lib/shamiti/types"
import { monthMessageKeys, type TranslationKey } from "./messages"

type Translate = (
  key: TranslationKey,
  values?: Record<string, string | number>
) => string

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
  "Amount exceeds the safe money range.": "shamiti.errors.amountOutOfRange",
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
  "Choose a month from January through December.": "shamiti.errors.chooseMonth",
  "Entry amount must be a non-negative safe money value.":
    "shamiti.errors.invalidEntryAmount",
  "Choose a share record for this entry.": "shamiti.errors.chooseShare",
  "The selected share record no longer exists.": "shamiti.errors.shareMissing",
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
  fallback: TranslationKey
): string {
  return t(errorKeys[message] ?? fallback)
}

export function translateWorkbookDiscrepancy(
  issue: string,
  t: Translate
): string {
  const monthlyMatch = /^([A-Za-z]+): workbook (.+), calculated (.+)$/.exec(
    issue
  )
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

/**
 * Plain Bangla-first labels for the due / grouping / reconciliation UI.
 * Kept here (not messages.ts) so the shamiti module owns its wording.
 * Headings carry both languages so they are clear either way.
 */
const shamitiText = {
  cloudSync: {
    bn: "আপনার হিসাব আপনার অ্যাকাউন্টে ক্লাউডে সেভ হয়। ইন্টারনেট থাকলে অন্য ফোন/কম্পিউটার থেকেও একই হিসাব দেখা যাবে।",
    en: "Your records save to your account in the cloud. With internet, the same records appear on your other phone/computer.",
  },
  lastSynced: { bn: "শেষ ক্লাউড সিঙ্ক: {time}", en: "Last cloud sync: {time}" },
  notSyncedYet: {
    bn: "এখনো ক্লাউড সিঙ্ক হয়নি — ইন্টারনেটে যুক্ত হলে সিঙ্ক হবে।",
    en: "Not synced to the cloud yet — it will sync when online.",
  },
  entrySavedCloud: {
    bn: "{kind} সেভ হয়েছে। ইন্টারনেট থাকলে ক্লাউডে সিঙ্ক হবে।",
    en: "{kind} saved. It will sync to the cloud when online.",
  },
  backupCloudNote: {
    bn: "ব্যাকআপে আপনার সব শেয়ার, লেনদেনের ইতিহাস আর ব্যাংক/নগদের হিসাব থাকে। Restore করলে বর্তমান হিসাব বদলে যাবে — তার আগে বর্তমান হিসাবের একটি কপি ডাউনলোড হবে। ক্লাউড সিঙ্ক চালু থাকলে Restore-এর পর নতুন হিসাব ক্লাউডেও যাবে।",
    en: "Backups include all shares, transaction history, and bank/cash details. Restoring replaces the current records after confirmation; a copy of the current records downloads first. With cloud sync on, the restored records then sync to the cloud.",
  },
  restoreConfirm: {
    bn: "{fileName} দিয়ে হিসাব বদলে ফেলবেন? বর্তমান হিসাবের একটি কপি আগে ডাউনলোড হবে।",
    en: "Replace the current records with {fileName}? A copy of the current records downloads first.",
  },
  sourceAdminNote: {
    bn: "পুরনো Excel ফাইলের আসল মান বদলানো হয় না। নতুন এন্ট্রি আপনার অ্যাকাউন্টে সেভ ও ক্লাউড সিঙ্ক হয়।",
    en: "Original Excel values are never changed. New entries save to your account and sync to the cloud.",
  },
  dueTitle: { bn: "বকেয়া হিসাব (Due)", en: "Due হিসাব (বকেয়া)" },
  dueDetail: {
    bn: "কে এই মাসের টাকা দেয়নি, কার কত বকেয়া — এক নজরে।",
    en: "Who has not paid this month, and how much each person owes.",
  },
  expectedAssumption: {
    bn: "ধরে নেওয়া হয়েছে: প্রতি শেয়ারে প্রতি মাসে {amount}। কারণ আগের মোট {total}টি মাসিক কিস্তির মধ্যে {sample}টিই এই টাকা। সেটিংসে আলাদা মাসিক টাকা দেওয়া নেই।",
    en: "Assumption: {amount} per share per month, because {sample} of {total} past monthly installments are exactly this amount. No monthly amount is configured in Settings.",
  },
  rateFromSetting: {
    bn: "মাসিক টাকা সেটিংস থেকে নেওয়া হয়েছে: প্রতি শেয়ারে প্রতি মাসে {amount}। বকেয়া এই টাকা দিয়েই হিসাব করা।",
    en: "Monthly amount from Settings: {amount} per share per month. Due is calculated with this amount.",
  },
  rateDefaultAssumption: {
    bn: "ধরে নেওয়া হয়েছে: প্রতি শেয়ারে প্রতি মাসে {amount} (সেটিংসে আলাদা মাসিক টাকা দেওয়া নেই)।",
    en: "Assumption: {amount} per share per month (no monthly amount is configured in Settings).",
  },
  partPaidThisMonth: {
    bn: "আংশিক দিয়েছেন / Part-paid · বাকি {amount}",
    en: "Part-paid / আংশিক দিয়েছেন · {amount} left",
  },
  partPaidDetail: {
    bn: "আংশিক দিয়েছেন / Part-paid · দিয়েছেন {paid}, বাকি {amount}",
    en: "Part-paid / আংশিক দিয়েছেন · paid {paid}, {amount} left",
  },
  notPaidAtAllThisMonth: {
    bn: "একদম দেননি / Not paid · বাকি {amount}",
    en: "Not paid at all / একদম দেননি · {amount} left",
  },
  notPaidCount: { bn: "এই মাসে দেয়নি", en: "Not paid this month" },
  peopleUnit: { bn: "{count} জন", en: "{count} people" },
  totalDue: { bn: "মোট বকেয়া", en: "Total due" },
  thisMonthShort: { bn: "এই মাসে বাকি", en: "Still missing this month" },
  allPaid: {
    bn: "সবাই এই মাসের টাকা দিয়েছে। 🎉",
    en: "Everyone has paid this month. 🎉",
  },
  dueUpto: { bn: "{month} পর্যন্ত বকেয়া", en: "Due up to {month}" },
  takeMoney: { bn: "টাকা নিন", en: "Take payment" },
  sharesUnit: { bn: "{count}টি শেয়ার", en: "{count} shares" },
  oneShare: { bn: "১টি শেয়ার", en: "1 share" },
  totalPaid: { bn: "মোট দিয়েছে", en: "Total paid" },
  paidThisMonth: { bn: "এই মাসে দিয়েছে ✓", en: "Paid this month ✓" },
  viewShares: { bn: "শেয়ারগুলো দেখুন", en: "View shares" },
  hideShares: { bn: "শেয়ার লুকান", en: "Hide shares" },
  shareNo: { bn: "শেয়ার {serial}", en: "Share {serial}" },
  unpaidMonths: { bn: "বাকি মাস", en: "Unpaid months" },
  noUnpaidMonths: { bn: "কোনো মাস বাকি নেই ✓", en: "No unpaid months ✓" },
  membersGrouped: {
    bn: "{people} জন · {shares}টি শেয়ার (একজনের সব শেয়ার একসাথে)",
    en: "{people} people · {shares} shares (one person's shares together)",
  },
  searchPerson: {
    bn: "নাম লিখে খুঁজুন…",
    en: "Search by name…",
  },
  paymentDate: { bn: "টাকা পাওয়ার তারিখ", en: "Payment date" },
  howPaid: { bn: "কীভাবে পেলেন?", en: "How was it paid?" },
  methodCash: { bn: "নগদ (Cash)", en: "Cash (নগদ)" },
  methodBank: { bn: "ব্যাংক (Bank)", en: "Bank (ব্যাংক)" },
  methodMobile: { bn: "মোবাইল ব্যাংকিং", en: "Mobile banking" },
  noteOptional: { bn: "নোট (না লিখলেও চলবে)", en: "Note (optional)" },
  notePlaceholder: { bn: "যেমন: ছেলে দিয়ে গেছে", en: "e.g. paid by his son" },
  duplicateWarning: {
    bn: "⚠️ এই শেয়ারে {month} মাসে আগেই {amount} টাকা লেখা আছে। আবার লিখলে টাকা যোগ হয়ে যাবে। ভুল করে দুইবার লিখছেন না তো?",
    en: "⚠️ {amount} is already recorded for this share in {month}. Saving again will add to it. Is this a duplicate?",
  },
  duplicateSameDate: {
    bn: "⚠️ একই তারিখে একই টাকা আগেই লেখা হয়েছে — মনে হচ্ছে দুইবার লেখা হচ্ছে!",
    en: "⚠️ The same amount was already entered on the same date — this looks like a duplicate!",
  },
  duplicateConfirm: {
    bn: "হ্যাঁ, বুঝেছি — তবুও সেভ করুন",
    en: "Yes, I understand — save anyway",
  },
  splitTitle: {
    bn: "এক টাকা সব শেয়ারে ভাগ করে দিন",
    en: "Split this payment across all shares",
  },
  splitDetail: {
    bn: "{name}-এর {count}টি শেয়ার আছে। চালু করলে টাকা ভাগ হয়ে প্রতিটি শেয়ারে লেখা হবে।",
    en: "{name} has {count} shares. Turn this on to split the payment across them.",
  },
  splitByDue: { bn: "বকেয়া অনুযায়ী ভাগ", en: "Split by due" },
  splitEqual: { bn: "সমান ভাগ", en: "Split equally" },
  accExplain: {
    bn: "ACC মানে: মাসিক কিস্তির বাইরে আলাদা শেয়ারের টাকা। এটা কিস্তির সাথে মেশে না — আলাদা হিসেবে থাকে।",
    en: "ACC means separate share money, outside the monthly installment. It is kept separate and never mixed with installments.",
  },
  fineExplain: {
    bn: "জরিমানা (Fine) মানে: দেরি করে টাকা দিলে বাড়তি টাকা। নিয়ম: প্রথম ৩ মাস ১০%, তারপর ১৫% (১০%-এর বদলে, যোগ হয় না)। এখন জরিমানা নিজে হিসাব করে লিখতে হয় — অ্যাপ নিজে থেকে বসায় না।",
    en: "Fine means extra money for late payment. Rule: 10% for the first 3 months, then 15% replacing 10% (not added on top). For now you calculate and enter it yourself — the app does not add it automatically.",
  },
  accMonthUnknown: {
    bn: "আগের ACC {amount} — কোন মাসের তা জানা নেই (পুরনো হিসাব)।",
    en: "Earlier ACC {amount} — month unknown (old records).",
  },
  reconTitle: {
    bn: "ব্যাংক ও নগদ মিল (Reconciliation)",
    en: "Bank & cash মিল (Reconciliation)",
  },
  reconDetail: {
    bn: "লাইন বাই লাইন হিসাব: আদায় + নগদ জমা − চেক উত্তোলন = Net Balance।",
    en: "Line by line: collection + cash deposits − cheque withdrawals = Net Balance.",
  },
  openingBank: {
    bn: "আগের ব্যালেন্স / Opening balance (ব্যাংক)",
    en: "Opening balance / আগের ব্যালেন্স (bank)",
  },
  bankLedgerClosing: {
    bn: "ব্যাংক লেজারের শেষ ব্যালেন্স",
    en: "Bank ledger closing balance",
  },
  netBalanceExplained: {
    bn: "Net Balance (আদায় + নগদ জমা − উত্তোলন)",
    en: "Net Balance (collection + cash − withdrawals)",
  },
  collection: {
    bn: "মোট আদায় (কিস্তি + জরিমানা)",
    en: "Total collection (installments + fines)",
  },
  collectionLine: {
    bn: "মোট আদায় (কিস্তি + জরিমানা)",
    en: "Total collection (installments + fines)",
  },
  cashDepositLine: {
    bn: "নগদ জমা (আদায়ের বাইরে আলাদা আসা টাকা)",
    en: "Cash deposits (separate money in, outside collection)",
  },
  withdrawalLine: { bn: "চেক উত্তোলন", en: "Cheque withdrawals" },
  netBalanceLine: { bn: "Net Balance (শেষ হিসাব)", en: "Net Balance (final)" },
  equation: {
    bn: "Net Balance কীভাবে হলো — লাইন বাই লাইন",
    en: "How the Net Balance is made — line by line",
  },
  balanceBeforeCashNote: {
    bn: "শুধু আদায় − উত্তোলন = {amount}। উত্তোলন এই সময়ের আদায়ের চেয়ে বেশি, তাই বাকিটা নগদ জমা / আগের টাকা থেকে মিলেছে। এটা ভুল না — আগের ব্যালেন্সের টাকাও এই হিসাবে আছে।",
    en: "Collection − withdrawals alone = {amount}. Withdrawals are bigger than this period's collection, so the rest is covered by cash deposits / earlier money. This is not an error — previous balance money is part of this account.",
  },
  bankDepositSeparateNote: {
    bn: "ব্যাংকে জমা {amount} আলাদা টেবিলে লেখা আছে। Net Balance-এ এটা আবার যোগ করা হয়নি — যোগ করলে একই টাকা দুইবার গোনা হবে।",
    en: "Bank deposits of {amount} are written in a separate table. They are not added again into the Net Balance — that would count the same money twice.",
  },
  bankLedgerTitle: {
    bn: "ব্যাংক লেজার (আলাদা হিসাব)",
    en: "Bank ledger (separate account)",
  },
  bankLedgerEquation: {
    bn: "আগের ব্যালেন্স {opening} − লেজারের উত্তোলন {withdrawals} + লেজারের জমা {deposits} = {closing}",
    en: "Opening balance {opening} − ledger withdrawals {withdrawals} + ledger deposits {deposits} = {closing}",
  },
  monthPreviousBalance: { bn: "আগের ব্যালেন্স", en: "Previous balance" },
  monthRunningNet: {
    bn: "মাস শেষে Net Balance",
    en: "Net Balance at month end",
  },
  bankDepositShort: {
    bn: "ব্যাংকে জমা (আলাদা লেখা)",
    en: "Bank deposit (written separately)",
  },
  adminSection: {
    bn: "Admin / পুরনো Excel-এর তথ্য",
    en: "Admin / old Excel details",
  },
  workbookMismatch: {
    bn: "পুরনো Excel-এর সাথে কিছু হিসাব মিলছে না — Admin অংশে দেখুন।",
    en: "Some totals differ from the old Excel file — see the admin section.",
  },
} as const

export type ShamitiTextKey = keyof typeof shamitiText

export function sText(
  locale: "bn" | "en",
  key: ShamitiTextKey,
  values?: Record<string, string | number>
): string {
  let text: string = shamitiText[key][locale]
  if (values) {
    for (const [name, value] of Object.entries(values)) {
      text = text.replaceAll(`{${name}}`, String(value))
    }
  }
  return text
}
