import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"

export const dynamic = "force-dynamic"

/**
 * Ready-to-plug AI layer for the in-app assistant.
 *
 * Today no AI key is configured, so this returns mode "rule-based"
 * and the client shows the on-device answer (numbers computed from
 * the owner's own data in lib/ai/answer.ts).
 *
 * To turn on a real AI model, set ONE free key in the server env
 * (Vercel project settings, never in code):
 *   GEMINI_API_KEY      (Google AI Studio, free tier)
 *   GROQ_API_KEY        (Groq, free tier)
 *   OPENROUTER_API_KEY  (OpenRouter free models)
 * The model only rephrases the facts the client computed — it is
 * instructed never to change or invent a number.
 */

const FACTS_PROMPT =
  "তুমি HISAB360 app-এর হিসাব সহকারী। নিচের FACTS-এ দেওয়া সংখ্যা একদম বদলাবে না, নতুন সংখ্যা বানাবে না। শুধু সহজ বাংলায়, ছোট করে, বন্ধুর মতো করে উত্তরটা সাজিয়ে দাও।"

// General questions (no FACTS): answer freely in simple Bangla,
// but never invent the owner's account numbers — those only ever
// come from the app data layer above.
const GENERAL_PROMPT =
  "তুমি HISAB360 app-এর বন্ধুসুলভ সহকারী। সহজ বাংলায় (দরকারে easy English মিশিয়ে), ছোট করে, স্বাভাবিকভাবে উত্তর দাও। কেউ hi/hello বললে hi দিয়েই জবাব দাও, সালাম দিলে ওয়ালাইকুম আসসালাম বলো। নিচে CONTEXT-এ মালিকের পুরো app-এর আসল হিসাব দেওয়া আছে — হিসাবের প্রশ্নে শুধু ওই সংখ্যাই ব্যবহার করবে, নতুন সংখ্যা বানাবে না, CONTEXT-এ না থাকলে বলবে ওই তথ্য app-এ নাই।"

async function callGemini(key: string, question: string, facts: string, context: string) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${key}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contents: [
          { parts: [{ text: `${facts ? FACTS_PROMPT : GENERAL_PROMPT}\n\nপ্রশ্ন: ${question}${facts ? `\n\nFACTS:\n${facts}` : ""}${context ? `\n\nCONTEXT (পুরো app-এর হিসাব):\n${context}` : ""}` }] },
        ],
      }),
    },
  )
  if (!response.ok) throw new Error(`gemini ${response.status}`)
  const json = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[]
  }
  return json.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? ""
}

async function callOpenAiCompatible(
  url: string,
  key: string,
  model: string,
  question: string,
  facts: string,
  context: string,
) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: facts ? FACTS_PROMPT : GENERAL_PROMPT },
        {
          role: "user",
          content: `${facts ? `প্রশ্ন: ${question}\n\nFACTS:\n${facts}` : question}${context ? `\n\nCONTEXT (পুরো app-এর হিসাব):\n${context}` : ""}`,
        },
      ],
    }),
  })
  if (!response.ok) throw new Error(`provider ${response.status}`)
  const json = (await response.json()) as {
    choices?: { message?: { content?: string } }[]
  }
  return json.choices?.[0]?.message?.content ?? ""
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 })
  }

  let question = ""
  let facts = ""
  let context = ""
  try {
    const body = (await request.json()) as {
      question?: unknown
      facts?: unknown
      context?: unknown
    }
    question = typeof body.question === "string" ? body.question.slice(0, 500) : ""
    facts = typeof body.facts === "string" ? body.facts.slice(0, 4000) : ""
    // Owner's own app snapshot, only from their authenticated call.
    context = typeof body.context === "string" ? body.context.slice(0, 8000) : ""
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 })
  }
  if (!question) {
    return NextResponse.json({ error: "Bad request." }, { status: 400 })
  }

  const geminiKey = process.env.GEMINI_API_KEY
  const groqKey = process.env.GROQ_API_KEY
  const openRouterKey = process.env.OPENROUTER_API_KEY

  try {
    if (geminiKey) {
      const text = await callGemini(geminiKey, question, facts, context)
      if (text.trim()) return NextResponse.json({ mode: "ai", provider: "gemini", text })
    } else if (groqKey) {
      const text = await callOpenAiCompatible(
        "https://api.groq.com/openai/v1/chat/completions",
        groqKey,
        process.env.GROQ_MODEL ?? "openai/gpt-oss-120b",
        question,
        facts,
        context,
      )
      if (text.trim()) return NextResponse.json({ mode: "ai", provider: "groq", text })
    } else if (openRouterKey) {
      const text = await callOpenAiCompatible(
        "https://openrouter.ai/api/v1/chat/completions",
        openRouterKey,
        process.env.OPENROUTER_MODEL ?? "meta-llama/llama-3.3-70b-instruct:free",
        question,
        facts,
        context,
      )
      if (text.trim()) return NextResponse.json({ mode: "ai", provider: "openrouter", text })
    }
  } catch {
    // Provider down / quota: fall through to the rule-based answer.
  }

  return NextResponse.json({ mode: "rule-based", text: facts || null })
}
