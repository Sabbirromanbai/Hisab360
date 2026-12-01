import type { MoneyMinor } from "./types"

const moneyInputPattern = /^\d+(?:\.\d{1,2})?$/
const maxSafeMinor = BigInt(Number.MAX_SAFE_INTEGER)
const integerFormatter = new Intl.NumberFormat("en-BD", {
  maximumFractionDigits: 0,
})

export function moneyFromTaka(taka: number): MoneyMinor {
  if (!Number.isSafeInteger(taka)) {
    throw new RangeError("Workbook money values must be safe whole taka.")
  }

  const minor = taka * 100
  if (!Number.isSafeInteger(minor)) {
    throw new RangeError("Workbook money value exceeds the safe range.")
  }

  return minor
}

export function parseMoneyInput(input: string): MoneyMinor {
  const normalized = input.trim()
  if (!moneyInputPattern.test(normalized)) {
    throw new Error("Enter a non-negative amount with up to two decimal places.")
  }

  const [whole = "0", fraction = ""] = normalized.split(".")
  const minor = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"))
  if (minor > maxSafeMinor) {
    throw new RangeError("Amount exceeds the safe money range.")
  }

  return Number(minor)
}

export function assertMoneyMinor(value: number): MoneyMinor {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError("Money must be a non-negative safe integer in poisha.")
  }

  return value
}

export function sumMoney(values: readonly (MoneyMinor | null)[]): MoneyMinor {
  return values.reduce<number>((total, value) => {
    const next = total + (value ?? 0)
    if (!Number.isSafeInteger(next)) {
      throw new RangeError("Money total exceeds the safe integer range.")
    }

    return next
  }, 0)
}

export function addMoney(
  left: MoneyMinor,
  right: MoneyMinor,
): MoneyMinor {
  if (!Number.isSafeInteger(left) || !Number.isSafeInteger(right)) {
    throw new RangeError("Money values must be safe integer poisha amounts.")
  }

  const total = left + right
  if (!Number.isSafeInteger(total)) {
    throw new RangeError("Money total exceeds the safe integer range.")
  }

  return total
}

export function formatMoney(value: MoneyMinor | null): string {
  if (value === null) {
    return "—"
  }
  if (!Number.isSafeInteger(value)) {
    throw new RangeError("Money values must be safe integer poisha amounts.")
  }

  const absolute = Math.abs(value)
  const wholeTaka = Math.floor(absolute / 100)
  const poisha = absolute % 100
  const fraction = poisha === 0 ? "" : `.${String(poisha).padStart(2, "0")}`
  const sign = value < 0 ? "−" : ""

  return `${sign}৳ ${integerFormatter.format(wholeTaka)}${fraction}`
}

export function formatMoneyInput(value: MoneyMinor | null): string {
  if (value === null) {
    return ""
  }
  assertMoneyMinor(value)

  const wholeTaka = Math.floor(value / 100)
  const poisha = value % 100

  return poisha === 0
    ? String(wholeTaka)
    : `${wholeTaka}.${String(poisha).padStart(2, "0")}`
}
