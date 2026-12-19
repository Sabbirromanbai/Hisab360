import type { LedgerData, LedgerEntry } from "@/lib/ledger/types"
import { applyEntry } from "@/lib/shamiti/calculations"
import {
  allocateSplit,
  buildDueDashboard,
  normalizePersonName,
} from "@/lib/shamiti/insights"
import type {
  MoneyMinor,
  PaymentMethod,
  ShamitiData,
  ShareRecord,
} from "@/lib/shamiti/types"
import { calculateStock } from "@/lib/trading/calculations"
import type { TradingData } from "@/lib/trading/types"
import {
  BN_MONTHS,
  money,
  normalizeDigits,
  parseAmountTaka,
  parseMonthIndex,
  type AiData,
} from "./answer"

/**
 * Bangla commands that DO things (entry add, member add, settings).
 *
 * Safety rule: parsing never saves anything. It returns a preview
 * the owner must Confirm; only then does executeAction() produce the
 * new data, which the UI saves through the same storage + sync path
 * as manual entry. Delete is deliberately not supported here.
 */

export type AiAction =
  | {
      kind: "shamiti-installment"
      personName: string
      amount: MoneyMinor
      monthIndex: number
      method: PaymentMethod
      preview: string[]
    }
  | {
      kind: "shamiti-member-add"
      personName: string
      shares: number
      preview: string[]
    }
  | {
      kind: "ledger-add"
      direction: "in" | "out"
      amount: MoneyMinor
      description: string
      preview: string[]
    }
  | {
      kind: "trading-expense"
      amount: MoneyMinor
      category: string
      preview: string[]
    }
  | {
      kind: "trading-sale"
      productId: string
      productName: string
      quantity: number
      unitPrice: MoneyMinor
      preview: string[]
    }
  | {
      kind: "settings-monthly-rate"
      amountTaka: number
      preview: string[]
    }

export type ParseResult =
  | { type: "action"; action: AiAction }
  | { type: "message"; text: string }
  | { type: "none" }

