/**
 * Person search for the AI assistant.
 *
 * Member names are stored in English (e.g. "BAPPA", "RANA") but the
 * owner asks in Bangla ("বাপ্পার হিসাব দাও", "রানার কত due?"), with
 * partial names and spelling variations. So matching folds both
 * sides to a phonetic Latin form: Bangla is transliterated, then
 * common spelling variants (ph/f, sh/s, double letters, aa/a…)
 * collapse to one key. Edit distance catches the rest.
 */

const BN_TO_LATIN: Record<string, string> = {
  অ: "a", আ: "a", ই: "i", ঈ: "i", উ: "u", ঊ: "u", ঋ: "ri", এ: "e",
  ঐ: "oi", ও: "o", ঔ: "ou",
  ক: "k", খ: "kh", গ: "g", ঘ: "gh", ঙ: "ng",
  চ: "ch", ছ: "chh", জ: "j", ঝ: "jh", ঞ: "n",
  ট: "t", ঠ: "th", ড: "d", ঢ: "dh", ণ: "n",
  ত: "t", থ: "th", দ: "d", ধ: "dh", ন: "n",
  প: "p", ফ: "f", ব: "b", ভ: "bh", ম: "m",
  য: "j", র: "r", ল: "l", শ: "sh", ষ: "sh", স: "s", হ: "h",
  ড়: "r", ঢ়: "rh", য়: "y",
  "া": "a", "ি": "i", "ী": "i", "ু": "u", "ূ": "u", "ৃ": "ri", "ে": "e",
  "ৈ": "oi", "ো": "o", "ৌ": "ou", "ং": "ng", "ঃ": "h", "ঁ": "", "্": "",
  "০": "0", "১": "1", "২": "2", "৩": "3", "৪": "4",
  "৫": "5", "৬": "6", "৭": "7", "৮": "8", "৯": "9",
}

export function banglaToLatin(text: string): string {
  return [...text].map((char) => BN_TO_LATIN[char] ?? char).join("")
}

/** Phonetic fold: bappa/বাপ্পা -> bapa, rahman/রহমান -> rahaman-ish key. */
export function foldName(text: string): string {
  let folded = banglaToLatin(text)
    .toLocaleLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  folded = folded
    .replace(/ph/g, "f")
    .replace(/bh/g, "b")
    .replace(/sh/g, "s")
    .replace(/chh/g, "ch")
    .replace(/kh/g, "k")
    .replace(/gh/g, "g")
    .replace(/jh/g, "j")
    .replace(/th/g, "t")
    .replace(/dh/g, "d")
    .replace(/v/g, "b")
    .replace(/z/g, "j")
    .replace(/aa+/g, "a")
    .replace(/ee+/g, "i")
    .replace(/oo+/g, "u")
    .replace(/(.)\1+/g, "$1")
  // Common name variants.
  folded = folded
    .replace(/\bmd\b|\bmohammad\b|\bmuhammad\b|\bmohammed\b|\bmuhammed\b/g, "md")
    .replace(/\bhossain\b|\bhossen\b|\bhusain\b|\bhussain\b/g, "hossain")
    .replace(/\bahmed\b|\bahmad\b/g, "ahmed")
    .replace(/\brahman\b/g, "rahaman")
  return folded
}

function editDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j += 1) rows[0]![j] = j
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      rows[i]![j] = Math.min(
        rows[i - 1]![j]! + 1,
        rows[i]![j - 1]! + 1,
        rows[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    }
  }
  return rows[a.length]![b.length]!
}

