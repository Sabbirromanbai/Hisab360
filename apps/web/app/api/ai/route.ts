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

const SYSTEM_PROMPT =
  "তুমি HISAB360 app-এর হিসাব সহকারী। নিচের FACTS-এ দেওয়া সংখ্যা একদম বদলাবে না, নতুন সংখ্যা বানাবে না। শুধু সহজ বাংলায়, ছোট করে, বন্ধুর মতো করে উত্তরটা সাজিয়ে দাও।"

async function callGemini(key: string, question: string, facts: string) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${key}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contents: [
          { parts: [{ text: `${SYSTEM_PROMPT}\n\nপ্রশ্ন: ${question}\n\nFACTS:\n${facts}` }] },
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
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `প্রশ্ন: ${question}\n\nFACTS:\n${facts}` },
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
  try {
    const body = (await request.json()) as { question?: unknown; facts?: unknown }
    question = typeof body.question === "string" ? body.question.slice(0, 500) : ""
    facts = typeof body.facts === "string" ? body.facts.slice(0, 4000) : ""
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 })
  }
  if (!question || !facts) {
    return NextResponse.json({ error: "Bad request." }, { status: 400 })
  }

  const geminiKey = process.env.GEMINI_API_KEY
  const groqKey = process.env.GROQ_API_KEY
  const openRouterKey = process.env.OPENROUTER_API_KEY

  try {
    if (geminiKey) {
      const text = await callGemini(geminiKey, question, facts)
      if (text.trim()) return NextResponse.json({ mode: "ai", provider: "gemini", text })
    } else if (groqKey) {
      const text = await callOpenAiCompatible(
        "https://api.groq.com/openai/v1/chat/completions",
        groqKey,
        process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile",
        question,
        facts,
      )
      if (text.trim()) return NextResponse.json({ mode: "ai", provider: "groq", text })
    } else if (openRouterKey) {
      const text = await callOpenAiCompatible(
        "https://openrouter.ai/api/v1/chat/completions",
        openRouterKey,
        process.env.OPENROUTER_MODEL ?? "meta-llama/llama-3.3-70b-instruct:free",
        question,
        facts,
      )
      if (text.trim()) return NextResponse.json({ mode: "ai", provider: "openrouter", text })
    }
  } catch {
    // Provider down / quota: fall through to the rule-based answer.
  }

  return NextResponse.json({ mode: "rule-based", text: facts })
}
