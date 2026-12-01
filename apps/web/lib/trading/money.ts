import { TradingError } from "./errors"
import type { MoneyMinor } from "./types"

const moneyInputPattern = /^\d+(?:\.\d{1,2})?$/
const maxSafeMoney = BigInt(Number.MAX_SAFE_INTEGER)
const integerFormatters: Record<"en" | "bn", Intl.NumberFormat> = {
  en: new Intl.NumberFormat("en-BD", { maximumFractionDigits: 0 }),
  bn: new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 0 }),
}
const fractionFormatters: Record<"en" | "bn", Intl.NumberFormat> = {
  en: new Intl.NumberFormat("en-BD", {
    minimumIntegerDigits: 2,
    maximumFractionDigits: 0,
    useGrouping: false,
  }),
  bn: new Intl.NumberFormat("bn-BD", {
    minimumIntegerDigits: 2,
    maximumFractionDigits: 0,
    useGrouping: false,
  }),
}

export function parseMoneyInput(value: string): MoneyMinor {
  const normalized = value.trim()
  if (!moneyInputPattern.test(normalized)) {
    throw new TradingError("invalid-amount")
  }

  const [whole = "0", fraction = ""] = normalized.split(".")
  const minor = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"))
  if (minor > maxSafeMoney) {
    throw new TradingError("amount-out-of-range")
  }

  return Number(minor)
}

export function assertMoneyMinor(value: number): MoneyMinor {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TradingError("invalid-data")
  }
  return value
}

export function addMoney(left: MoneyMinor, right: MoneyMinor): MoneyMinor {
  assertMoneyMinor(left)
  assertMoneyMinor(right)
  const result = left + right
  if (!Number.isSafeInteger(result)) {
    throw new TradingError("amount-out-of-range")
  }
  return result
}

export function multiplyMoney(
  amount: MoneyMinor,
  quantity: number,
): MoneyMinor {
  assertMoneyMinor(amount)
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    throw new TradingError("invalid-quantity")
  }

  const result = BigInt(amount) * BigInt(quantity)
  if (result > maxSafeMoney) {
    throw new TradingError("amount-out-of-range")
  }
  return Number(result)
}

export function parseQuantityInput(value: string): number {
  const normalized = value.trim()
  if (!/^\d+$/.test(normalized)) {
    throw new TradingError("invalid-quantity")
  }
  const quantity = Number(normalized)
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    throw new TradingError("quantity-out-of-range")
  }
  return quantity
}

export function parseStockInput(value: string): number {
  const normalized = value.trim()
  if (!/^\d+$/.test(normalized)) {
    throw new TradingError("invalid-quantity")
  }
  const quantity = Number(normalized)
  if (!Number.isSafeInteger(quantity)) {
    throw new TradingError("quantity-out-of-range")
  }
  return quantity
}

export function formatMoney(
  value: MoneyMinor,
  locale: "en" | "bn",
): string {
  assertMoneyMinor(value)
  const whole = Math.floor(value / 100)
  const fraction = value % 100
  const formattedWhole = integerFormatters[locale].format(whole)
  const formattedFraction =
    fraction === 0 ? "" : `.${fractionFormatters[locale].format(fraction)}`
  return `৳ ${formattedWhole}${formattedFraction}`
}
