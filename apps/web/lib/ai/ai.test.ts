import assert from "node:assert/strict"
import test from "node:test"
import { answerQuestion, parseAmountTaka, type AiData } from "./answer"
import { extractNameQuery, nameMatchScore, searchPeople } from "./person"
import { executeAction, parseAction } from "./actions"
import { initialShamitiData } from "@/lib/shamiti/source-2026"
import { isValidShamitiData } from "@/lib/shamiti/storage"
import type { TradingData } from "@/lib/trading/types"

const emptyTrading: TradingData = {
  products: [
    {
      id: "p1", name: "চাল", sku: "", unit: "বস্তা", openingStock: 10,
      reorderLevel: 2, purchasePrice: 100_00, salePrice: 120_00,
      active: true, createdAt: "", updatedAt: "",
    },
  ],
  parties: [], purchases: [], sales: [], expenses: [], payments: [],
}

function makeData(): AiData {
  return {
    shamiti: structuredClone(initialShamitiData),
    ledger: [
      {
        id: "l1", date: "2026-12-01", description: "test", category: "x",
        direction: "out", amount: 500_00, notes: "", createdAt: "", updatedAt: "",
      },
    ],
    trading: structuredClone(emptyTrading),
    savedRate: null,
    now: new Date(2026, 11, 19),
  }
}

test("parses Bangla digit amounts", () => {
  assert.equal(parseAmountTaka("রহিম ১৫০০ টাকা দিছে"), 1500_00)
  assert.equal(parseAmountTaka("1,500 taka"), 1500_00)
  assert.equal(parseAmountTaka("টাকা নাই"), null)
})

test("answers who has not paid and bank balance from real logic", () => {
  const data = makeData()
  const unpaid = answerQuestion("কে এই মাসে টাকা দেয়নি?", data)
  assert.match(unpaid ?? "", /ডিসেম্বর/)
  assert.match(unpaid ?? "", /জন/)
  assert.match(answerQuestion("bank-এ কত আছে?", data) ?? "", /Bank-এ আছে: ৳/)
  assert.match(answerQuestion("Ledger-এ কাকে দিতে হবে?", data) ?? "", /দিতে হবে/)
  assert.match(answerQuestion("সব হিসাবের summary দাও", data) ?? "", /summary/)
})

test("instalment command previews first, saves only on execute", () => {
  const data = makeData()
  const name = data.shamiti.records[0]!.name
  const parsed = parseAction(`${name} ১৫০০ টাকা দিছে, জমা করো`, data)
  assert.equal(parsed.type, "action")
  if (parsed.type !== "action") return
  assert.equal(parsed.action.kind, "shamiti-installment")
  assert.match(parsed.action.preview.join("\n"), /Confirm|জমা entry/)
  // Parsing alone changed nothing.
  assert.deepEqual(data.shamiti, initialShamitiData)
  const result = executeAction(parsed.action, data, { version: 1, entries: [] }, () => "test-id")
  assert.ok(result.shamiti)
  assert.equal(result.shamiti.transactionHistory.length, data.shamiti.transactionHistory.length + 1)
  assert.ok(isValidShamitiData(result.shamiti, initialShamitiData))
})

test("member add appends records that still validate", () => {
  const data = makeData()
  const parsed = parseAction("নতুন সদস্য করিম উদ্দিন, ২টা share যোগ করো", data)
  assert.equal(parsed.type, "action")
  if (parsed.type !== "action") return
  const result = executeAction(parsed.action, data, { version: 1, entries: [] }, (() => { let n = 0; return () => `m${++n}` })())
  assert.equal(result.shamiti?.records.length, data.shamiti.records.length + 2)
  assert.ok(isValidShamitiData(result.shamiti, initialShamitiData))
})

test("ledger, expense, sale and settings actions parse + execute", () => {
  const data = makeData()
  const ledger = parseAction("ledger-এ ৫০০০ টাকা ঢুকেছে বেতন", data)
  assert.equal(ledger.type, "action")
  if (ledger.type === "action") {
    const result = executeAction(ledger.action, data, { version: 1, entries: [] }, () => "l9")
    assert.equal(result.ledger?.entries[0]?.amount, 5000_00)
    assert.equal(result.ledger?.entries[0]?.direction, "in")
  }
  const expense = parseAction("trading খরচ ৫০০ টাকা পরিবহন", data)
  assert.equal(expense.type, "action")
  if (expense.type === "action") assert.equal(expense.action.kind, "trading-expense")

  const sale = parseAction("চাল ৫টা বিক্রি ১২০ টাকা করে", data)
  assert.equal(sale.type, "action")
  if (sale.type === "action") {
    const result = executeAction(sale.action, data, { version: 1, entries: [] }, () => "s1")
    assert.equal(result.trading?.sales[0]?.items[0]?.quantity, 5)
  }
  const rate = parseAction("প্রতি share মাসিক টাকা ২০০০ করে দাও", data)
  assert.equal(rate.type, "action")
  if (rate.type === "action") {
    const result = executeAction(rate.action, data, { version: 1, entries: [] }, () => "r1")
    assert.equal(result.monthlyRateTaka, 2000)
  }
})

test("greeting matches how the owner greeted", () => {
  const data = makeData()
  // hi/hello -> hi back, never a salam reply.
  for (const q of ["hi", "Hi!", "hello", "হাই", "হ্যালো"]) {
    const reply = answerQuestion(q, data)
    assert.match(reply ?? "", /^Hi!/, q)
    assert.doesNotMatch(reply ?? "", /ওয়ালাইকুম/, q)
  }
  // সালাম দিলে ওয়ালাইকুম আসসালাম।
  for (const q of ["আসসালামু আলাইকুম", "সালাম", "assalamu alaikum"]) {
    assert.match(answerQuestion(q, data) ?? "", /ওয়ালাইকুম আসসালাম/, q)
  }
  assert.match(answerQuestion("কেমন আছো?", data) ?? "", /ভালো আছি/)
  // "hi" inside another word is not a greeting.
  assert.equal(answerQuestion("this is a test", data), null)
})

