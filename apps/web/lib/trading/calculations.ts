import { TradingError } from "./errors"
import { addMoney, multiplyMoney } from "./money"
import type {
  MoneyMinor,
  Purchase,
  Sale,
  TradingData,
  TradingLine,
  TradingSummary,
} from "./types"

function sumAmounts(values: readonly MoneyMinor[]): MoneyMinor {
  return values.reduce(addMoney, 0)
}

export function transactionTotal(items: readonly TradingLine[]): MoneyMinor {
  return sumAmounts(
    items.map((item) => multiplyMoney(item.unitPrice, item.quantity)),
  )
}

export function purchaseTotal(purchase: Purchase): MoneyMinor {
  return transactionTotal(purchase.items)
}

export function saleTotal(sale: Sale): MoneyMinor {
  return transactionTotal(sale.items)
}

export function calculateStock(data: TradingData, productId: string): number {
  const product = data.products.find((item) => item.id === productId)
  if (!product) {
    throw new TradingError("invalid-reference")
  }

  let stock = product.openingStock
  for (const purchase of data.purchases) {
    for (const item of purchase.items) {
      if (item.productId === productId) {
        stock += item.quantity
      }
    }
  }
  for (const sale of data.sales) {
    for (const item of sale.items) {
      if (item.productId === productId) {
        stock -= item.quantity
      }
    }
  }

  if (!Number.isSafeInteger(stock)) {
    throw new TradingError("quantity-out-of-range")
  }
  if (stock < 0) {
    throw new TradingError("insufficient-stock")
  }
  return stock
}

function inPeriod(date: string, period: string | null): boolean {
  return period === null || date.startsWith(`${period}-`)
}

export function summarizeTrading(
  data: TradingData,
  period: string | null = null,
): TradingSummary {
  const sales = data.sales.filter((item) => inPeriod(item.date, period))
  const purchases = data.purchases.filter((item) =>
    inPeriod(item.date, period),
  )
  const expenses = data.expenses.filter((item) => inPeriod(item.date, period))
  const payments = data.payments.filter((item) => inPeriod(item.date, period))
  const activeProducts = data.products.filter((item) => item.active)

  return {
    sales: sumAmounts(sales.map(saleTotal)),
    purchases: sumAmounts(purchases.map(purchaseTotal)),
    expenses: sumAmounts(expenses.map((item) => item.amount)),
    paymentsIn: sumAmounts(
      payments
        .filter((item) => item.direction === "in")
        .map((item) => item.amount),
    ),
    paymentsOut: sumAmounts(
      payments
        .filter((item) => item.direction === "out")
        .map((item) => item.amount),
    ),
    activeProducts: activeProducts.length,
    lowStockProducts: activeProducts.filter(
      (item) => calculateStock(data, item.id) <= item.reorderLevel,
    ).length,
    salesCount: sales.length,
    purchaseCount: purchases.length,
  }
}
