import assert from "node:assert/strict"
import test from "node:test"
import {
  LANGUAGE_STORAGE_KEY,
  readLanguagePreference,
  saveLanguagePreference,
} from "./locale"
import { translate } from "./messages"

function createStorage(initialValue: string | null = null) {
  let value = initialValue
  return {
    getItem: (key: string) => (key === LANGUAGE_STORAGE_KEY ? value : null),
    setItem: (key: string, nextValue: string) => {
      if (key === LANGUAGE_STORAGE_KEY) {
        value = nextValue
      }
    },
  }
}

test("English is the default when no valid language preference exists", () => {
  assert.equal(readLanguagePreference(createStorage()), "en")
  assert.equal(readLanguagePreference(createStorage("unknown")), "en")
})

test("Bangla language preference is persisted independently under its own key", () => {
  const storage = createStorage()
  saveLanguagePreference(storage, "bn")
  assert.equal(readLanguagePreference(storage), "bn")
  assert.equal(LANGUAGE_STORAGE_KEY, "hisab360:language")
})

test("translations use typed keys and interpolate values", () => {
  assert.equal(
    translate("en", "shamiti.members.viewAll", { count: 4 }),
    "View all 4 records",
  )
  assert.equal(
    translate("bn", "shamiti.members.viewAll", { count: 4 }),
    "সব 4টি রেকর্ড দেখুন",
  )
})
