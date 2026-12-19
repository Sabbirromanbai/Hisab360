"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { Bot, Mic, Send, Volume2, VolumeX, X } from "lucide-react"
import {
  AI_EXAMPLE_QUESTIONS,
  AI_FALLBACK_TEXT,
  answerQuestion,
  type AiData,
} from "@/lib/ai/answer"
import { buildAiContext } from "@/lib/ai/context"
import {
  AI_VOICE_STORAGE_KEY,
  VOICE_UNSUPPORTED_TEXT,
  cleanTextForSpeech,
  getSpeechRecognitionCtor,
  pickBanglaVoice,
  voiceErrorText,
  type SpeechRecognitionLike,
} from "@/lib/ai/voice"
import {
  executeAction,
  parseAction,
  type AiAction,
} from "@/lib/ai/actions"
import { loadLedgerData, saveLedgerData } from "@/lib/ledger/storage"
import {
  readSavedMonthlyRate,
  SHAMITI_MONTHLY_RATE_STORAGE_KEY,
} from "@/lib/shamiti/insights"
import { initialShamitiData } from "@/lib/shamiti/source-2026"
import { loadShamitiData, saveShamitiData } from "@/lib/shamiti/storage"
import { loadTradingData, saveTradingData } from "@/lib/trading/storage"

/**
 * In-app Bangla AI assistant: big button on every page, chat panel,
 * example chips. Answers come from the owner's own synced data
 * (lib/ai/answer.ts). Entry commands show a preview card and save
 * only after Confirm, through the same storage the manual screens
 * use — the sync provider then pushes to cloud like any manual save.
 */

type Message = {
  id: number
  from: "owner" | "ai"
  text: string
  action?: AiAction
  actionState?: "pending" | "done" | "cancelled"
}

function loadAiData(): AiData {
  return {
    shamiti: loadShamitiData(window.localStorage, initialShamitiData),
    ledger: loadLedgerData(window.localStorage).entries,
    trading: loadTradingData(window.localStorage),
    savedRate: readSavedMonthlyRate(window.localStorage),
    now: new Date(),
  }
}

