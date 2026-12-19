/**
 * Voice helpers for the AI assistant (Web Speech API).
 * Mic input: SpeechRecognition bn-BD (mobile Chrome supports it).
 * Voice output: speechSynthesis bn-BD.
 * Pure helpers here so they can be unit-tested without a browser.
 */

export const AI_VOICE_STORAGE_KEY = "hisab360-ai-voice-on"

export const VOICE_UNSUPPORTED_TEXT =
  "দুঃখিত, এই browser-এ voice কাজ করে না। Chrome browser-এ app-টা খুলুন, অথবা লিখে জিজ্ঞেস করুন।"

/** সহজ Bangla-তে mic error বুঝিয়ে দেওয়া। null = চুপ থাকো (user নিজে বন্ধ করেছে)। */
export function voiceErrorText(error: string): string | null {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "Mic-এর permission দেওয়া হয়নি। Browser-এর address bar-এর পাশের 🔒 চিহ্নে চাপ দিয়ে Microphone → Allow করে আবার চেষ্টা করুন।"
    case "no-speech":
      return "কিছু শুনতে পাইনি। Mic button চেপে আবার বলুন।"
    case "audio-capture":
      return "Mic পাওয়া যাচ্ছে না। Phone-এর mic ঠিক আছে কিনা দেখে আবার চেষ্টা করুন।"
    case "network":
      return "Internet সমস্যার জন্য voice কাজ করছে না। Internet ঠিক করে আবার চেষ্টা করুন, অথবা লিখে জিজ্ঞেস করুন।"
    case "aborted":
      return null
    default:
      return "Voice-এ সমস্যা হয়েছে। আবার চেষ্টা করুন, অথবা লিখে জিজ্ঞেস করুন।"
  }
}

/** TTS-এর জন্য text পরিষ্কার: emoji/markdown বাদ, যাতে robot অদ্ভুত না পড়ে। */
export function cleanTextForSpeech(text: string): string {
  return text
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_#>`~|]/g, "")
    .replace(
      /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu,
      "",
    )
    .replace(/[•·]/g, ", ")
    .replace(/\s*\n+\s*/g, "। ")
    .replace(/\s+/g, " ")
    .trim()
}

type VoiceLike = { lang: string }

/** Bangla voice থাকলে সেটা, না থাকলে bn-BD, তাও না থাকলে null (browser default)। */
export function pickBanglaVoice<T extends VoiceLike>(
  voices: readonly T[],
): T | null {
  return (
    voices.find((voice) => voice.lang.toLowerCase() === "bn-bd") ??
    voices.find((voice) => voice.lang.toLowerCase().startsWith("bn")) ??
    null
  )
}

/* ---- Minimal Web Speech API types (TS DOM lib-এ SpeechRecognition নাই) ---- */

export type SpeechRecognitionResultLike = {
  isFinal: boolean
  0: { transcript: string }
}

export type SpeechRecognitionEventLike = {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}

export type SpeechRecognitionLike = {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike

export function getSpeechRecognitionCtor(
  win: Record<string, unknown>,
): SpeechRecognitionCtor | null {
  const ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition
  return typeof ctor === "function"
    ? (ctor as SpeechRecognitionCtor)
    : null
}
