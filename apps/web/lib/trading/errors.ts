export type TradingErrorCode =
  | "invalid-data"
  | "invalid-amount"
  | "amount-out-of-range"
  | "invalid-quantity"
  | "quantity-out-of-range"
  | "invalid-reference"
  | "duplicate-id"
  | "insufficient-stock"
  | "storage-unavailable"
  | "invalid-json"
  | "unsupported-version"
  | "save-failed"

export class TradingError extends Error {
  constructor(readonly code: TradingErrorCode) {
    super(code)
    this.name = "TradingError"
  }
}
