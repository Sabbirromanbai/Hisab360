import {
  countLedgerDataQualityIssues,
  formatSignedLedgerMoney,
  ledgerNetState,
  summarizeLedger,
} from "@/lib/ledger/calculations"
import type { LedgerEntry } from "@/lib/ledger/types"
import { buildDueDashboard, reconcileBankCash } from "@/lib/shamiti/insights"
import type { MoneyMinor, ShamitiData } from "@/lib/shamiti/types"
import { calculateStock, summarizeTrading } from "@/lib/trading/calculations"
import { extractNameQuery, nameMatchScore, searchPeople } from "./person"
import { formatMoney } from "@/lib/trading/money"
import type { TradingData } from "@/lib/trading/types"

/**
 * Bangla question answering over the app's own synced data.
 *
 * Every number comes from the existing calculation logic
 * (lib/shamiti/insights.ts, lib/ledger/calculations.ts,
 * lib/trading/calculations.ts) — nothing is invented. This runs
 * fully on-device (rule-based). If the owner later sets a free AI
 * API key in the server env, /api/ai only rephrases these facts;
 * the numbers still come from here.
 */

export type AiData = {
  shamiti: ShamitiData
  ledger: LedgerEntry[]
  trading: TradingData
  /** Owner-saved monthly rate per share (poisha), if any. */
  savedRate: MoneyMinor | null
  now: Date
}

export const AI_EXAMPLE_QUESTIONS = [
  "কে এই মাসে টাকা দেয়নি?",
  "কার কত due?",
  "bank-এ কত আছে?",
  "Ledger-এ কাকে দিতে হবে?",
  "সব হিসাবের summary দাও",
] as const

export const BN_MONTHS = [
  "জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন",
  "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর",
] as const

const EN_MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
]

/** ১৫০০ -> 1500, also handles commas. */
export function normalizeDigits(text: string): string {
  return text.replace(/[০-৯]/g, (digit) =>
    String("০১২৩৪৫৬৭৮৯".indexOf(digit)),
  )
}

/** First taka amount in the text, in poisha. "১৫০০ টাকা" -> 150000. */
export function parseAmountTaka(text: string): MoneyMinor | null {
  const match = normalizeDigits(text).replace(/,/g, "").match(/(\d+(?:\.\d{1,2})?)/)
  if (!match?.[1]) return null
  const taka = Number(match[1])
  if (!Number.isFinite(taka) || taka <= 0) return null
  return Math.round(taka * 100)
}

/** Month named in the text (Bangla or English), else null. */
export function parseMonthIndex(text: string): number | null {
  const lower = text.toLocaleLowerCase()
  for (let index = 0; index < 12; index += 1) {
    if (lower.includes(BN_MONTHS[index]!) || lower.includes(EN_MONTHS[index]!)) {
      return index
    }
  }
  return null
}

export function money(amount: MoneyMinor): string {
  return amount < 0
    ? `−${formatMoney(Math.abs(amount), "bn")}`
    : formatMoney(amount, "bn")
}

function listLines(lines: string[], limit = 10): string {
  if (lines.length <= limit) return lines.join("\n")
  return [...lines.slice(0, limit), `…আরো ${lines.length - limit} জন`].join("\n")
}

/**
 * Greeting intent, matched the way the owner actually greeted:
 * সালাম দিলে সালামের উত্তর, hi/hello বললে hi-ই ফেরত।
 * Latin greetings need word boundaries so "this" is not "hi".
 */
export function greetingReply(rawQuestion: string): string | null {
  const q = rawQuestion.trim().toLocaleLowerCase()
  if (/সালাম|assalam|salam/.test(q)) {
    return "ওয়ালাইকুম আসসালাম! 😊 আমি আপনার হিসাব সহকারী। জিজ্ঞেস করুন, যেমন: “কে এই মাসে টাকা দেয়নি?” অথবা entry করতে বলুন: “রহিম ১৫০০ টাকা দিছে, জমা করো”।"
  }
  if (/কেমন আছ|how are you/.test(q)) {
    return "আলহামদুলিল্লাহ, ভালো আছি 😊 আপনি কেমন আছেন? হিসাবের কিছু জানতে চাইলে জিজ্ঞেস করুন, যেমন: “কার কত due?”"
  }
  if (/\b(hi|hello|hey)\b|হাই|হ্যালো/.test(q)) {
    return "Hi! 👋 আমি আপনার হিসাব সহকারী। হিসাবের কিছু জানতে চাইলে জিজ্ঞেস করুন, যেমন: “কে এই মাসে টাকা দেয়নি?” অথবা entry করতে বলুন: “রহিম ১৫০০ টাকা দিছে, জমা করো”।"
  }
  return null
}