/** 0 = no match … 100 = exact. Compares folded forms token by token. */
export function nameMatchScore(query: string, candidate: string): number {
  const q = foldName(query)
  const c = foldName(candidate)
  if (!q || !c) return 0
  if (q === c) return 100
  const qTokens = q.split(" ")
  const cTokens = c.split(" ")
  // Every query token appears in the candidate (partial name).
  if (qTokens.every((token) => cTokens.includes(token))) return 90
  if (cTokens.every((token) => qTokens.includes(token))) return 88
  // Prefix / substring (partial typing).
  if (q.length >= 3 && (c.includes(q) || q.includes(c))) return 80
  if (qTokens.some((token) => token.length >= 3 && cTokens.some((ct) => ct.startsWith(token) || token.startsWith(ct)))) {
    return 72
  }
  // Spelling variation: small edit distance on the whole name or a token.
  // প্রথম অক্ষর মিলতে হবে, নাহলে অন্য মানুষ ভুল করে মিলে যায়
  // (জরিনা -> RANA জাতীয় false match আটকাতে)।
  const distance = editDistance(q.replace(/ /g, ""), c.replace(/ /g, ""))
  const longest = Math.max(q.length, c.length)
  if (distance <= 2 && longest >= 4 && q[0] === c[0]) return 70 - distance * 8
  const tokenDistance = Math.min(
    ...qTokens.flatMap((token) =>
      cTokens
        .filter((ct) => ct[0] === token[0])
        .map((ct) => editDistance(token, ct)),
    ),
    Number.POSITIVE_INFINITY,
  )
  if (tokenDistance <= 1 && qTokens.some((token) => token.length >= 4)) return 62
  return 0
}

const QUESTION_WORDS = new Set([
  "কার", "কে", "কত", "কি", "কী", "হিসাব", "দাও", "বলো", "বল", "দেখাও",
  "খুঁজে", "খুজে", "খুঁজ", "তথ্য", "due", "বাকি", "দিছে", "দিয়েছে",
  "দিয়েছে", "share", "শেয়ার", "পাবো", "দিতে", "হবে", "আছে", "নাই",
  "এই", "মাসে", "মাসের", "টাকা", "জমা", "সমিতি", "সমিতির", "ledger",
  "trading", "এর", "র", "টা", "জন", "নামে", "নাম", "search", "find",
  "please", "hisab", "dao", "koto", "kar", "আমাকে", "একটু", "সব", "পুরো", "details", "detail",
  "হিসাবটা", "তথ্যটা", "দেখান", "বলুন", "জানতে", "চাই", "চাইছি", "আমার",
  "কেমন", "আছেন", "আছো", "দেন", "করুন", "করেন", "দেখি", "আসলে",
])

/**
 * Pull the likely person name out of a question:
 * "বাপ্পার হিসাব দাও" -> "বাপ্পা", "Rana-r koto due?" -> "Rana".
 */
export function extractNameQuery(question: string): string {
  const tokens = question
    .replace(/[?।!,]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean)
    .filter((token) => !QUESTION_WORDS.has(token.toLocaleLowerCase()))
    // Bangla possessive endings: বাপ্পার -> বাপ্পা, রহিমের -> রহিম;
    // বাপ্পাটা -> বাপ্পা
    .map((token) =>
      token
        .replace(/(ের|র)$/u, (suffix) =>
          token.length - suffix.length >= 2 ? "" : suffix,
        )
        .replace(/(টা|টি|খানা)$/u, (suffix) =>
          token.length - suffix.length >= 2 ? "" : suffix,
        ),
    )
    .filter((token) => token.length >= 2)
  return tokens.join(" ")
}

export type PersonCandidate = { name: string; source: string }

export function searchPeople(
  query: string,
  candidates: PersonCandidate[],
): { name: string; source: string; score: number }[] {
  const seen = new Map<string, { name: string; source: string; score: number }>()
  for (const candidate of candidates) {
    const score = nameMatchScore(query, candidate.name)
    if (score === 0) continue
    const key = foldName(candidate.name)
    const existing = seen.get(key)
    if (!existing || score > existing.score) {
      seen.set(key, { ...candidate, score })
    }
  }
  return [...seen.values()].sort((a, b) => b.score - a.score)
}
