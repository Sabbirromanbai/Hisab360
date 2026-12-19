import assert from "node:assert/strict"
import test from "node:test"
import {
  cleanTextForSpeech,
  getSpeechRecognitionCtor,
  pickBanglaVoice,
  voiceErrorText,
} from "./voice"

test("voiceErrorText: permission error সহজ Bangla-তে", () => {
  assert.match(voiceErrorText("not-allowed")!, /permission/)
  assert.match(voiceErrorText("no-speech")!, /শুনতে পাইনি/)
  assert.equal(voiceErrorText("aborted"), null)
  assert.match(voiceErrorText("whatever")!, /আবার চেষ্টা/)
})

test("cleanTextForSpeech: emoji/markdown বাদ", () => {
  assert.equal(
    cleanTextForSpeech("✅ **Save** হয়ে গেছে 🤖\nধন্যবাদ!"),
    "Save হয়ে গেছে। ধন্যবাদ!",
  )
})

test("pickBanglaVoice: bn-BD আগে", () => {
  const voices = [{ lang: "en-US" }, { lang: "bn-IN" }, { lang: "bn-BD" }]
  assert.equal(pickBanglaVoice(voices)?.lang, "bn-BD")
  assert.equal(pickBanglaVoice([{ lang: "en-US" }]), null)
})

test("getSpeechRecognitionCtor: webkit fallback, না থাকলে null", () => {
  class Fake {}
  assert.equal(
    getSpeechRecognitionCtor({ webkitSpeechRecognition: Fake }),
    Fake as never,
  )
  assert.equal(getSpeechRecognitionCtor({}), null)
})