/** Full hisab of one person from every module that mentions them. */
export function personReport(
  name: string,
  data: AiData,
  due: ReturnType<typeof buildDueDashboard>,
  month: number,
): string {
  const lines: string[] = [`👤 ${name}-এর পুরো হিসাব:`]
  const person = due.people.find((item) => nameMatchScore(name, item.name) >= 88)
  if (person) {
    lines.push(
      `সমিতি: ${person.totalShares}টা share · মোট জমা ${money(person.totalPaidAll)} · Due (${BN_MONTHS[month]} পর্যন্ত) ${money(person.totalDue)}`,
      person.currentMonthShortfall > 0
        ? `${BN_MONTHS[month]} মাসে বাকি: ${money(person.currentMonthShortfall)}${person.currentMonthStatus === "part-paid" ? " (আংশিক দিয়েছেন)" : ""}`
        : `${BN_MONTHS[month]} মাসের টাকা দেওয়া হয়ে গেছে ✅`,
    )
  }
  const ledgerEntries = data.ledger.filter(
    (entry) =>
      nameMatchScore(name, entry.description) >= 62 ||
      nameMatchScore(name, entry.category) >= 80,
  )
  if (ledgerEntries.length > 0) {
    const moneyIn = ledgerEntries.filter((e) => e.direction === "in").reduce((t, e) => t + e.amount, 0)
    const moneyOut = ledgerEntries.filter((e) => e.direction === "out").reduce((t, e) => t + e.amount, 0)
    lines.push(
      `BL Ledger: ${ledgerEntries.length}টা entry · ঢুকেছে ${money(moneyIn)} · বের হয়েছে ${money(moneyOut)} · net ${money(moneyIn - moneyOut)}`,
    )
  }
  const party = data.trading.parties.find((item) => nameMatchScore(name, item.name) >= 80)
  if (party) {
    const sales = data.trading.sales
      .filter((s) => s.customerId === party.id)
      .reduce((sum, s) => sum + s.items.reduce((t, i) => t + i.quantity * i.unitPrice, 0), 0)
    const purchases = data.trading.purchases
      .filter((p) => p.supplierId === party.id)
      .reduce((sum, p) => sum + p.items.reduce((t, i) => t + i.quantity * i.unitPrice, 0), 0)
    const paidIn = data.trading.payments
      .filter((p) => p.partyId === party.id && p.direction === "in")
      .reduce((sum, p) => sum + p.amount, 0)
    const paidOut = data.trading.payments
      .filter((p) => p.partyId === party.id && p.direction === "out")
      .reduce((sum, p) => sum + p.amount, 0)
    lines.push(
      `Trading (${party.kind === "customer" ? "ক্রেতা" : "সরবরাহকারী"}): বিক্রি ${money(sales)} · কেনা ${money(purchases)} · টাকা পেয়েছি ${money(paidIn)} · টাকা দিয়েছি ${money(paidOut)}`,
    )
  }
  if (lines.length === 1) lines.push("এই নামে সমিতি/Ledger/Trading-এ কোনো হিসাব পেলাম না।")
  return lines.join("\n")
}

/**
 * Returns the data/greeting answer, or null when the question is a
 * general one this rule layer cannot answer — the caller then sends
 * it to the real AI model instead of showing a template.
 */
