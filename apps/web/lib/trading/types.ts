export type MoneyMinor = number

export type TradingProduct = {
  id: string
  name: string
  sku: string
  unit: string
  openingStock: number
  reorderLevel: number
  purchasePrice: MoneyMinor
  salePrice: MoneyMinor
  active: boolean
  createdAt: string
  updatedAt: string
}

export type TradingPartyKind = "customer" | "supplier"

export type TradingParty = {
  id: string
  kind: TradingPartyKind
  name: string
  phone: string
  email: string
  address: string
  active: boolean
  createdAt: string
  updatedAt: string
}

export type TradingLine = {
  productId: string
  quantity: number
  unitPrice: MoneyMinor
}

export type Purchase = {
  id: string
  supplierId: string
  date: string
  reference: string
  notes: string
  items: TradingLine[]
  createdAt: string
}

export type Sale = {
  id: string
  customerId: string | null
  date: string
  reference: string
  notes: string
  items: TradingLine[]
  createdAt: string
}

export type TradingExpense = {
  id: string
  category: string
  amount: MoneyMinor
  date: string
  notes: string
  createdAt: string
}

export type TradingPayment = {
  id: string
  direction: "in" | "out"
  partyId: string | null
  method: "cash" | "bank" | "mobile"
  amount: MoneyMinor
  date: string
  reference: string
  notes: string
  createdAt: string
}

export type TradingData = {
  products: TradingProduct[]
  parties: TradingParty[]
  purchases: Purchase[]
  sales: Sale[]
  expenses: TradingExpense[]
  payments: TradingPayment[]
}

export type TradingSummary = {
  sales: MoneyMinor
  purchases: MoneyMinor
  expenses: MoneyMinor
  paymentsIn: MoneyMinor
  paymentsOut: MoneyMinor
  activeProducts: number
  lowStockProducts: number
  salesCount: number
  purchaseCount: number
}
