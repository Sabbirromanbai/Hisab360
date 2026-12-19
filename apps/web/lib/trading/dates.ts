const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/**
 * True only for a well-formed YYYY-MM-DD date strictly after `today`
 * (also YYYY-MM-DD, local calendar day). String comparison is exact for
 * this zero-padded format, so no timezone conversion can shift the day.
 * Malformed/empty values are not "future" — other validation owns those.
 */
export function isFutureTradingDate(date: string, today: string): boolean {
  return DATE_PATTERN.test(date) && DATE_PATTERN.test(today) && date > today
}