export function answerQuestion(rawQuestion: string, data: AiData): string | null {
  const question = rawQuestion.trim()
  const q = normalizeDigits(question).toLocaleLowerCase()
  const month = parseMonthIndex(question) ?? data.now.getMonth()
  const due = buildDueDashboard(data.shamiti, month, data.savedRate)
  const recon = reconcileBankCash(data.shamiti)
  const ledger = summarizeLedger(data.ledger)

  const has = (...words: string[]) => words.some((word) => q.includes(word))

  // Person lookup across Shamiti + Ledger + Trading. Names are
  // stored in English, the owner asks in Bangla / partial /
  // misspelled — lib/ai/person.ts folds both sides phonetically.
  const isAction = has("জমা কর", "entry", "যোগ কর", "add কর", "লিখে রাখ", "বসাও")
  const wantsPerson =
    !isAction &&
    has("কত", "due", "বাকি", "দিছে", "দিয়েছে", "share", "শেয়ার", "খুঁজ", "search", "তথ্য", "হিসাব", "hisab", "পাবো", "দিতে")
  if (wantsPerson) {
    const nameQuery = extractNameQuery(question)
    const candidates = [
      ...due.people.map((item) => ({ name: item.name, source: "সমিতি" })),
      ...data.trading.parties.map((party) => ({ name: party.name, source: "Trading" })),
      ...data.ledger
        .map((entry) => entry.description.trim())
        .filter((name) => name.length >= 2 && name.split(/\s+/).length <= 4)
        .map((name) => ({ name, source: "Ledger" })),
    ]
    // Long sentence = general question, not a name lookup.
    const matches =
      nameQuery && nameQuery.split(/\s+/).length <= 3
        ? searchPeople(nameQuery, candidates)
        : []
    const best = matches[0]
    const second = matches[1]
    // Confident match (unique best, even with spelling distance):
    // সরাসরি পুরো হিসাব দাও — spelling suggest করে আবার জিজ্ঞেস
    // করতে বলা যাবে না। শুধু কাছাকাছি কয়েকজন মিললেই জিজ্ঞেস করো।
    if (best && best.score >= 54 && (!second || best.score - second.score >= 8 || best.score >= 88)) {
      return personReport(best.name, data, due, month)
    }
    if (best && best.score >= 54) {
      const options = matches.slice(0, 4).map((m) => `• ${m.name} (${m.source})`)
      return `“${nameQuery}” নামে কয়েকজন পেলাম, কার হিসাব চান?\n${options.join("\n")}\nপুরো নামটা লিখে জিজ্ঞেস করুন।`
    }
    if (nameQuery && nameQuery.split(/\s+/).length <= 3 && has("খুঁজ", "search", "তথ্য", "হিসাব", "hisab")) {
      const near = searchPeople(nameQuery, candidates)
      const suggest = (near.length > 0 ? near : candidates.slice(0, 3).map((c) => ({ ...c, score: 0 })))
        .slice(0, 4)
        .map((m) => `• ${m.name} (${m.source})`)
      return `“${nameQuery}” নামে কাউকে পেলাম না। কাছাকাছি নামগুলো:\n${suggest.join("\n")}\nনামটা ঠিক করে আবার জিজ্ঞেস করুন।`
    }
  }

  if (has("দেয়নি", "দেয়নি", "দেয় নাই", "not paid", "কে কে বাকি", "কারা বাকি")) {
    if (due.notPaidThisMonth.length === 0) {
      return `${BN_MONTHS[month]} মাসে সবাই টাকা দিয়ে দিয়েছে ✅`
    }
    const lines = due.notPaidThisMonth.map(
      (item) =>
        `• ${item.name} — বাকি ${money(item.currentMonthShortfall)}${item.currentMonthStatus === "part-paid" ? " (আংশিক দিয়েছেন)" : ""}`,
    )
    return `${BN_MONTHS[month]} মাসে যারা পুরো টাকা দেয়নি (${due.notPaidThisMonth.length} জন):\n${listLines(lines)}\nমোট বাকি এই মাসে: ${money(due.totalCurrentMonthShortfall)}`
  }

  if (has("due", "বাকি কত", "কার কত", "মোট বাকি")) {
    const lines = due.people
      .filter((item) => item.totalDue > 0)
      .map((item) => `• ${item.name} (${item.totalShares} share) — due ${money(item.totalDue)}`)
    if (lines.length === 0) return "কারো কোনো due নাই ✅"
    return `কার কত due (${BN_MONTHS[month]} পর্যন্ত, প্রতি share মাসে ${money(due.monthlyRate.amount)} ধরে):\n${listLines(lines)}\nমোট due: ${money(due.totalDue)}`
  }

  if (has("bank", "ব্যাংক")) {
    return [
      `Bank-এ আছে: ${money(recon.bankLedger.closing)}`,
      `(আগের ব্যালেন্স ${money(recon.bankLedger.opening)} + জমা ${money(recon.bankLedger.totalDeposits)} − উত্তোলন ${money(recon.bankLedger.totalWithdrawals)})`,
      `সমিতির Net Balance: ${money(recon.netBalance)}`,
    ].join("\n")
  }

  if (has("cash", "নগদ", "হাতে কত")) {
    const cashInHand = recon.netBalance - recon.bankLedger.closing
    return [
      `সমিতির Net Balance: ${money(recon.netBalance)}`,
      `Bank-এ: ${money(recon.bankLedger.closing)}`,
      `হাতে নগদ (Net − Bank): ${money(cashInHand)}`,
    ].join("\n")
  }

  if (has("আদায়", "আদায়", "collection", "উঠেছে", "জমা হয়েছে মোট")) {
    const monthRecon = recon.months[month]
    return [
      `${BN_MONTHS[month]} মাসে আদায়: ${money(monthRecon?.collection ?? 0)}`,
      `সারা বছরে মোট আদায়: ${money(recon.totalCollection)}`,
      `Net Balance: ${money(recon.netBalance)}`,
    ].join("\n")
  }

  if (has("ledger", "পাবো", "পাওনা", "দেনা", "দিতে হবে", "bl ")) {
    const state = ledgerNetState(ledger.net)
    const label =
      state === "payable"
        ? "আপনাকে দিতে হবে (দেনা)"
        : state === "receivable"
          ? "আপনি পাবেন (পাওনা)"
          : "হিসাব মিলে গেছে"
    const quality = countLedgerDataQualityIssues(data.ledger)
    return [
      `BL Ledger balance: ${formatSignedLedgerMoney(ledger.net, "bn")} — ${label}`,
      `মোট ঢুকেছে: ${money(ledger.moneyIn)} · মোট বের হয়েছে: ${money(ledger.moneyOut)} · entry ${ledger.count}টা`,
      quality.affectedEntries > 0
        ? `⚠️ ${quality.affectedEntries}টা entry-তে date/category ঠিক করা বাকি।`
        : "সব entry-র date/category ঠিক আছে ✅",
    ].join("\n")
  }

  if (has("trading", "বিক্রি", "কেনা", "stock", "মজুদ", "পণ্য")) {
    const summary = summarizeTrading(data.trading)
    const lowStock = data.trading.products
      .filter((product) => product.active)
      .map((product) => ({ product, stock: calculateStock(data.trading, product.id) }))
      .filter((item) => item.stock <= item.product.reorderLevel)
    return [
      `Trading বিক্রি: ${money(summary.sales)} (${summary.salesCount}টা) · কেনা: ${money(summary.purchases)} (${summary.purchaseCount}টা)`,
      `খরচ: ${money(summary.expenses)} · টাকা ঢুকেছে: ${money(summary.paymentsIn)} · বের হয়েছে: ${money(summary.paymentsOut)}`,
      lowStock.length > 0
        ? `⚠️ Stock কম: ${lowStock.map((item) => `${item.product.name} (${item.stock} ${item.product.unit})`).join(", ")}`
        : "সব পণ্যের stock ঠিক আছে ✅",
    ].join("\n")
  }

  if (has("summary", "সারাংশ", "সব হিসাব", "report", "রিপোর্ট", "অবস্থা")) {
    const summary = summarizeTrading(data.trading)
    return [
      `📋 সব হিসাবের summary (${BN_MONTHS[month]} পর্যন্ত):`,
      `• সমিতি: Net Balance ${money(recon.netBalance)} · Bank ${money(recon.bankLedger.closing)} · মোট due ${money(due.totalDue)} · এই মাসে বাকি ${due.notPaidThisMonth.length} জন`,
      `• BL Ledger: ${formatSignedLedgerMoney(ledger.net, "bn")} (${ledgerNetState(ledger.net) === "payable" ? "দিতে হবে" : ledgerNetState(ledger.net) === "receivable" ? "পাবেন" : "মিলে গেছে"})`,
      `• Trading: বিক্রি ${money(summary.sales)} · কেনা ${money(summary.purchases)} · খরচ ${money(summary.expenses)}`,
    ].join("\n")
  }

  const greeting = greetingReply(question)
  if (greeting) return greeting

  // General question: no data intent matched. Null tells the caller
  // to ask the real AI model; the template below is only the
  // offline / no-key fallback.
  return null
}

export const AI_FALLBACK_TEXT = [
  "এটা আমি বুঝতে পারিনি। এভাবে জিজ্ঞেস করে দেখুন:",
  ...AI_EXAMPLE_QUESTIONS.map((example) => `• ${example}`),
  "Entry করতে: “রহিম ১৫০০ টাকা দিছে, জমা করো”",
].join("\n")
