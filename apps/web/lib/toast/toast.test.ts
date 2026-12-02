import assert from "node:assert/strict"
import test from "node:test"
import {
  clearToasts,
  dismissToast,
  getToastSnapshot,
  pushToast,
  subscribeToToasts,
} from "@/lib/toast/toast-store"

test("pushToast creates all variants and supports descriptions", () => {
  clearToasts()
  pushToast("success", "Saved")
  pushToast("error", "Failed", { description: "Please try again", duration: 6000 })
  pushToast("warning", "Check input")
  pushToast("info", "Updated")
  const items = getToastSnapshot()
  assert.equal(items.length, 4)
  assert.deepEqual(items.map((item) => item.variant), ["success", "error", "warning", "info"])
  assert.equal(items[1]?.description, "Please try again")
  assert.equal(items[1]?.duration, 6000)
})

test("manual dismiss removes exactly the selected toast", () => {
  clearToasts()
  const first = pushToast("success", "First")
  const second = pushToast("info", "Second")
  dismissToast(first)
  assert.deepEqual(getToastSnapshot().map((item) => item.id), [second])
})

test("identical toasts in quick succession do not stack duplicates", () => {
  clearToasts()
  const first = pushToast("success", "Settings changed successfully")
  const second = pushToast("success", "Settings changed successfully")
  assert.equal(second, first)
  assert.equal(getToastSnapshot().length, 1)

  // A different message is not deduped.
  pushToast("success", "Saved")
  assert.equal(getToastSnapshot().length, 2)

  // After the visible toast is dismissed, the same message can show again.
  dismissToast(first)
  const third = pushToast("success", "Settings changed successfully")
  assert.notEqual(third, first)
  assert.equal(
    getToastSnapshot().filter(
      (item) => item.title === "Settings changed successfully",
    ).length,
    1,
  )
})

test("toast store notifies subscribers and clears", () => {
  clearToasts()
  let calls = 0
  const unsubscribe = subscribeToToasts(() => calls++)
  pushToast("warning", "Warning")
  assert.equal(calls, 1)
  clearToasts()
  assert.equal(calls, 2)
  assert.equal(getToastSnapshot().length, 0)
  unsubscribe()
})