test("general question goes to real AI (null), data question stays on data", () => {
  const data = makeData()
  assert.equal(answerQuestion("ছোট ব্যবসায় হিসাব রাখার ৩টা টিপস দাও", data), null)
  assert.equal(answerQuestion("আজ আবহাওয়া কেমন?", data), null)
  assert.match(answerQuestion("কে এই মাসে টাকা দেয়নি?", data) ?? "", /জন/)
  assert.match(answerQuestion("hi, কার কত due?", data) ?? "", /due/)
})

test("person search: Bangla name, partial, spelling variation", () => {
  const data = makeData()
  // Stored names are English (BAPPA/RANA); owner asks in Bangla.
  assert.match(answerQuestion("বাপ্পার হিসাব দাও", data) ?? "", /BAPPA.*পুরো হিসাব/s)
  assert.match(answerQuestion("রানার কত due?", data) ?? "", /RANA/)
  assert.match(answerQuestion("bapa-r hisab dao", data) ?? "", /BAPPA/)
  assert.match(answerQuestion("Bappa share কয়টা?", data) ?? "", /share/)
  // Confident Bangla match: সরাসরি হিসাব, spelling suggest না।
  const direct = answerQuestion("বাপ্পার হিসাবটা দেখাও", data) ?? ""
  assert.match(direct, /BAPPA.*পুরো হিসাব/s)
  assert.doesNotMatch(direct, /আবার জিজ্ঞেস/)
  // Spelling একটু ভুল হলেও unique match হলে সরাসরি হিসাব।
  assert.match(answerQuestion("রুনুর হিসাব দাও", data) ?? "", /RANA.*পুরো হিসাব/s)
  // Unknown person: suggest close names instead of silence.
  const missing = answerQuestion("জরিনার হিসাব দাও", data) ?? ""
  assert.match(missing, /পেলাম না|কয়েকজন/)
})

test("person match: short names, vowel variants, y/w/q spellings", () => {
  // ছোট নামে শুরুর vowel বদল: অমর=amar vs OMAR, এনাম vs INAM —
  // আগে first-letter guard-এ score 0 হয়ে "register-এ নাই" বলত।
  assert.ok(nameMatchScore("অমর", "OMAR") >= 54)
  assert.ok(nameMatchScore("এনাম", "INAM") >= 54)
  assert.ok(nameMatchScore("অনিক", "ONIK") >= 54)
  assert.ok(nameMatchScore("ইমরান", "EMRAN") >= 54)
  // য়/y, ব-ফলা/w, ক/q, সৈ/ai, চৌ/ou-ow
  assert.ok(nameMatchScore("মিয়া", "MIA") >= 80)
  assert.ok(nameMatchScore("ইউসুফ", "YUSUF") >= 80)
  assert.ok(nameMatchScore("ইয়াসিন", "YASIN") >= 54)
  assert.ok(nameMatchScore("বিশ্বাস", "BISWAS") >= 80)
  assert.ok(nameMatchScore("স্বপন", "SWAPAN") >= 80)
  assert.ok(nameMatchScore("তারিক", "TARIQ") >= 80)
  assert.ok(nameMatchScore("সৈকত", "SAIKAT") >= 54)
  assert.ok(nameMatchScore("চৌধুরী", "CHOWDHURY") >= 54)
  // মোহাম্মদ = MD, হোসেন = HOSSAIN (collapsed-form variants)
  assert.ok(nameMatchScore("মোহাম্মদ রহিম", "MD RAHIM") >= 80)
  assert.ok(nameMatchScore("হোসেন", "HOSSAIN") >= 54)
  // নামের শেষে র থাকলে possessive কাটায় ভাঙবে না
  const sagor = searchPeople(extractNameQuery("সাগর হিসাব দাও"), [
    { name: "SAGOR", source: "সমিতি" },
    { name: "RANA", source: "সমিতি" },
  ])
  assert.equal(sagor[0]?.name, "SAGOR")
  assert.ok((sagor[0]?.score ?? 0) >= 80)
  // অন্য মানুষ ভুল করে মিলবে না
  assert.equal(nameMatchScore("জরিনা", "RANA"), 0)
})

test("person report joins Shamiti + Ledger + Trading", () => {
  const data = makeData()
  data.ledger.push({
    id: "l2", date: "2026-12-05", description: "BAPPA", category: "x",
    direction: "in", amount: 2000_00, notes: "", createdAt: "", updatedAt: "",
  })
  data.trading.parties.push({
    id: "t1", kind: "customer", name: "Bappa Traders", phone: "", email: "",
    address: "", active: true, createdAt: "", updatedAt: "",
  })
  const report = answerQuestion("বাপ্পার পুরো হিসাব দাও", data) ?? ""
  assert.match(report, /সমিতি:/)
  assert.match(report, /BL Ledger:/)
})

test("AI context carries the whole app, capped", async () => {
  const { buildAiContext } = await import("./context")
  const context = buildAiContext(makeData())
  assert.match(context, /সমিতি:/)
  assert.match(context, /BAPPA/)
  assert.match(context, /BL Ledger:/)
  assert.match(context, /Trading:/)
  assert.match(context, /চাল/)
  assert.ok(context.length <= 7100)
})

test("delete via AI is refused", () => {
  const parsed = parseAction("রহিমের entry delete করো", makeData())
  assert.equal(parsed.type, "message")
})