export default function AiAssistant() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState("")
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 0,
      from: "ai",
      text: "আসসালামু আলাইকুম! আমি আপনার হিসাব সহকারী 🤖\nজিজ্ঞেস করুন অথবা entry করতে বলুন, যেমন: “রহিম ১৫০০ টাকা দিছে, জমা করো”। Entry save করার আগে আমি দেখিয়ে Confirm নেবো।",
    },
  ])
  const [listening, setListening] = useState(false)
  const [voiceOn, setVoiceOn] = useState(true)
  const nextId = useRef(1)
  const scrollRef = useRef<HTMLDivElement>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const voiceOnRef = useRef(true)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [messages, open])

  useEffect(() => {
    const saved = window.localStorage.getItem(AI_VOICE_STORAGE_KEY)
    if (saved !== null) {
      voiceOnRef.current = saved === "1"
      setVoiceOn(saved === "1")
    }
    return () => {
      recognitionRef.current?.abort()
      window.speechSynthesis?.cancel()
    }
  }, [])

  if (pathname?.startsWith("/login")) return null

  function push(message: Omit<Message, "id">) {
    setMessages((current) => [...current, { ...message, id: nextId.current++ }])
  }

  /** AI উত্তর voice-এ শোনানো (bn-BD), toggle off থাকলে চুপ। */
  function speak(text: string) {
    if (!voiceOnRef.current || !("speechSynthesis" in window)) return
    const clean = cleanTextForSpeech(text)
    if (!clean) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(clean)
    utterance.lang = "bn-BD"
    utterance.rate = 0.95
    const voice = pickBanglaVoice(window.speechSynthesis.getVoices())
    if (voice) utterance.voice = voice
    window.speechSynthesis.speak(utterance)
  }

  function toggleVoice() {
    // Button সবসময় visible; browser-এ voice না থাকলে click-এ
    // সহজ Bangla-তে বুঝিয়ে দাও, চুপ করে থেকো না।
    if (!("speechSynthesis" in window)) {
      push({ from: "ai", text: VOICE_UNSUPPORTED_TEXT })
      return
    }
    const next = !voiceOn
    voiceOnRef.current = next
    setVoiceOn(next)
    window.localStorage.setItem(AI_VOICE_STORAGE_KEY, next ? "1" : "0")
    if (!next) window.speechSynthesis?.cancel()
  }

  /** Mic button: Bangla voice input (bn-BD), শেষ হলে নিজে নিজে পাঠায়। */
  function toggleListening() {
    if (busy) {
      push({ from: "ai", text: "একটু অপেক্ষা করুন, আগের উত্তরটা দিচ্ছি…" })
      return
    }
    if (listening) {
      recognitionRef.current?.stop()
      return
    }
    const Ctor = getSpeechRecognitionCtor(
      window as unknown as Record<string, unknown>,
    )
    if (!Ctor) {
      push({ from: "ai", text: VOICE_UNSUPPORTED_TEXT })
      speak(VOICE_UNSUPPORTED_TEXT)
      return
    }
    window.speechSynthesis?.cancel()
    const recognition = new Ctor()
    recognition.lang = "bn-BD"
    recognition.interimResults = true
    recognition.continuous = false
    recognition.maxAlternatives = 1
    recognition.onresult = (event) => {
      let interim = ""
      let final = ""
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (!result) continue
        if (result.isFinal) final += result[0].transcript
        else interim += result[0].transcript
      }
      setInput(final || interim)
      if (final.trim()) void ask(final)
    }
    recognition.onerror = (event) => {
      const text = voiceErrorText(event.error)
      if (text) {
        push({ from: "ai", text })
        speak(text)
      }
    }
    recognition.onend = () => setListening(false)
    recognitionRef.current = recognition
    try {
      recognition.start()
      setListening(true)
    } catch {
      push({ from: "ai", text: VOICE_UNSUPPORTED_TEXT })
    }
  }

  async function ask(rawText: string) {
    const text = rawText.trim()
    if (!text || busy) return
    setInput("")
    push({ from: "owner", text })
    setBusy(true)
    try {
      const data = loadAiData()
      const parsed = parseAction(text, data)
      if (parsed.type === "action") {
        push({
          from: "ai",
          text: parsed.action.preview.join("\n"),
          action: parsed.action,
          actionState: "pending",
        })
        speak("দেখুন, ঠিক থাকলে Confirm চাপুন, ভুল হলে Cancel করুন।")
        return
      }
      if (parsed.type === "message") {
        push({ from: "ai", text: parsed.text })
        speak(parsed.text)
        return
      }
      const facts = answerQuestion(text, data)
      // হিসাব/greeting প্রশ্ন: আসল data-র উত্তর সরাসরি দেখাও।
      // Groq দিয়ে সাজাতে গেলে সে মাঝে মাঝে সরাসরি হিসাব না দিয়ে
      // spelling suggest করে আবার জিজ্ঞেস করতে বলে — তাই facts
      // থাকলে model-এর হাতে দিও না, সংখ্যাও একদম ঠিক থাকে।
      if (facts !== null) {
        push({ from: "ai", text: facts })
        speak(facts)
        return
      }
      // General প্রশ্ন: real AI (Groq) context সহ উত্তর দেয়।
      let answer = AI_FALLBACK_TEXT
      try {
        const response = await fetch("/api/ai", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ question: text, facts: "", context: buildAiContext(data) }),
        })
        if (response.ok) {
          const json = (await response.json()) as { text?: string | null }
          if (json.text?.trim()) answer = json.text
        }
      } catch {
        // Offline: the on-device answer still works.
      }
      push({ from: "ai", text: answer })
      speak(answer)
    } catch {
      push({
        from: "ai",
        text: "দুঃখিত, data পড়তে সমস্যা হয়েছে। Page-টা reload করে আবার চেষ্টা করুন।",
      })
    } finally {
      setBusy(false)
    }
  }

  function confirmAction(message: Message) {
    if (!message.action || message.actionState !== "pending") return
    try {
      const data = loadAiData()
      const result = executeAction(
        message.action,
        data,
        loadLedgerData(window.localStorage),
        () => crypto.randomUUID(),
      )
      if (result.shamiti) saveShamitiData(window.localStorage, result.shamiti)
      if (result.ledger) saveLedgerData(window.localStorage, result.ledger)
      if (result.trading) saveTradingData(window.localStorage, result.trading)
      if (result.monthlyRateTaka !== undefined) {
        window.localStorage.setItem(
          SHAMITI_MONTHLY_RATE_STORAGE_KEY,
          String(result.monthlyRateTaka),
        )
      }
      setMessages((current) =>
        current.map((item) =>
          item.id === message.id ? { ...item, actionState: "done" } : item,
        ),
      )
      push({ from: "ai", text: result.doneText })
      speak(result.doneText)
    } catch (error) {
      push({
        from: "ai",
        text: `দুঃখিত, save হয়নি: ${error instanceof Error ? error.message : "অজানা সমস্যা"}`,
      })
    }
  }

  function cancelAction(message: Message) {
    setMessages((current) =>
      current.map((item) =>
        item.id === message.id ? { ...item, actionState: "cancelled" } : item,
      ),
    )
    push({ from: "ai", text: "ঠিক আছে, কিছু save করিনি।" })
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="fixed right-3 bottom-20 z-50 flex size-12 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-900/30 transition hover:bg-emerald-500 xl:right-5 xl:bottom-5"
        aria-label="AI-কে জিজ্ঞেস করুন"
        title="AI-কে জিজ্ঞেস করুন"
      >
        <Bot className="size-6" aria-hidden="true" />
      </button>

      {open ? (
        <section
          aria-label="AI হিসাব সহকারী"
          className="fixed inset-x-3 bottom-36 z-50 flex max-h-[min(70dvh,calc(100dvh-10rem))] flex-col overflow-hidden rounded-3xl border border-[#dfe6f0] bg-white shadow-2xl dark:border-[#28364d] dark:bg-[#101a2b] sm:left-auto sm:right-4 sm:w-[26rem] xl:bottom-24"
        >
          <header className="flex shrink-0 items-center justify-between bg-emerald-600 px-4 py-3 text-white">
            <div>
              <p className="text-base font-bold">🤖 AI হিসাব সহকারী</p>
              <p className="text-xs opacity-90">
                আপনার আসল data থেকে উত্তর · entry-তে আগে Confirm
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleVoice}
                className="flex shrink-0 items-center gap-1 rounded-full bg-white/20 px-2.5 py-2 text-sm font-bold ring-1 ring-white/60 hover:bg-white/30"
                aria-label={voiceOn ? "Voice বন্ধ করুন" : "Voice চালু করুন"}
                title={voiceOn ? "Voice: চালু" : "Voice: বন্ধ"}
              >
                {voiceOn ? (
                  <Volume2 className="size-5" aria-hidden="true" />
                ) : (
                  <VolumeX className="size-5" aria-hidden="true" />
                )}
                <span>Voice</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  recognitionRef.current?.abort()
                  window.speechSynthesis?.cancel()
                  setOpen(false)
                }}
                className="rounded-full p-2 hover:bg-white/20"
                aria-label="বন্ধ করুন"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* min-h-0 না থাকলে messages বড় হলে নিচের mic form
              panel-এর বাইরে চলে যায় (live-এ mic দেখা যায়নি)। */}
          <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
            {messages.map((message) => (
              <div
                key={message.id}
                className={message.from === "owner" ? "flex justify-end" : "flex justify-start"}
              >
                <div
                  className={
                    message.from === "owner"
                      ? "max-w-[85%] rounded-2xl rounded-br-sm bg-emerald-600 px-3.5 py-2.5 text-[15px] leading-relaxed whitespace-pre-line text-white"
                      : "max-w-[90%] rounded-2xl rounded-bl-sm bg-[#eef3fa] px-3.5 py-2.5 text-[15px] leading-relaxed whitespace-pre-line text-[#16233a] dark:bg-[#1a2942] dark:text-[#e6eefc]"
                  }
                >
                  {message.text}
                  {message.action && message.actionState === "pending" ? (
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => confirmAction(message)}
                        className="flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-base font-bold text-white hover:bg-emerald-500"
                      >
                        ✅ Confirm, save করুন
                      </button>
                      <button
                        type="button"
                        onClick={() => cancelAction(message)}
                        className="rounded-xl bg-white px-4 py-2.5 text-base font-bold text-rose-600 ring-1 ring-rose-300 hover:bg-rose-50"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : null}
                  {message.actionState === "done" ? (
                    <p className="mt-2 text-sm font-bold text-emerald-700">Save হয়ে গেছে ✅</p>
                  ) : null}
                  {message.actionState === "cancelled" ? (
                    <p className="mt-2 text-sm font-bold text-rose-600">Cancel করা হয়েছে</p>
                  ) : null}
                </div>
              </div>
            ))}
            {busy ? <p className="text-sm opacity-70">ভাবতেছি…</p> : null}
          </div>

          <div className="flex shrink-0 flex-wrap gap-1.5 px-3 pb-2">
            {AI_EXAMPLE_QUESTIONS.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => void ask(example)}
                className="rounded-full bg-emerald-50 px-3 py-1.5 text-[13px] font-semibold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100 dark:bg-emerald-900/30 dark:text-emerald-100"
              >
                {example}
              </button>
            ))}
          </div>

          <form
            className="flex shrink-0 items-center gap-2 border-t border-[#dfe6f0] px-3 py-2.5 dark:border-[#28364d]"
            onSubmit={(event) => {
              event.preventDefault()
              void ask(input)
            }}
          >
            {/* Mic button সবসময় visible — browser support না থাকলেও
                দেখাবে, click-এ সহজ Bangla fallback message আসবে। */}
            <button
              type="button"
              onClick={toggleListening}
              className={
                listening
                  ? "flex shrink-0 animate-pulse items-center gap-1 rounded-xl bg-rose-600 px-3 py-3 text-sm font-bold text-white"
                  : "flex shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 py-3 text-sm font-bold text-white ring-1 ring-emerald-700 hover:bg-emerald-500"
              }
              aria-label={listening ? "শোনা বন্ধ করুন" : "Voice-এ বলুন"}
              title={listening ? "শুনতেছি… থামাতে চাপুন" : "Voice-এ বলুন"}
            >
              <Mic className="size-5" aria-hidden="true" />
              <span>{listening ? "শুনছি" : "বলুন"}</span>
            </button>
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={
                listening
                  ? "শুনতেছি… বাংলায় বলুন"
                  : "বাংলায় লিখুন বা 🎤 চেপে বলুন…"
              }
              className="min-w-0 flex-1 rounded-xl bg-[#f1f5fb] px-3.5 py-3 text-base outline-none ring-emerald-500 focus:ring-2 dark:bg-[#1a2942]"
              aria-label="AI-কে প্রশ্ন লিখুন"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="rounded-xl bg-emerald-600 p-3 text-white hover:bg-emerald-500 disabled:opacity-40"
              aria-label="পাঠান"
            >
              <Send className="size-5" aria-hidden="true" />
            </button>
          </form>
        </section>
      ) : null}
    </>
  )
}
