import type { TranslationKey } from "./messages"
import type { TradingErrorCode } from "@/lib/trading/errors"

export const tradingErrorMessages: Record<TradingErrorCode, TranslationKey> = {
  "invalid-data": "trading.error.invalidData",
  "invalid-amount": "trading.error.invalidAmount",
  "amount-out-of-range": "trading.error.amountOutOfRange",
  "invalid-quantity": "trading.error.invalidQuantity",
  "quantity-out-of-range": "trading.error.quantityOutOfRange",
  "invalid-reference": "trading.error.invalidReference",
  "duplicate-id": "trading.error.duplicateId",
  "insufficient-stock": "trading.error.insufficientStock",
  "storage-unavailable": "trading.error.storageUnavailable",
  "invalid-json": "trading.error.invalidJson",
  "unsupported-version": "trading.error.unsupportedVersion",
  "save-failed": "trading.error.saveFailed",
}
