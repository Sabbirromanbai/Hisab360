import { summarizeLedger } from "@/lib/ledger/calculations"
import { buildDueDashboard, reconcileBankCash } from "@/lib/shamiti/insights"
import { calculateStock, summarizeTrading } from "@/lib/trading/calculations"
import { BN_MONTHS, money, type AiData } from "./answer"

/**
 * The assistant's memory: a compact snapshot of the WHOLE app
 * (Shamiti members/share/due, bank/cash, Ledger, Trading
 * product/stock/parties, settings) sent with each AI call so any
 * question can be answered from real data. Smart summary first,
 * per-person lines after; capped so it stays well inside the
 * model's token limit. Data goes only to the owner's own
 * authenticated /api/ai call — never anywhere else.
 */

const MAX_CONTEXT_CHARS = 7000

export function buildAiContext(data: AiData): string {
  const month = data.now.getMonth()
  const due = buildDueDashboard(data.shamiti, month, data.savedRate)
  const recon = reconcileBankCash(data.shamiti)
  const ledger = summarizeLedger(data.ledger)
  const trading = summarizeTrading(data.trading)

  const lines: string[] = [
    `আজকের তারিখ: ${data.now.toISOString().slice(0, 10)} (${BN_MONTHS[month]} মাস চলছে)`,
    `Settings: প্রতি share মাসিক টাকা ${money(due.monthlyRate.amount)}${data.savedRate ? " (owner save করা)" : " (data pattern থেকে ধরা)"}`,
    "",
    `সমিতি: মোট সদস্য ${due.people.length} জন, মোট share ${due.people.reduce((sum, p) => sum + p.totalShares, 0)}টা`,
    `Net Balance ${money(recon.netBalance)} · Bank ${money(recon.bankLedger.closing)} · হাতে নগদ ${money(recon.netBalance - recon.bankLedger.closing)}`,
    `মোট আদায় ${money(recon.totalCollection)} · এই মাসে আদায় ${money(recon.months[month]?.collection ?? 0)}`,
    `মোট due ${money(due.totalDue)} · এই মাসে পুরো দেয়নি ${due.notPaidThisMonth.length} জন (বাকি ${money(due.totalCurrentMonthShortfall)})`,
    "সদস্য অনুযায়ী (নাম | share | মোট জমা | due | এই মাসে বাকি):",
    ...due.people.map(
      (p) =>
        `- ${p.name} | ${p.totalShares} share | জমা ${money(p.totalPaidAll)} | due ${money(p.totalDue)} | এই মাসে বাকি ${money(p.currentMonthShortfall)}${p.currentMonthStatus === "part-paid" ? " (আংশিক)" : ""}`,
    ),
    "",
    `BL Ledger: balance ${money(ledger.net)} (${ledger.net < 0 ? "দিতে হবে/দেনা" : ledger.net > 0 ? "পাবেন/পাওনা" : "মিলে গেছে"}) · ঢুকেছে ${money(ledger.moneyIn)} · বের হয়েছে ${money(ledger.moneyOut)} · entry ${ledger.count}টা`,
    "Ledger সাম্প্রতিক entry (তারিখ | বিবরণ | ঢুকেছে/বের | টাকা):",
    ...[...data.ledger]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 25)
      .map(
        (e) =>
          `- ${e.date || "তারিখ নাই"} | ${e.description || e.category || "—"} | ${e.direction === "in" ? "ঢুকেছে" : "বের"} | ${money(e.amount)}`,
      ),
    "",
    `Trading: বিক্রি ${money(trading.sales)} (${trading.salesCount}টা) · কেনা ${money(trading.purchases)} (${trading.purchaseCount}টা) · খরচ ${money(trading.expenses)} · টাকা ঢুকেছে ${money(trading.paymentsIn)} · বের ${money(trading.paymentsOut)}`,
    "পণ্য (নাম | stock | কেনা দাম | বিক্রি দাম):",
    ...data.trading.products
      .filter((p) => p.active)
      .map(
        (p) =>
          `- ${p.name} | stock ${calculateStock(data.trading, p.id)} ${p.unit} | কেনা ${money(p.purchasePrice)} | বিক্রি ${money(p.salePrice)}`,
      ),
  ]

  if (data.trading.parties.length > 0) {
    lines.push("Trading party (নাম | ধরন):")
    for (const party of data.trading.parties.filter((p) => p.active)) {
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
        `- ${party.name} | ${party.kind === "customer" ? "ক্রেতা" : "সরবরাহকারী"} | বিক্রি ${money(sales)} | কেনা ${money(purchases)} | টাকা পেয়েছি ${money(paidIn)} | টাকা দিয়েছি ${money(paidOut)}`,
      )
    }
  }

  const text = lines.join("\n")
  return text.length > MAX_CONTEXT_CHARS
    ? `${text.slice(0, MAX_CONTEXT_CHARS)}\n…(আরো data app-এ আছে)`
    : text
}