function todayIso(now: Date): string {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

function findPerson(data: AiData, text: string) {
  const due = buildDueDashboard(data.shamiti, data.now.getMonth(), data.savedRate)
  const normalized = normalizePersonName(text)
  return due.people.find(
    (person) =>
      person.name.length >= 2 &&
      normalized.includes(normalizePersonName(person.name)),
  )
}

export function parseAction(rawText: string, data: AiData): ParseResult {
  const text = rawText.trim()
  const q = normalizeDigits(text).toLocaleLowerCase()
  const has = (...words: string[]) => words.some((word) => q.includes(word))
  const amount = parseAmountTaka(text)
  const monthIndex = parseMonthIndex(text) ?? data.now.getMonth()

  if (has("delete", "মুছে", "বাদ দাও", "ডিলিট")) {
    return {
      type: "message",
      text: "AI দিয়ে delete করা যাবে না — ভুলে আসল হিসাব মুছে যেতে পারে। Delete করতে হলে ওই page-এ গিয়ে নিজে করুন।",
    }
  }

  // Settings: "প্রতি share মাসে ২০০০ টাকা করে দাও" / "monthly rate 2000"
  if (has("monthly rate", "মাসিক টাকা", "প্রতি share", "প্রতি শেয়ার") && amount) {
    const amountTaka = amount / 100
    return {
      type: "action",
      action: {
        kind: "settings-monthly-rate",
        amountTaka,
        preview: [
          "⚙️ Settings বদলাবেন?",
          `প্রতি share মাসিক টাকা: ${money(amount)}`,
          "Due হিসাব এই rate দিয়েই হবে।",
        ],
      },
    }
  }

  // Member add: "নতুন সদস্য রহিম, ২টা share যোগ করো"
  if (has("নতুন সদস্য", "সদস্য যোগ", "member add", "share যোগ", "শেয়ার যোগ")) {
    const nameMatch = text.match(
      /(?:নতুন সদস্য|সদস্য যোগ করো|member add)\s*[:：]?\s*([^\d,،]+?)(?:\s*,|\s+\d|\s+share|\s+শেয়ার|$)/i,
    )
    const personName = nameMatch?.[1]?.trim().replace(/\s+/g, " ") ?? ""
    const shareMatch = normalizeDigits(text).match(/(\d+)\s*(?:টা\s*)?(?:share|শেয়ার)/i)
    const shares = shareMatch?.[1] ? Math.min(20, Math.max(1, Number(shareMatch[1]))) : 1
    if (!personName) {
      return { type: "message", text: "সদস্যের নামটা বলুন, যেমন: “নতুন সদস্য রহিম, ২টা share যোগ করো”।" }
    }
    return {
      type: "action",
      action: {
        kind: "shamiti-member-add",
        personName,
        shares,
        preview: [
          "👤 নতুন সদস্য যোগ করবেন?",
          `নাম: ${personName}`,
          `Share: ${shares}টা`,
          "আগের কোনো record বদলাবে না।",
        ],
      },
    }
  }

  // Trading sale: "<product> ৫টা বিক্রি ১০০ টাকা করে"
  if (has("বিক্রি", "sale", "sell")) {
    const product = data.trading.products.find(
      (item) => item.active && q.includes(item.name.toLocaleLowerCase()),
    )
    const qtyMatch = normalizeDigits(text).match(/(\d+)\s*(?:টা|টি|kg|কেজি|piece)?/)
    const quantity = qtyMatch?.[1] ? Number(qtyMatch[1]) : 0
    // Amount after quantity is the unit price; fall back to product price.
    const amounts = [...normalizeDigits(text).replace(/,/g, "").matchAll(/(\d+(?:\.\d{1,2})?)/g)]
      .map((match) => Number(match[1]))
    const priceTaka = amounts.length >= 2 ? amounts[amounts.length - 1]! : null
    const unitPrice = priceTaka ? Math.round(priceTaka * 100) : product?.salePrice
    if (!product || quantity <= 0 || !unitPrice) {
      return {
        type: "message",
        text: "বিক্রির entry বুঝতে পারিনি। পণ্যের নাম, পরিমাণ আর দাম বলুন, যেমন: “চাল ৫টা বিক্রি ১০০ টাকা করে”। পণ্য আগে Trading-এ থাকতে হবে।",
      }
    }
    let stockNote = ""
    try {
      const stock = calculateStock(data.trading, product.id)
      if (quantity > stock) stockNote = `\n⚠️ Stock আছে মাত্র ${stock} ${product.unit} — বিক্রি stock-এর বেশি!`
    } catch {
      stockNote = "\n⚠️ Stock হিসাব মিলছে না, Trading page-এ দেখুন।"
    }
    return {
      type: "action",
      action: {
        kind: "trading-sale",
        productId: product.id,
        productName: product.name,
        quantity,
        unitPrice,
        preview: [
          "🛒 Trading বিক্রি entry করবেন?",
          `পণ্য: ${product.name} · পরিমাণ: ${quantity} ${product.unit}`,
          `দাম: ${money(unitPrice)} করে · মোট: ${money(unitPrice * quantity)}`,
          `তারিখ: ${todayIso(data.now)}${stockNote}`,
        ],
      },
    }
  }

  // Trading expense: "trading খরচ ৫০০ টাকা পরিবহন"
  if (has("খরচ", "expense") && amount) {
    const category =
      text.replace(/.*?(?:খরচ|expense)/i, "").replace(/[০-৯\d,]+\s*(?:টাকা|taka)?/gi, "").trim() ||
      "সাধারণ খরচ"
    return {
      type: "action",
      action: {
        kind: "trading-expense",
        amount,
        category,
        preview: [
          "🧾 Trading খরচ entry করবেন?",
          `খাত: ${category}`,
          `টাকা: ${money(amount)} · তারিখ: ${todayIso(data.now)}`,
        ],
      },
    }
  }

  // Ledger add: "ledger-এ ৫০০০ টাকা ঢুকেছে বেতন" / "৫০০ টাকা দিলাম ভাড়া"
  if (
    amount &&
    (has("ledger", "ঢুকেছে", "পেয়েছি", "পেয়েছি") ||
      (has("দিলাম", "খরচ করলাম") && !findPerson(data, text)))
  ) {
    const direction: "in" | "out" = has("ঢুকেছে", "পেয়েছি", "পেয়েছি", "in") && !has("দিলাম")
      ? "in"
      : "out"
    const description =
      text
        .replace(/ledger-?এ?/i, "")
        .replace(/[০-৯\d,]+\s*(?:টাকা|taka)?/gi, "")
        .replace(/ঢুকেছে|পেয়েছি|পেয়েছি|দিলাম|entry|যোগ করো|লিখে রাখো/gi, "")
        .trim() || (direction === "in" ? "টাকা ঢুকেছে" : "টাকা দিয়েছেন")
    return {
      type: "action",
      action: {
        kind: "ledger-add",
        direction,
        amount,
        description,
        preview: [
          "📒 BL Ledger entry করবেন?",
          `বিবরণ: ${description}`,
          `${direction === "in" ? "ঢুকেছে" : "বের হয়েছে"}: ${money(amount)} · তারিখ: ${todayIso(data.now)}`,
        ],
      },
    }
  }

  // Shamiti instalment: "রহিম ১৫০০ টাকা দিছে জমা করো"
  if (amount && has("দিছে", "দিয়েছে", "দিয়েছে", "জমা কর", "জমা দাও", "installment", "কিস্তি")) {
    const person = findPerson(data, text)
    if (!person) {
      return {
        type: "message",
        text: "এই নামে সমিতিতে কাউকে পাইনি। নামটা ঠিকমতো লিখুন, অথবা আগে “নতুন সদস্য … যোগ করো” বলুন।",
      }
    }
    const method: PaymentMethod = has("bank", "ব্যাংক")
      ? "bank"
      : has("bkash", "বিকাশ", "নগদে মোবাইল", "mobile")
        ? "mobile"
        : "cash"
    return {
      type: "action",
      action: {
        kind: "shamiti-installment",
        personName: person.name,
        amount,
        monthIndex,
        method,
        preview: [
          "💰 সমিতির জমা entry করবেন?",
          `কার: ${person.name} (${person.totalShares}টা share)`,
          `কত: ${money(amount)} · মাস: ${BN_MONTHS[monthIndex]} · মাধ্যম: ${method === "cash" ? "নগদ" : method === "bank" ? "Bank" : "Mobile"}`,
          person.totalShares > 1
            ? "টাকাটা share গুলোতে due অনুযায়ী ভাগ হয়ে জমা হবে।"
            : `তারিখ: ${todayIso(data.now)}`,
        ],
      },
    }
  }

  return { type: "none" }
}

export type ExecuteResult = {
  shamiti?: ShamitiData
  ledger?: LedgerData
  trading?: TradingData
  monthlyRateTaka?: number
  doneText: string
}

/** Apply a confirmed action. Pure: returns new data, saves nothing. */
export function executeAction(
  action: AiAction,
  data: AiData,
  ledgerData: LedgerData,
  newId: () => string,
): ExecuteResult {
  const nowIso = data.now.toISOString()

  switch (action.kind) {
    case "settings-monthly-rate":
      return {
        monthlyRateTaka: action.amountTaka,
        doneText: `✅ Settings বদলে গেছে: প্রতি share মাসে ${money(action.amountTaka * 100)}।`,
      }

    case "shamiti-member-add": {
      const maxSerial = data.shamiti.records.reduce(
        (max, record) => Math.max(max, record.serial),
        0,
      )
      const maxRow = data.shamiti.records.reduce(
        (max, record) => Math.max(max, record.sourceRow),
        0,
      )
      const newRecords: ShareRecord[] = Array.from(
        { length: action.shares },
        (_, index) => ({
          id: `ai-member-${newId()}`,
          sourceRow: maxRow + 1 + index,
          serial: maxSerial + 1 + index,
          name: action.personName,
          installments: Array.from({ length: 12 }, () => null),
          acc: null,
          fines: Array.from({ length: 12 }, () => null),
          remarks: null,
        }),
      )
      return {
        shamiti: {
          ...data.shamiti,
          records: [...data.shamiti.records, ...newRecords],
        },
        doneText: `✅ ${action.personName} যোগ হয়েছে, ${action.shares}টা share।`,
      }
    }

    case "shamiti-installment": {
      const person = findPerson(data, action.personName)
      if (!person) throw new Error("সদস্যকে আর পাওয়া যাচ্ছে না।")
      const parts = allocateSplit(
        action.amount,
        person.shares.map((share) => ({ id: share.record.id, due: share.due })),
        "due",
      ).filter((part) => part.amount > 0)
      let next = data.shamiti
      for (const part of parts) {
        next = applyEntry(next, {
          id: `shamiti-${newId()}`,
          kind: "installment",
          mode: "add",
          memberId: part.id,
          monthIndex: action.monthIndex,
          value: part.amount,
          createdAt: nowIso,
          paymentDate: todayIso(data.now),
          method: action.method,
          note: "AI সহকারী দিয়ে entry",
        })
      }
      return {
        shamiti: next,
        doneText: `✅ ${action.personName}-এর ${money(action.amount)} জমা হয়েছে (${BN_MONTHS[action.monthIndex]} মাস)।`,
      }
    }

    case "ledger-add": {
      const entry: LedgerEntry = {
        id: newId(),
        date: todayIso(data.now),
        description: action.description,
        category: "AI entry",
        direction: action.direction,
        amount: action.amount,
        notes: "AI সহকারী দিয়ে entry",
        createdAt: nowIso,
        updatedAt: nowIso,
      }
      return {
        ledger: { version: 1, entries: [...ledgerData.entries, entry] },
        doneText: `✅ Ledger-এ entry হয়েছে: ${action.description} ${money(action.amount)}।`,
      }
    }

    case "trading-expense":
      return {
        trading: {
          ...data.trading,
          expenses: [
            ...data.trading.expenses,
            {
              id: newId(),
              category: action.category,
              amount: action.amount,
              date: todayIso(data.now),
              notes: "AI সহকারী দিয়ে entry",
              createdAt: nowIso,
            },
          ],
        },
        doneText: `✅ Trading খরচ entry হয়েছে: ${action.category} ${money(action.amount)}।`,
      }

    case "trading-sale":
      return {
        trading: {
          ...data.trading,
          sales: [
            ...data.trading.sales,
            {
              id: newId(),
              customerId: null,
              date: todayIso(data.now),
              reference: "",
              notes: "AI সহকারী দিয়ে entry",
              items: [
                {
                  productId: action.productId,
                  quantity: action.quantity,
                  unitPrice: action.unitPrice,
                },
              ],
              createdAt: nowIso,
            },
          ],
        },
        doneText: `✅ বিক্রি entry হয়েছে: ${action.productName} ${action.quantity}টা, মোট ${money(action.unitPrice * action.quantity)}।`,
      }
  }
}
