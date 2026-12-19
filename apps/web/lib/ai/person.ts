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

const BN_CONSONANTS = new Set([
  "ক", "খ", "গ", "ঘ", "ঙ", "চ", "ছ", "জ", "ঝ", "ঞ", "ট", "ঠ", "ড", "ঢ",
  "ণ", "ত", "থ", "দ", "ধ", "ন", "প", "ফ", "ব", "ভ", "ম", "য", "র", "ল",
  "শ", "ষ", "স", "হ", "\uE000", "\uE001", "\uE002",
])
const BN_VOWEL_SIGNS = new Set([
  "া", "ি", "ী", "ু", "ূ", "ৃ", "ে", "ৈ", "ো", "ৌ",
])

export function banglaToLatin(text: string): string {
  // য়/ড়/ঢ় are two codepoints (য+়) — placeholder দিয়ে এক অক্ষর বানাও,
  // নাহলে য় ভেঙে "j" হয়ে যেত (মিয়া -> mij a)।
  const chars = [
    ...text
      .replace(/য়/g, "\uE000")
      .replace(/ড়/g, "\uE001")
      .replace(/ঢ়/g, "\uE002"),
  ]
  let out = ""
  for (let i = 0; i < chars.length; i += 1) {
    const char = chars[i]!
    if (BN_CONSONANTS.has(char)) {
      out +=
        char === "\uE000" ? "y" : char === "\uE001" ? "r" : char === "\uE002" ? "rh" : BN_TO_LATIN[char]
      const next = chars[i + 1]
      if (next === "্") {
        i += 1 // virama: no vowel, next consonant joins
      } else if (next !== undefined && BN_VOWEL_SIGNS.has(next)) {
        out += BN_TO_LATIN[next]
        i += 1
      } else if (next !== undefined && /[ঀ-৿]/.test(next)) {
        // Inherent অ: রহিম = rahim (র-তে "a"), স্বপন = sbapan।
        // Word-final consonant-এ vowel নাই (রহিম-এর ম = m)।
        out += "a"
      }
    } else {
      out += BN_TO_LATIN[char] ?? char
    }
  }
  return out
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
    .replace(/q/g, "k")
    .replace(/x/g, "ks")
    // য়/ইয় = y, stored English Y: মিয়া=miya=MIA, ইউসুফ=iusuf=YUSUF,
    // ইয়াসিন=iyasin vs YASIN (এক অক্ষর বেশি, edit distance ধরে)।
    .replace(/y/g, "i")
    // ব-ফলা = w in stored English: বিশ্বাস=bisbas=BISWAS, স্বপন=sbapan=SWAPAN
    .replace(/w/g, "b")
    // ং/ঙ = ng, stored often just n
    .replace(/ng/g, "n")
    // Diphthongs: সৈ=oi vs stored ai (সৈকত/ Saikat), চৌ=ou vs ow/au
    .replace(/oi/g, "ai")
    .replace(/ou/g, "o")
    .replace(/aa+/g, "a")
    .replace(/ee+/g, "i")
    .replace(/oo+/g, "u")
    .replace(/(.)\1+/g, "$1")
  // Common name variants. NOTE: double letters already collapsed
  // above, so patterns use collapsed forms (mohammad -> mohamad,
  // hossain -> hosain) — আগের pattern কখনোই match করত না।
  folded = folded
    .replace(/\bmd\b|\bmohamad\b|\bmuhamad\b|\bmohamed\b|\bmuhamed\b|\bmohamod\b/g, "md")
    .replace(/\bhosain\b|\bhosen\b|\bhusain\b|\bhusain\b/g, "hosain")
    .replace(/\bahmed\b|\bahmad\b/g, "ahmed")
    .replace(/\brahman\b/g, "rahaman")
    .replace(/\babdulah\b|\babdula\b/g, "abdulah")
    .replace(/\bmia\b/g, "mia")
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
  // (জরিনা -> RANA জাতীয় false match আটকাতে)। তবে শুরুর vowel
  // বদলাতে পারে: অ/ও (অমর=amar vs OMAR), এ/ই (এনাম vs INAM),
  // ই/এ — Bangla-তে এই vowel গুলো একই শোনায়, stored English-এ
  // অন্য অক্ষর থাকে। ছোট নামে (৩ অক্ষর) ১ অক্ষর ভুলও চলবে;
  // কাছাকাছি আরেকজন থাকলে answer.ts জিজ্ঞেস করে কোনজন।
  const firstOk = (a: string, b: string) =>
    a[0] === b[0] || ("aeiou".includes(a[0]!) && "aeiou".includes(b[0]!))
  const distance = editDistance(q.replace(/ /g, ""), c.replace(/ /g, ""))
  const longest = Math.max(q.replace(/ /g, "").length, c.replace(/ /g, "").length)
  if (firstOk(q, c)) {
    if (distance <= 1 && longest >= 3) return 64
    if (distance <= 2 && longest >= 4) return 70 - distance * 8
    if (distance <= 3 && longest >= 9) return 52
  }
  const tokenDistance = Math.min(
    ...qTokens.flatMap((token) =>
      cTokens
        .filter((ct) => firstOk(token, ct))
        .map((ct) => editDistance(token, ct)),
    ),
    Number.POSITIVE_INFINITY,
  )
  if (tokenDistance <= 1 && qTokens.some((token) => token.length >= 3)) return 62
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
  "কাকে", "কারা", "কাদের", "কোন", "কোনটা", "সবাই", "প্রত্যেকে",
  "bank", "ব্যাংক", "cash", "নগদ", "stock", "মজুদ", "summary", "সারাংশ",
  "আদায়", "আদায়", "collection", "বিক্রি", "কেনা", "খরচ", "পাওনা", "দেনা",
])

/**
 * Pull the likely person name out of a question:
 * "বাপ্পার হিসাব দাও" -> "বাপ্পা", "Rana-r koto due?" -> "Rana".
 */
export function extractNameQuery(question: string): string {
  const tokens = question
    .replace(/[?।!,]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim().replace(/-(এ|তে|র|টা|এর)$/u, ""))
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
    // হিসাবের -> হিসাব হওয়ার পর আবার question word বাদ দাও
    .filter((token) => !QUESTION_WORDS.has(token.toLocaleLowerCase()))
  return tokens.join(" ")
}

export type PersonCandidate = { name: string; source: string }

export function searchPeople(
  query: string,
  candidates: PersonCandidate[],
): { name: string; source: string; score: number }[] {
  // extractNameQuery possessive র কেটে দেয় (বাপ্পার -> বাপ্পা), কিন্তু
  // কারো নামের শেষেই র থাকতে পারে (সাগর, নাসির) — তখন কাটা র ফেরত
  // দিয়ে আবার try করো, যেটা বেশি score পায় সেটাই নাও।
  const variants = [query, `${query}র`, `${query}ের`]
  const seen = new Map<string, { name: string; source: string; score: number }>()
  for (const candidate of candidates) {
    const score = Math.max(
      ...variants.map((variant) => nameMatchScore(variant, candidate.name)),
    )
    if (score === 0) continue
    const key = foldName(candidate.name)
    const existing = seen.get(key)
    if (!existing || score > existing.score) {
      seen.set(key, { ...candidate, score })
    }
  }
  return [...seen.values()].sort((a, b) => b.score - a.score)
}
