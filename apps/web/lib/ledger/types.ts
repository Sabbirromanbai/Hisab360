export type LedgerDirection = "in" | "out"

export type LedgerEntry = {
  id: string
  date: string
  description: string
  category: string
  direction: LedgerDirection
  amount: number
  notes: string
  createdAt: string
  updatedAt: string
}

export type LedgerData = {
  version: 1
  entries: LedgerEntry[]
}
