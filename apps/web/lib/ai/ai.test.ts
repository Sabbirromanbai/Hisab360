import assert from "node:assert/strict"
import test from "node:test"
import { answerQuestion, parseAmountTaka, type AiData } from "./answer"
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
  assert.match(unpaid, /ডিসেম্বর/)
  assert.match(unpaid, /জন/)
  assert.match(answerQuestion("bank-এ কত আছে?", data), /Bank-এ আছে: ৳/)
  assert.match(answerQuestion("Ledger-এ কাকে দিতে হবে?", data), /দিতে হবে/)
  assert.match(answerQuestion("সব হিসাবের summary দাও", data), /summary/)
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

test("delete via AI is refused", () => {
  const parsed = parseAction("রহিমের entry delete করো", makeData())
  assert.equal(parsed.type, "message")
})
